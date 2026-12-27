"""
Strands @tool wrappers for discovering and loading published ERP skills cleanly.
Skills govern both domain guidelines and tool-calling workflows without restrictions.
"""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any, Dict, List, Optional

from strands import ToolContext, tool

from tinyerp.core.file_skills import chat_skill_instructions, chat_skills
from tinyerp.core.skill_loader import load_skill_instructions, normalize_task_mode
from tinyerp.skills.registry import skill_registry

logger = logging.getLogger(__name__)

_COMPONENT_PRIORITY = {
    "core": 0,
    "instruction": 1,
    "operation": 2,
    "rubric": 3,
    "template": 4,
    "example": 5,
}


def _skills_backend_available(target_fn: Any = None) -> bool:
    """True if a test mock is installed or Beanie ODM has initialized SkillDefinitionDocument."""
    if target_fn is not None and hasattr(target_fn, "assert_called"):
        return True
    try:
        from tinyerp.skills.models import SkillDefinitionDocument

        return getattr(SkillDefinitionDocument, "_document_settings", None) is not None
    except Exception:
        return False


async def load_skill_catalog_prompt() -> str:
    """
    Loads the compact L0 skill directory from `skill_registry` (fail-open if offline)
    so the orchestrator can discover published skills and their tool workflows.
    Without a registry the skills bundled in `skills_md/` are offered.
    """
    if not _skills_backend_available(getattr(skill_registry, "get_catalogue", None)):
        catalogue = chat_skills()
    else:
        try:
            catalogue = await asyncio.wait_for(skill_registry.get_catalogue(), timeout=1.5)
        except Exception as exc:
            logger.debug("[StrandsSkills] L0 catalog lookup skipped: %s", exc)
            return ""

    if not isinstance(catalogue, list) or not catalogue:
        return ""

    lines: List[str] = []
    for item in catalogue:
        if not isinstance(item, dict):
            continue
        sid = str(item.get("skill_id") or "").strip()
        if not sid:
            continue
        name = str(item.get("name") or sid).strip()
        desc = str(item.get("description") or "").strip()
        triggers = [str(t).strip() for t in (item.get("triggers") or []) if str(t).strip()]
        trigger_note = f" (triggers: {', '.join(triggers[:6])})" if triggers else ""
        lines.append(f"- `{sid}` ({name}): {desc}{trigger_note}")

    if not lines:
        return ""
    return (
        "[AVAILABLE SKILLS — DOMAIN RULES & TOOL-CALLING WORKFLOWS]:\n"
        "When a question matches a skill, call `view_skill(skill_id=...)` first to load its steps, "
        "then invoke any tools directed by the skill:\n"
        + "\n".join(lines)
    )


@tool(
    name="list_skills",
    description="List all published ERP skills (skill_id, name, description, triggers, tags) so you can discover any available skill and its tool-calling workflow.",
)
async def list_skills() -> str:
    """Lists all published skills from MongoDB/SkillRegistry."""
    if not _skills_backend_available(getattr(skill_registry, "get_catalogue", None)):
        return json.dumps({"skills": [], "status": "registry_not_initialized"})
    try:
        catalogue = await asyncio.wait_for(skill_registry.get_catalogue(), timeout=2.0)
    except Exception as exc:
        logger.warning("[StrandsSkills] list_skills failed: %s", exc)
        return json.dumps({"skills": [], "error": str(exc)})

    skills = [
        {
            "skill_id": item.get("skill_id"),
            "name": item.get("name"),
            "description": item.get("description"),
            "triggers": item.get("triggers") or [],
            "tags": item.get("tags") or [],
            "allowed_modes": item.get("allowed_modes") or [],
        }
        for item in (catalogue or [])
        if isinstance(item, dict) and item.get("skill_id")
    ]
    return json.dumps({"total": len(skills), "skills": skills}, default=str)


@tool(
    name="view_skill",
    description="Load full published ERP skill instructions (including core rules, rubrics, templates, and tool-calling workflows) for any skill_id returned by list_skills or known ERP domain.",
    context=True,
)
async def view_skill(
    tool_context: ToolContext,
    skill_id: str,
    task_mode: Optional[str] = None,
) -> str:
    """Loads full published skill instructions from SkillRegistry without stripping operation/tool guidance."""
    req_skill = (skill_id or "").strip()
    if not req_skill:
        return json.dumps({"error": "skill_id is required."})

    state = getattr(tool_context, "invocation_state", None) or {}
    norm_mode = normalize_task_mode(task_mode) or normalize_task_mode(state.get("task_mode"))
    versions = state.get("selected_skill_versions") or {}

    blocks: List[str] = []
    # When no narrow task_mode filter is requested, load ALL active components (core, instruction,
    # operation, rubric, template, example) so skill tool-calling steps are never omitted.
    if norm_mode is None and _skills_backend_available(getattr(skill_registry, "get_active_components", None)):
        try:
            pinned_ver = versions.get(req_skill)
            comps = await asyncio.wait_for(
                skill_registry.get_active_components(req_skill, version=pinned_ver),
                timeout=2.0,
            )
            if isinstance(comps, list) and comps:
                ordered = sorted(
                    [c for c in comps if isinstance(c, dict) and c.get("content")],
                    key=lambda c: (
                        _COMPONENT_PRIORITY.get(str(c.get("component_type") or ""), 99),
                        int(c.get("order") or 0),
                        str(c.get("component_id") or ""),
                    ),
                )
                blocks = [
                    f"--- SKILL [{req_skill}:{c.get('component_type') or 'component'}] ---\n{c['content']}"
                    for c in ordered
                ]
        except Exception as exc:
            logger.debug("[StrandsSkills] Full component load fallback for %s: %s", req_skill, exc)

    if not blocks and not _skills_backend_available(getattr(skill_registry, "get_active_components", None)):
        bundled = chat_skill_instructions(req_skill)
        if not bundled:
            return json.dumps({"error": f"No published instructions found for '{req_skill}'."})
        blocks = [f"--- SKILL [{req_skill}] ---\n{bundled}"]

    if not blocks:
        blocks = await load_skill_instructions(
            skill_ids=[req_skill],
            task_mode=norm_mode,
            skill_versions=versions,
            skill_registry_ref=skill_registry,
        )

    if not blocks:
        return json.dumps({"error": f"No published instructions found for '{req_skill}'."})

    joined = "\n\n".join(blocks)
    return json.dumps({"status": "loaded", "skill_id": req_skill, "task_mode": norm_mode, "instructions": joined})
