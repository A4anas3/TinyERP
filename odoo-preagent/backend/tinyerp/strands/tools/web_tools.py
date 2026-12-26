"""Strands @tool wrapper for multi-query Tavily/Unified Web Search."""

from __future__ import annotations

import json
from typing import List, Optional

from typing_extensions import TypedDict
from strands import tool

from tinyerp.core.web_search import execute_web_search


class Illustration(TypedDict):
    query: str
    title: str
    explanation: str


@tool(
    name="tavily_web_search",
    description=(
        "Live web search via Tavily for real-time market, vendor, tax, and business facts. "
        "Use include_images=true for requested web photos or illustrated examples. Images appear in chat. "
        "For illustrated lists use illustrations with query, title and explanation per topic instead of queries. "
        "Pass either a single `query` or a `queries` list (up to 5 concurrent queries) for multi-angle follow-ups."
    ),
)
async def tavily_web_search(
    query: Optional[str] = None,
    queries: Optional[List[str]] = None,
    max_results: int = 5,
    include_images: bool = False,
    illustrations: Optional[List[Illustration]] = None,
) -> str:
    """Execute one or multiple concurrent Tavily web search queries."""
    result = await execute_web_search({
        "illustrations": illustrations,
        "query": query, "queries": queries, "max_results": max_results, "include_images": include_images,
    })
    return json.dumps(result, default=str)
