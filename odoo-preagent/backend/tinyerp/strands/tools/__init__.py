"""TinyERP Strands @tool registry mapping YAML tool names to callables."""

from __future__ import annotations

from typing import Any, Dict, Iterable, List

from security.jwt_auth import primary_role
from tinyerp.core.auth_context import get_caller_claims
from tinyerp.erp.store import load_erp_tools_config
from tinyerp.strands.diagrams.generator import generate_svg
from tinyerp.strands.tools.erp_tools import ERP_TOOL_ROLES, ERP_TOOLS, SCHOOL_ROLES
from tinyerp.strands.tools.knowledge_tools import search_coaching_knowledge
from tinyerp.strands.tools.skill_tools import list_skills, load_skill_catalog_prompt, view_skill
from tinyerp.strands.tools.ui_tools import render_a2ui_surface
from tinyerp.strands.tools.web_tools import tavily_web_search
from tinyerp.strands.tools.workspace_pdf_tools import create_pdf, write_workspace_file

STRANDS_TOOL_MAP: Dict[str, Any] = {
    **ERP_TOOLS,
    "search_coaching_knowledge": search_coaching_knowledge,
    "tavily_web_search": tavily_web_search,
    "generate_svg": generate_svg,
    "list_skills": list_skills,
    "view_skill": view_skill,
    "render_a2ui_surface": render_a2ui_surface,
    "write_workspace_file": write_workspace_file,
    "create_pdf": create_pdf,
}


def _offered_to_caller(name: str) -> bool:
    """Whether the current caller's role gets this tool. Without a caller every tool fails closed when used."""
    claims = get_caller_claims()
    if claims is None:
        return True
    role = primary_role(claims)
    if name in ERP_TOOL_ROLES:
        return role in ERP_TOOL_ROLES[name]
    # The other tools (skills, files, web) are for the office, apart from the coaching guide.
    return role in SCHOOL_ROLES or name == "search_coaching_knowledge"


def resolve_strands_tools(tool_names: Iterable[str], *, allow_all: bool = False) -> List[Any]:
    """Resolves YAML tool names to the Strands @tool callables the current caller may use."""
    names = [str(n or "").strip() for n in tool_names]
    if allow_all or "*" in names or "all" in [n.lower() for n in names]:
        names = list(STRANDS_TOOL_MAP)
    configured = load_erp_tools_config().get("tools") or {}
    return [
        STRANDS_TOOL_MAP[n]
        for n in names
        if n in STRANDS_TOOL_MAP and (configured.get(n) or {}).get("enabled", True) and _offered_to_caller(n)
    ]


__all__ = [
    "ERP_TOOLS",
    "STRANDS_TOOL_MAP",
    "load_skill_catalog_prompt",
    "resolve_strands_tools",
]
