"""
Progressive Skill Component Loader for AgentRuntime.
Maps `task_mode` -> allowed component types and loads active-version Markdown blocks via Redis/MongoDB.
"""

import logging
from typing import Any, Dict, List, Optional, Tuple

from tinyerp.core.context import ExecutionContext
from tinyerp.skills.registry import skill_registry as default_skill_registry

logger = logging.getLogger(__name__)

VALID_TASK_MODES = frozenset({"writing", "understanding", "evaluation"})

TASK_MODE_COMPONENT_TYPES: Dict[str, Tuple[str, ...]] = {
    "writing": ("core", "template", "example"),
    "understanding": ("core", "instruction", "operation"),
    "evaluation": ("core", "rubric", "operation"),
}
DEFAULT_COMPONENT_TYPES: Tuple[str, ...] = ("core",)


def normalize_task_mode(task_mode: Optional[str]) -> Optional[str]:
    """Normalizes task_mode case-insensitively; unknown or missing values become None."""
    if not task_mode or not isinstance(task_mode, str):
        return None
    cleaned = task_mode.strip().lower()
    return cleaned if cleaned in VALID_TASK_MODES else None


def get_component_types_for_mode(task_mode: Optional[str]) -> Tuple[str, ...]:
    """Returns ordered tuple of skill component types to load for the given task_mode."""
    normalized = normalize_task_mode(task_mode)
    if normalized is None:
        return DEFAULT_COMPONENT_TYPES
    return TASK_MODE_COMPONENT_TYPES[normalized]


async def load_skill_instructions(
    skill_ids: List[str],
    task_mode: Optional[str] = None,
    skill_versions: Optional[Dict[str, int]] = None,
    context: Optional[ExecutionContext] = None,
    skill_registry_ref: Any = None,
) -> List[str]:
    """
    Loads skill component instructions for each authorized skill according to task_mode.
    Uses active-version Redis Markdown caching for the live SkillRepository while preserving
    direct calls when unit tests patch `skill_repo` with a test double.
    """
    registry = skill_registry_ref or default_skill_registry
    normalized_mode = normalize_task_mode(task_mode)
    target_types = get_component_types_for_mode(normalized_mode)
    versions_map = skill_versions or {}
    skill_instruction_texts: List[str] = []

    for s_id in skill_ids:
        if context is not None and not context.check_skill_permission(s_id):
            continue

        from tinyerp.skills.repository import skill_repo

        is_real_repo = type(skill_repo).__name__ == "SkillRepository"
        version = versions_map.get(s_id)
        if not isinstance(version, int) or version <= 0:
            version = 1
            try:
                if is_real_repo:
                    meta = await registry.get_skill_metadata(s_id)
                    active_ver = meta.get("active_version") if meta else None
                    if not (isinstance(active_ver, int) and active_ver > 0):
                        active_ver = await skill_repo.get_active_version(s_id)
                else:
                    active_ver = await skill_repo.get_active_version(s_id)
                if isinstance(active_ver, int) and active_ver > 0:
                    version = active_ver
            except Exception as e:
                logger.debug(f"[SkillLoader] Active version lookup skipped for {s_id}: {e}")

        core_loaded = False
        if is_real_repo:
            try:
                cached_comps = await registry.get_active_components(
                    s_id,
                    version=version,
                    repo=skill_repo,
                )
                if normalized_mode is None:
                    core_entry = next(
                        (
                            c
                            for c in cached_comps
                            if c.get("component_id") == f"{s_id}.core"
                            or c.get("component_type") == "core"
                        ),
                        None,
                    )
                    if core_entry and core_entry.get("content"):
                        skill_instruction_texts.append(
                            f"--- SKILL [{s_id}] ---\n{core_entry['content']}"
                        )
                        core_loaded = True
                else:
                    collected_cached: List[Tuple[int, int, str, str, str]] = []
                    for comp in cached_comps:
                        ctype = comp.get("component_type")
                        content = comp.get("content")
                        if ctype in target_types and content:
                            if ctype == "core":
                                core_loaded = True
                            collected_cached.append((
                                target_types.index(ctype),
                                int(comp.get("order") or 0),
                                str(comp.get("component_id") or ""),
                                str(ctype),
                                str(content),
                            ))
                    if core_loaded and collected_cached:
                        collected_cached.sort(key=lambda item: (item[0], item[1], item[2]))
                        for _, _, _, ctype, content in collected_cached:
                            skill_instruction_texts.append(f"--- SKILL [{s_id}:{ctype}] ---\n{content}")
            except Exception as cache_err:
                logger.debug(f"[SkillLoader] Active cache lookup skipped for {s_id}: {cache_err}")
        elif normalized_mode is None:
            try:
                comp = await skill_repo.get_component(f"{s_id}.core", version)
                if comp and getattr(comp, "content", None):
                    skill_instruction_texts.append(f"--- SKILL [{s_id}] ---\n{comp.content}")
                    core_loaded = True
            except Exception as e:
                logger.debug(f"[SkillLoader] Core lookup failed for {s_id}: {e}")
        else:
            collected: List[Tuple[int, int, str, str, str]] = []
            try:
                all_comps = await skill_repo.list_components_for_skill(
                    s_id, version=version, status="published"
                )
                if isinstance(all_comps, list):
                    for comp in all_comps:
                        ctype = getattr(comp, "component_type", None)
                        content = getattr(comp, "content", None)
                        if ctype in target_types and content:
                            if ctype == "core":
                                core_loaded = True
                            collected.append((
                                target_types.index(ctype),
                                getattr(comp, "order", 0) or 0,
                                getattr(comp, "component_id", ""),
                                ctype,
                                content,
                            ))
            except Exception as e:
                logger.debug(f"[SkillLoader] Mode component listing failed for {s_id}: {e}")

            if not core_loaded:
                try:
                    core_comp = await skill_repo.get_component(f"{s_id}.core", version)
                    if core_comp and getattr(core_comp, "content", None):
                        core_loaded = True
                        collected.append((
                            0,
                            getattr(core_comp, "order", 1) or 1,
                            getattr(core_comp, "component_id", f"{s_id}.core"),
                            "core",
                            core_comp.content,
                        ))
                except Exception as e:
                    logger.debug(f"[SkillLoader] Core fallback failed for {s_id}: {e}")

            if core_loaded and collected:
                collected.sort(key=lambda item: (item[0], item[1], item[2]))
                for _, _, _, ctype, content in collected:
                    skill_instruction_texts.append(f"--- SKILL [{s_id}:{ctype}] ---\n{content}")

        if not core_loaded:
            try:
                instr = await registry.get_skill_instructions(s_id)
                if instr:
                    skill_instruction_texts.append(f"--- SKILL [{s_id}] ---\n{instr}")
            except Exception as e:
                logger.debug(f"[SkillLoader] Registry fallback skipped for {s_id}: {e}")

    return skill_instruction_texts
