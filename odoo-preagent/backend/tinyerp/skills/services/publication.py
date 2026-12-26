"""
Publication Service for tinyerp Skill System.
Implements the atomic publication lifecycle:
Draft -> Validate -> Freeze Components -> Create Immutable Version Snapshot -> Update Active Pointer -> Invalidate Cache -> Audit Log.
"""

from datetime import datetime
import logging
from typing import Dict, Any, List
from tinyerp.skills.repository import skill_repo
from tinyerp.skills.cache import skill_cache
from tinyerp.skills.dependency_resolver import dependency_resolver
from tinyerp.skills.versioning import compute_components_content_hash
from tinyerp.skills.models import SkillVersionDocument, SkillComponentDocument
from tinyerp.skills.exceptions import (
    SkillNotFoundException,
    SkillValidationException,
    InvalidPublicationStateException,
)
from tinyerp.skills.schemas import SkillPublishResponse
from tinyerp.skills.metrics import skill_metrics

logger = logging.getLogger(__name__)


class PublicationService:
    def __init__(
        self,
        repo=skill_repo,
        cache=skill_cache,
        resolver=dependency_resolver,
        metrics=skill_metrics,
    ):
        self.repo = repo
        self.cache = cache
        self.resolver = resolver
        self.metrics = metrics

    async def publish_skill(
        self,
        skill_id: str,
        published_by: str = "admin",
        change_summary: str = "Publishing new version",
        replace_manifest: bool = False,
    ) -> SkillPublishResponse:
        """
        Publishes a skill draft into an immutable version snapshot.
        Enforces:
        - Validation of draft components & dependencies
        - Exact pinned dependency mapping
        - Only publishes when genuine changes are detected (Rule 6)
        - Safe sequential integer version allocation (Rule 7, 9)
        - Atomic update: active version updated only after snapshot persisted
        - Failure recovery / rollback cleanup on error (Rule 8)
        - Invalidation of catalogue across workers
        """
        skill = await self.repo.get_skill_or_none(skill_id)
        if not skill:
            raise SkillNotFoundException(skill_id)

        # 1. Validate declared dependencies (check all exist, published, and acyclic)
        resolved_deps = await self.resolver.validate_dependency_graph_for_publication(
            skill_id=skill_id,
            declared_dependencies=skill.dependencies,
        )

        # 2. Gather candidate components for this release
        # Look for draft components first; if none for a component, fall back to active version manifest
        all_skill_comps = await self.repo.list_components_for_skill(skill_id)
        draft_comps = {c.component_id: c for c in all_skill_comps if c.status == "draft"}

        candidate_components: Dict[str, SkillComponentDocument] = dict(draft_comps)

        if skill.active_version is not None and not replace_manifest:
            try:
                active_v_doc = await self.repo.get_version(skill_id, skill.active_version)
                for comp_id, comp_ver in active_v_doc.manifest.items():
                    if comp_id not in candidate_components:
                        comp_doc = await self.repo.get_component(comp_id, version=comp_ver)
                        candidate_components[comp_id] = comp_doc
            except Exception as e:
                logger.warning(f"[PublicationService] Could not load previous version for '{skill_id}': {e}")

        if not candidate_components:
            raise SkillValidationException(f"Cannot publish skill '{skill_id}': No components found.")

        # 3. Determine next version number safely
        all_versions = await self.repo.list_versions(skill_id)
        highest_version = max([v.version for v in all_versions], default=0)
        next_version = highest_version + 1

        # 4. Compute proposed content hash to check if genuine changes exist (Rule 6)
        proposed_components_list = list(candidate_components.values())
        proposed_content_hash = compute_components_content_hash(proposed_components_list, resolved_deps)

        if skill.active_version is not None and not replace_manifest:
            try:
                active_v_doc = await self.repo.get_version(skill_id, skill.active_version)
                if (
                    active_v_doc.content_hash == proposed_content_hash
                    and active_v_doc.resolved_dependencies == resolved_deps
                ):
                    logger.info(
                        f"[PublicationService] Skill '{skill_id}' has identical content hash. Reusing v{skill.active_version}."
                    )
                    return SkillPublishResponse(
                        skill_id=skill_id,
                        version=skill.active_version,
                        status="published",
                        content_hash=active_v_doc.content_hash,
                        manifest_components_count=len(active_v_doc.manifest),
                        resolved_dependencies=active_v_doc.resolved_dependencies,
                        published_at=active_v_doc.published_at or datetime.utcnow(),
                    )
            except Exception:
                pass

        # 5. Freeze components for next_version
        manifest: Dict[str, int] = {}
        frozen_components: List[SkillComponentDocument] = []
        created_frozen_ids: List[str] = []

        try:
            for comp_id, comp in candidate_components.items():
                is_draft = comp.status == "draft" or comp.version != next_version
                if is_draft:
                    frozen_comp = SkillComponentDocument(
                        composite_id=f"{comp.component_id}:v{next_version}",
                        component_id=comp.component_id,
                        version=next_version,
                        skill_id=skill_id,
                        component_type=comp.component_type,
                        name=comp.name,
                        description=comp.description,
                        status="published",
                        content=comp.content,
                        structured_data=comp.structured_data,
                        relationships=comp.relationships,
                        order=comp.order,
                        created_at=datetime.utcnow(),
                        updated_at=datetime.utcnow(),
                    )
                    await self.repo.save_component(frozen_comp)
                    created_frozen_ids.append(frozen_comp.composite_id)
                    frozen_components.append(frozen_comp)
                    manifest[comp.component_id] = next_version

                    # Remove draft document if it has a different composite_id
                    if comp.status == "draft" and comp.composite_id != frozen_comp.composite_id:
                        try:
                            await comp.delete()
                        except Exception:
                            pass
                else:
                    manifest[comp.component_id] = comp.version
                    frozen_components.append(comp)

            # 6. Compute final deterministic content hash
            content_hash = compute_components_content_hash(frozen_components, resolved_deps)

            # 7. Save immutable version snapshot document
            version_doc = SkillVersionDocument(
                version_id=f"{skill_id}:v{next_version}",
                skill_id=skill_id,
                version=next_version,
                status="published",
                metadata={
                    "name": skill.name,
                    "description": skill.description,
                    "type": skill.type,
                    "tags": skill.tags,
                    "triggers": skill.triggers,
                    "capabilities": skill.capabilities,
                    "dependencies": skill.dependencies,
                    "allowed_modes": skill.allowed_modes,
                    "priority": skill.priority,
                    "change_summary": change_summary,
                },
                manifest=manifest,
                resolved_dependencies=resolved_deps,
                content_hash=content_hash,
                published_by=published_by,
                published_at=datetime.utcnow(),
                created_at=datetime.utcnow(),
            )
            await self.repo.create_version(version_doc)

            # 8. Update active version pointer on skill definition
            skill.active_version = next_version
            skill.status = "published"
            await self.repo.update_skill(skill)

        except Exception as pub_err:
            logger.error(f"[PublicationService] Failed to publish skill '{skill_id}': {pub_err}")
            # Recovery: clean up newly created components to avoid partial publication state (Rule 8)
            for comp_cid in created_frozen_ids:
                try:
                    await SkillComponentDocument.find(SkillComponentDocument.composite_id == comp_cid).delete()
                except Exception:
                    pass
            raise

        # 9. Invalidate Redis catalogue cache & prime manifest cache
        try:
            await self.cache.invalidate_skill(skill_id)
            await self.cache.set_manifest(skill_id, next_version, manifest)
        except Exception as e:
            logger.warning(f"[PublicationService] Cache invalidation warning for {skill_id}: {e}")

        # 10. Record audit trail
        await self.repo.record_audit(
            skill_id=skill_id,
            version=next_version,
            action="publish",
            actor_id=published_by,
            details={
                "content_hash": content_hash,
                "manifest_count": len(manifest),
                "resolved_deps": resolved_deps,
                "change_summary": change_summary,
            },
        )

        self.metrics.publication_total += 1
        logger.info(f"[PublicationService] Successfully published skill '{skill_id}' v{next_version}.")

        return SkillPublishResponse(
            skill_id=skill_id,
            version=next_version,
            status="published",
            content_hash=content_hash,
            manifest_components_count=len(manifest),
            resolved_dependencies=resolved_deps,
            published_at=version_doc.published_at or datetime.utcnow(),
        )


# Global singleton instance
publication_service = PublicationService()
