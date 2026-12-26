"""
Dependency Resolver for tinyerp Skill System.
Implements DAG resolution, recursive dependency traversal, cycle detection,
depth/count ceilings, version pinning, and deterministic topological ordering.
"""

import logging
from typing import Dict, List, Set, Tuple
from tinyerp.core.config.settings import settings
from tinyerp.skills.repository import skill_repo
from tinyerp.skills.registry import skill_registry
from tinyerp.skills.exceptions import (
    SkillNotFoundException,
    CircularDependencyException,
    MaxDependencyDepthExceededException,
    SkillValidationException,
)

logger = logging.getLogger(__name__)


class DependencyResolver:
    def __init__(self, repo=skill_repo, registry=skill_registry):
        self.repo = repo
        self.registry = registry

    async def resolve_dependencies(
        self,
        skill_ids: List[str],
        pinned_versions: Dict[str, int] = None,
    ) -> Tuple[List[str], Dict[str, int]]:
        """
        Recursively resolves all direct and indirect dependencies for the provided skill IDs.
        Returns:
            (ordered_dependency_list, pinned_version_map)
        Dependencies are placed in topological order so prerequisites appear before dependents.
        """
        pinned_versions = pinned_versions or {}
        max_depth = settings.dependency.max_depth
        max_total = settings.dependency.max_total_dependencies

        resolved_order: List[str] = []
        resolved_versions: Dict[str, int] = dict(pinned_versions)
        visited: Set[str] = set()

        async def resolve_node(current_id: str, current_path: List[str], depth: int):
            if depth > max_depth:
                raise MaxDependencyDepthExceededException(depth, max_depth)

            if current_id in current_path:
                cycle = current_path[current_path.index(current_id):] + [current_id]
                raise CircularDependencyException(cycle)

            if current_id in visited:
                return

            if len(visited) >= max_total:
                raise SkillValidationException(
                    f"Exceeded maximum allowable dependencies ({max_total})."
                )

            # Determine the exact version to resolve
            ver = resolved_versions.get(current_id)
            if ver is not None:
                if not isinstance(ver, int) or ver <= 0:
                    raise SkillValidationException(
                        f"Invalid pinned version '{ver}' for skill '{current_id}'. Version must be a positive integer."
                    )
            else:
                # Resolve active version from catalogue or MongoDB (never default to 1!)
                meta = await self.registry.get_skill_metadata(current_id)
                if meta and meta.get("active_version") is not None:
                    ver = meta["active_version"]
                else:
                    doc = await self.repo.get_skill_or_none(current_id)
                    if not doc:
                        raise SkillNotFoundException(current_id)
                    if doc.status != "published" or doc.active_version is None:
                        raise SkillValidationException(
                            f"Skill '{current_id}' has no published active version."
                        )
                    ver = doc.active_version
                resolved_versions[current_id] = ver

            # Fetch the immutable version snapshot to read its pinned dependencies
            v_doc = await self.repo.get_version(current_id, ver)
            child_deps_to_resolve: List[Tuple[str, int]] = []

            if v_doc.resolved_dependencies:
                # Requirement: Use exact historical pinned versions from snapshot!
                for dep_id, dep_ver in v_doc.resolved_dependencies.items():
                    if dep_id in resolved_versions and resolved_versions[dep_id] != dep_ver:
                        raise SkillValidationException(
                            f"Conflicting version pins for dependency '{dep_id}': "
                            f"already pinned to v{resolved_versions[dep_id]} but '{current_id}:v{ver}' requires v{dep_ver}."
                        )
                    resolved_versions[dep_id] = dep_ver
                    child_deps_to_resolve.append((dep_id, dep_ver))
            else:
                # If no pinned dependencies snapshot (e.g. initial draft), read declared dependencies
                doc = await self.repo.get_skill_or_none(current_id)
                declared = doc.dependencies if doc else []
                for dep_id in declared:
                    child_deps_to_resolve.append((dep_id, resolved_versions.get(dep_id)))

            # Recurse on children in deterministic order
            new_path = current_path + [current_id]
            for dep_id, _ in sorted(child_deps_to_resolve, key=lambda x: x[0]):
                await resolve_node(dep_id, new_path, depth + 1)

            visited.add(current_id)
            if current_id not in resolved_order:
                resolved_order.append(current_id)

        for sid in sorted(skill_ids):
            await resolve_node(sid, [], depth=1)

        return resolved_order, resolved_versions

    async def validate_dependency_graph_for_publication(
        self,
        skill_id: str,
        declared_dependencies: List[str],
    ) -> Dict[str, int]:
        """
        Validates all dependencies before a skill is allowed to publish.
        Checks:
        - That all dependent skills exist and are in 'published' state.
        - That there are no circular dependencies.
        - Captures the active version snapshot of each dependency.
        """
        pinned: Dict[str, int] = {}
        dep_graph: Dict[str, List[str]] = {skill_id: declared_dependencies}

        # Build full subgraph
        queue = list(declared_dependencies)
        visited = {skill_id}

        while queue:
            curr = queue.pop(0)
            if curr in visited:
                continue
            visited.add(curr)

            dep_skill = await self.repo.get_skill_or_none(curr)
            if not dep_skill:
                raise SkillValidationException(f"Declared dependency '{curr}' does not exist.")
            if dep_skill.status != "published":
                raise SkillValidationException(
                    f"Declared dependency '{curr}' is in status '{dep_skill.status}', but must be 'published'."
                )
            if dep_skill.active_version is None:
                raise SkillValidationException(
                    f"Declared dependency '{curr}' has no active published version."
                )

            pinned[curr] = dep_skill.active_version
            dep_graph[curr] = dep_skill.dependencies
            for child in dep_skill.dependencies:
                if child not in visited:
                    queue.append(child)

        # Check for cycles
        from tinyerp.skills.validators import detect_cycles_in_dependencies
        detect_cycles_in_dependencies(skill_id, dep_graph, max_depth=settings.dependency.max_depth)

        return pinned


# Global singleton instance
dependency_resolver = DependencyResolver()
