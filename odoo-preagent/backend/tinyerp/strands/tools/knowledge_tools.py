"""Read-only @tool that searches the coaching knowledge base. It never touches ERP records."""

from __future__ import annotations

import json

from strands import tool

from tinyerp.core.auth_context import extract_caller_roles, get_caller_claims, requires
from tinyerp.rag.knowledge import KnowledgeError, search
from tinyerp.strands.tools.erp_tools import SCHOOL_ROLES

MAX_QUERY_CHARS = 300


@tool(
    name="search_coaching_knowledge",
    description=(
        "Search FirstGear's coaching guide: course advice, Pune RTO licence process, lesson plans, teaching tips, "
        "vehicle care, cancellation and refund policy, FAQs. Returns passages to cite. Use for policy, how-to and "
        "coaching questions, never for records of people, lessons, vehicles or money. Leave personal details out of the query."
    ),
)
@requires(*SCHOOL_ROLES)
async def search_coaching_knowledge(query: str, limit: int = 4) -> str:
    """Search the coaching guide.

    Args:
        query: Short, specific phrase in English, for example "late cancellation rule".
        limit: Number of passages, 1 to 8.
    """
    text = " ".join(str(query or "").split())[:MAX_QUERY_CHARS]
    if len(text) < 3:
        return json.dumps({"error": "query must have at least 3 characters.", "status_code": 400})
    try:
        passages = await search(text, extract_caller_roles(get_caller_claims() or {}), limit)
    except KnowledgeError as exc:
        return json.dumps({"error": str(exc), "status_code": 503})
    result = {"source": "coaching_knowledge", "passages": passages}
    if not passages:
        result["note"] = "Nothing relevant found. Say the coaching guide does not cover this."
    return json.dumps(result, ensure_ascii=False)
