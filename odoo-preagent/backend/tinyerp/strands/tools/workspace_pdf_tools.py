"""Strands @tool wrappers for per-run sandboxed `.md` workspace & PDF compilation."""

from __future__ import annotations

import json
from typing import Optional

from strands import ToolContext, tool


@tool(
    name="write_workspace_file",
    description=(
        "Write or append a `.md` Markdown section file inside this run's isolated workspace "
        "when building large multi-part downloadable PDFs before calling `create_pdf(source_file=...)`."
    ),
    context=True,
)
async def write_workspace_file(
    tool_context: ToolContext,
    filename: str,
    content: str,
    append: bool = False,
) -> str:
    """Write or append a validated `.md` file in the per-run RunWorkspace."""
    state = getattr(tool_context, "invocation_state", None) or {}
    workspace = state.get("workspace")
    if workspace is None:
        return json.dumps({"status": "error", "error": "Workspace not initialized for this run."})
    res = await workspace.write_file(filename=filename, content=content, append=bool(append))
    return json.dumps(res, default=str)


@tool(
    name="create_pdf",
    description=(
        "Compile ONE real downloadable PDF from `markdown_content` (short/medium PDFs) or a saved workspace "
        "`source_file` (e.g. 'dossier.md' drafted via `write_workspace_file`). Returns verified `page_count`."
    ),
    context=True,
)
async def create_pdf(
    tool_context: ToolContext,
    title: str,
    domain: str = "General",
    mode: str = "standard",
    source_file: Optional[str] = None,
    markdown_content: Optional[str] = None,
    theme: Optional[str] = None,
    primary_color: Optional[str] = None,
    accent_color: Optional[str] = None,
) -> str:
    """Compile downloadable PDF using the run's isolated RunWorkspace."""
    state = getattr(tool_context, "invocation_state", None) or {}
    workspace = state.get("workspace")
    if workspace is None:
        return json.dumps({"status": "error", "error": "Workspace not initialized for this run."})
    res = await workspace.create_pdf(
        title=title,
        domain=domain,
        mode=mode,
        source_file=source_file,
        markdown_content=markdown_content,
        theme=theme,
        primary_color=primary_color,
        accent_color=accent_color,
    )
    return json.dumps(res, default=str)
