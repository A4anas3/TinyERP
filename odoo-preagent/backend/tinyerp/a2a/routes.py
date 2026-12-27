"""
Agent-to-Agent (A2A) protocol endpoints for TinyERP Copilot.

Exposes:
- GET  /.well-known/agent.json   (Public Agent Card generated dynamically from YAML config)
- POST /a2a                      (JWT-authenticated task delegation; supports JSON-RPC 2.0 & simple REST payloads)
- GET  /a2a/tasks/{task_id}      (JWT-authenticated task status/result lookup)
"""

from __future__ import annotations

import json
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status

from security.jwt_auth import (
    extract_roles,
    get_auth_config,
    get_current_user_payload,
    is_admin_payload,
    require_school_role,
)
from security.tenant import resolve_tenant_id
from tinyerp.core.auth_context import caller_auth_context, normalize_jwt
from tinyerp.erp.store import erp_store, load_erp_tools_config
from tinyerp.strands.tools import ERP_TOOLS, resolve_strands_tools

logger = logging.getLogger(__name__)
a2a_router = APIRouter(tags=["A2A Protocol"])

# In-memory task registry for hackathon demo A2A delegation
_A2A_TASKS: Dict[str, Dict[str, Any]] = {}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def build_agent_card() -> Dict[str, Any]:
    """Build the A2A Agent Card dynamically from erp_tools.yaml and strands_config.yaml."""
    public_url = os.getenv("A2A_PUBLIC_URL", "http://localhost:8000").rstrip("/")
    jwks_url, issuer = get_auth_config()
    tool_cfg = load_erp_tools_config()
    a2a_meta = tool_cfg.get("a2a") or {}

    skills: List[Dict[str, Any]] = []
    for tool_id, meta in (tool_cfg.get("tools") or {}).items():
        if not isinstance(meta, dict) or not meta.get("enabled", True):
            continue
        skills.append({
            "id": tool_id,
            "name": tool_id.replace("_", " ").title(),
            "description": meta.get("description", ""),
            "tags": [meta.get("category", "erp"), "read-only" if meta.get("read_only", True) else "write"],
            "requiredRoles": [str(r).upper() for r in (meta.get("roles") or ["USER"])],
            "inputModes": ["text", "json"],
            "outputModes": ["text", "json"],
        })

    # Include Strands specialists from YAML config when loadable
    try:
        from tinyerp.strands.config.settings import get_strands_settings
        strands_cfg = get_strands_settings()
        for sid, spec in strands_cfg.specialists.items():
            skills.append({
                "id": f"specialist:{sid}",
                "name": spec.name,
                "description": spec.description,
                "tags": ["specialist", "multi-agent", "strands"],
                "inputModes": ["text"],
                "outputModes": ["text", "json"],
            })
    except Exception as exc:
        logger.debug("[A2A] Strands specialists not loaded into card: %s", exc)

    return {
        "name": a2a_meta.get("agent_name", "TinyAI"),
        "description": a2a_meta.get(
            "description",
            "Read-only TinyERP assistant for learners, schedule, fleet and finance.",
        ),
        "url": f"{public_url}/a2a",
        "version": str(tool_cfg.get("version", "1.0.0")),
        "protocolVersion": str(a2a_meta.get("protocol_version", "0.2.1")),
        "provider": {
            "organization": "TinyERP",
            "url": public_url,
        },
        "capabilities": {
            "streaming": True,
            "pushNotifications": False,
            "stateTransitionHistory": True,
        },
        "authentication": {
            "schemes": ["Bearer"],
            "type": "oauth2-jwks",
            "issuer": issuer,
            "jwksUrl": jwks_url,
        },
        "defaultInputModes": ["text", "json"],
        "defaultOutputModes": ["text", "json"],
        "skills": skills,
    }


