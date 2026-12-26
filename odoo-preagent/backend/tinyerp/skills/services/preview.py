"""
Preview Service for tinyerp Skill System.
Enables administrators to inspect hierarchical component trees, simulate selections, and preview assembled contexts.
"""

import logging
from typing import Any, Dict, List, Optional
from tinyerp.skills.repository import skill_repo
from tinyerp.skills.selector import skill_selector
from tinyerp.skills.context_builder import context_builder
from tinyerp.skills.schemas import SkillContextResponse

logger = logging.getLogger(__name__)


class PreviewService:
    def __init__(self, repo=skill_repo, selector=skill_selector, builder=context_builder):
        self.repo = repo
        self.selector = selector
        self.builder = builder

    async def preview_hierarchy(self, skill_id: str, version: Optional[int] = None) -> Dict[str, Any]:
        """
        Builds a hierarchical tree representation of components for the skill.
        """
        skill = await self.repo.get_skill(skill_id)
        effective_version = version or skill.active_version
        components = await self.repo.list_components_for_skill(skill_id, version=effective_version)

        by_id = {c.component_id: c for c in components}
        roots = []
        children_ids = set()

        for c in components:
            for rel in c.relationships:
                if rel.get("relationship_type") in ("contains", "requires"):
                    children_ids.add(rel.get("target_id"))

        for c in components:
            if c.component_id not in children_ids:
                roots.append(self._build_tree_node(c, by_id))

        return {
            "skill_id": skill_id,
            "version": effective_version,
            "total_components": len(components),
            "hierarchy": roots,
        }

    def _build_tree_node(self, comp, by_id: Dict[str, Any]) -> Dict[str, Any]:
        node = {
            "component_id": comp.component_id,
            "name": comp.name,
            "type": comp.component_type,
            "order": comp.order,
            "relationships": comp.relationships,
            "children": [],
        }
        for rel in comp.relationships:
            target_id = rel.get("target_id")
            if target_id in by_id and rel.get("relationship_type") == "contains":
                node["children"].append(self._build_tree_node(by_id[target_id], by_id))
        return node

    async def preview_selection(self, request_text: str, task_mode: Optional[str] = None) -> Dict[str, Any]:
        """Simulates selection and returns scores and reasons."""
        result = await self.selector.select_skills(request=request_text, task_mode=task_mode)
        return result.model_dump()

    async def preview_context(
        self,
        request_text: str,
        task_mode: Optional[str] = None,
        topic: Optional[str] = None,
        token_budget: Optional[int] = None,
    ) -> SkillContextResponse:
        """Simulates full selection and context build pipeline."""
        selection = await self.selector.select_skills(request=request_text, task_mode=task_mode)
        context = await self.builder.build_context(
            selected_skill_ids=selection.selected_skill_ids,
            pinned_versions=selection.selected_versions,
            task_mode=task_mode,
            topic=topic,
            token_budget=token_budget,
            strategy_used=selection.strategy_used,
        )
        return context


# Global singleton instance
preview_service = PreviewService()
