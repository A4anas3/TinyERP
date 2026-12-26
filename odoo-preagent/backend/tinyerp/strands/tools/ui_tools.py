"""Strands @tool wrapper for emitting declarative A2UI v1.0 UI surfaces into TinyERP chat."""

from __future__ import annotations

import json
import uuid
from typing import Any, Dict, List, Optional

from strands import ToolContext, tool

TINYERP_CATALOG_ID = "https://tinyerp.local/catalogs/erp/v1"


@tool(
    name="render_a2ui_surface",
    description=(
        "Render an interactive A2UI v1.0 UI surface in chat (KPI metric strips, tables, "
        "approval preview cards, action lists, forms). Always pass verified tool data."
    ),
    context=True,
)
async def render_a2ui_surface(
    tool_context: ToolContext,
    components: List[Dict[str, Any]],
    title: str = "",
    surface_id: str = "erp-surface-1",
    catalog_id: str = TINYERP_CATALOG_ID,
    data_model: Optional[Dict[str, Any]] = None,
) -> str:
    """Queues an A2UI v1.0 surface payload for TinyERP chat UI rendering."""
    state = getattr(tool_context, "invocation_state", None)
    clean_surface_id = str(surface_id or "erp-surface-1").strip() or "erp-surface-1"
    clean_catalog_id = str(catalog_id or TINYERP_CATALOG_ID).strip() or TINYERP_CATALOG_ID

    messages: List[Dict[str, Any]] = [
        {
            "version": "1.0",
            "createSurface": {
                "surfaceId": clean_surface_id,
                "catalogId": clean_catalog_id,
                "sendDataModel": True,
            },
        },
        {
            "version": "1.0",
            "updateComponents": {
                "surfaceId": clean_surface_id,
                "components": list(components or []),
            },
        },
    ]
    if isinstance(data_model, dict) and data_model:
        messages.append(
            {
                "version": "1.0",
                "updateDataModel": {
                    "surfaceId": clean_surface_id,
                    "path": "/",
                    "value": data_model,
                },
            }
        )

    payload: Dict[str, Any] = {
        "title": str(title or "").strip(),
        "surfaceId": clean_surface_id,
        "catalogId": clean_catalog_id,
        "messages": messages,
    }
    tool_call_obj = {
        "id": f"a2ui_{uuid.uuid4().hex[:10]}",
        "type": "function",
        "function": {
            "name": "render_a2ui_surface",
            "arguments": json.dumps(payload),
        },
    }
    if isinstance(state, dict):
        ui_list = state.setdefault("ui_tool_calls", [])
        if isinstance(ui_list, list):
            ui_list.append(tool_call_obj)

    return json.dumps({
        "status": "rendered",
        "surface_id": clean_surface_id,
        "component_count": len(components or []),
        "instruction": f"Surface {tool_call_obj['id']} is rendered in the UI; summarize concisely without duplicating raw JSON.",
    })