def _extract_prompt_text(body: Dict[str, Any]) -> str:
    """Extract task text from either JSON-RPC A2A message params or simple REST body."""
    if isinstance(body.get("prompt"), str) and body["prompt"].strip():
        return body["prompt"].strip()
    if isinstance(body.get("task"), str) and body["task"].strip():
        return body["task"].strip()
    params = body.get("params") if isinstance(body.get("params"), dict) else {}
    msg = params.get("message") if isinstance(params.get("message"), dict) else {}
    parts = msg.get("parts") if isinstance(msg.get("parts"), list) else []
    texts = [str(p.get("text", "")).strip() for p in parts if isinstance(p, dict) and p.get("text")]
    if texts:
        return "\n".join(texts)
    if isinstance(params.get("prompt"), str):
        return params["prompt"].strip()
    return ""


# First match wins. Anything else must name a skill explicitly.
_PROMPT_SKILLS = (
    (("payroll history", "past payroll", "salary history"), "erp_list_payroll_history"),
    (("payroll", "salary", "salaries"), "erp_list_payroll"),
    (("expense",), "erp_list_expenses"),
    (("notification",), "erp_list_notifications"),
    (("call list", "call task", "call queue", "operator call"), "erp_list_call_tasks"),
    (("call log", "call history"), "erp_list_call_logs"),
    (("unconfirmed",), "erp_list_unconfirmed_lessons"),
    (("feedback",), "erp_list_lesson_feedback"),
    (("mock test", "mock readiness"), "erp_list_mock_readiness"),
    (("enrolment", "enrollment"), "erp_list_enrolments"),
    (("dues", "owe", "overdue", "outstanding"), "erp_list_dues"),
    (("invoice", "bill"), "erp_list_invoices"),
    (("payment",), "erp_list_payments"),
    (("breakdown",), "erp_list_breakdowns"),
    (("fine", "challan"), "erp_list_fines"),
    (("fleet", "vehicle", "car status"), "erp_get_fleet_overview"),
    (("timetable", "schedule", "lesson"), "erp_get_timetable"),
    (("licence", "license"), "erp_list_licence_cases"),
    (("enquir",), "erp_list_enquiries"),
    (("learner", "student"), "erp_list_learners"),
    (("kpi", "income", "revenue", "dashboard"), "erp_get_business_dashboard"),
)


def _resolve_skill(skill: Optional[str], prompt: str) -> str:
    if skill:
        if skill not in ERP_TOOLS:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Unknown skill '{skill}'.")
        return skill
    low = prompt.lower()
    for words, name in _PROMPT_SKILLS:
        if any(word in low for word in words):
            return name
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Could not match this prompt to a skill. Send 'skill' with an id from /.well-known/agent.json.",
    )


async def _execute_delegated_skill(
    *,
    skill: Optional[str],
    prompt: str,
    arguments: Dict[str, Any],
    claims: Dict[str, Any],
    token: Optional[str],
) -> Dict[str, Any]:
    """Run one read-only ERP tool as the caller. No language model is involved."""
    name = _resolve_skill(skill, prompt)
    fn = resolve_strands_tools([name])
    if not fn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Skill '{name}' is disabled.")
    try:
        with caller_auth_context(claims=claims, token=token):
            raw = await fn[0](**arguments)
    except TypeError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid arguments for '{name}'.") from exc
    result = raw if isinstance(raw, dict) else json.loads(raw)
    if "error" in result:
        raise HTTPException(status_code=int(result.get("status_code") or 502), detail=result["error"])
    data = result["data"]
    count = data.get("totalItems") if isinstance(data, dict) else len(data) if isinstance(data, list) else None
    label = name.removeprefix("erp_").replace("_", " ").capitalize()
    summary = f"{label}: {count} record(s)." if count is not None else f"{label}: done."
    return {"skill": name, "summary": summary, "data": data}


@a2a_router.get("/.well-known/agent.json")
async def get_agent_card() -> Dict[str, Any]:
    """Public A2A Agent Card discovery endpoint."""
    return build_agent_card()


@a2a_router.post("/a2a")
async def handle_a2a_request(
    body: Dict[str, Any],
    request: Request,
    claims: dict = Depends(require_school_role),
) -> Dict[str, Any]:
    """
    Handle A2A task delegation with odoo-Auth RS256 Bearer JWT verification.
    Supports JSON-RPC 2.0 (`message/send`, `tasks/send`, `tasks/get`, `tasks/cancel`)
    and direct REST delegation (`{ "skill": "...", "prompt": "..." }`).
    """
    user_id = str(claims.get("sub") or "")
    is_rpc = "jsonrpc" in body or "method" in body
    rpc_id = body.get("id")
    method = str(body.get("method") or "tasks/send").strip()
    params = body.get("params") if isinstance(body.get("params"), dict) else {}

    # JSON-RPC tasks/get lookup
    if method == "tasks/get":
        task_id = str(params.get("id") or body.get("task_id") or "")
        task = _A2A_TASKS.get(task_id)
        if not task or (task["owner_id"] != user_id and not is_admin_payload(claims)):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="A2A task not found.")
        return {"jsonrpc": "2.0", "id": rpc_id, "result": task["result"]} if is_rpc else task["result"]

    if method == "tasks/cancel":
        task_id = str(params.get("id") or body.get("task_id") or "")
        task = _A2A_TASKS.get(task_id)
        if not task or (task["owner_id"] != user_id and not is_admin_payload(claims)):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="A2A task not found.")
        task["result"]["status"] = {"state": "canceled", "timestamp": _now_iso()}
        return {"jsonrpc": "2.0", "id": rpc_id, "result": task["result"]} if is_rpc else task["result"]

    if method == "agent/authenticatedExtendedCard":
        card = build_agent_card()
        return {"jsonrpc": "2.0", "id": rpc_id, "result": card} if is_rpc else card

    prompt = _extract_prompt_text(body)
    skill = str(body.get("skill") or params.get("skill") or "").strip() or None
    if not prompt and not skill:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide 'prompt', 'task', 'skill', or JSON-RPC params.message.parts.",
        )

    arguments = body.get("arguments") or params.get("arguments") or {}
    if not isinstance(arguments, dict):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="'arguments' must be an object.")
    outcome = await _execute_delegated_skill(
        skill=skill,
        prompt=prompt,
        arguments=arguments,
        claims=claims,
        token=normalize_jwt(request.headers.get("authorization")),
    )
    task_id = str(params.get("id") or body.get("task_id") or f"a2a_{uuid.uuid4().hex[:12]}")
    now = _now_iso()

    task_result = {
        "id": task_id,
        "status": {
            "state": "completed",
            "timestamp": now,
            "message": {
                "role": "agent",
                "parts": [{"type": "text", "text": outcome["summary"]}],
            },
        },
        "artifacts": [
            {
                "name": outcome["skill"],
                "parts": [
                    {"type": "text", "text": outcome["summary"]},
                    {"type": "data", "data": outcome["data"]},
                ],
            }
        ],
        "metadata": {
            "skill": outcome["skill"],
            "delegated_by": user_id,
            "roles": sorted(r.upper() for r in extract_roles(claims)),
        },
    }

    _A2A_TASKS[task_id] = {"owner_id": user_id, "result": task_result, "created_at": now}
    await erp_store.append_audit(
        "a2a.task.completed",
        user_id,
        resolve_tenant_id(claims),
        {"task_id": task_id, "skill": outcome["skill"], "prompt_preview": prompt[:120]},
    )

    if is_rpc:
        return {"jsonrpc": "2.0", "id": rpc_id, "result": task_result}
    return task_result


@a2a_router.get("/a2a/tasks/{task_id}")
async def get_a2a_task(
    task_id: str,
    claims: dict = Depends(get_current_user_payload),
) -> Dict[str, Any]:
    task = _A2A_TASKS.get(task_id)
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="A2A task not found.")
    if task["owner_id"] != str(claims.get("sub") or "") and not is_admin_payload(claims):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this A2A task.")
    return task["result"]
