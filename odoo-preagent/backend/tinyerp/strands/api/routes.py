"""Unified FastAPI routes for TinyERP Copilot (Strands multi-agent, odoo-Auth RS256 JWKS auth)."""

from __future__ import annotations

import asyncio
import logging
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from security.jwt_auth import get_current_user, get_current_user_payload, primary_role, require_tinyai_role
from tinyerp.core.auth_context import normalize_jwt
from tinyerp.core.database.redis import get_redis_client
from tinyerp.core.idempotency import SubmissionId, reserve_submission
from tinyerp.core.media import validate_and_sanitize_photos
from tinyerp.core.pdf.gcs_pdf_store import gcs_pdf_store
from tinyerp.core.pdf.pdf_builder import pdf_builder
from tinyerp.core.pdf.weasyprint_builder import weasyprint_builder
from tinyerp.core.steering_api import SteerRequest, steer_owned_run
from tinyerp.memory.models import AgentSessionDocument, AgentSessionMessageDocument
from tinyerp.strands.agents.orchestrator import StrandsRunRecord, strands_engine
from tinyerp.strands.memory import resolve_tenant_id
from tinyerp.strands.tools.erp_tools import SCHOOL_ROLES

logger = logging.getLogger(__name__)
api_routes = APIRouter(
    prefix="/tinyerp",
    tags=["TinyAI"],
    dependencies=[Depends(require_tinyai_role)],
)


class CreateRunRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=20000)
    conversation_id: Optional[str] = "default"
    mode: Optional[Literal["agents_as_tools", "swarm", "graph", "single"]] = None
    target_agent: Optional[str] = None
    task_mode: Optional[str] = None
    images: Optional[List[str]] = None
    submission_id: Optional[SubmissionId] = None
    erp_context: Optional[Dict[str, Any]] = None


class CreateRunResponse(BaseModel):
    run_id: str
    status: str
    mode: str
    message: str


class RenameSessionRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)


def _get_authorized_run(run_id: str, user_id: str, tenant_id: str) -> StrandsRunRecord:
    rec = strands_engine._runs.get(run_id)
    if rec is None or str(rec.user_id) != str(user_id) or str(rec.tenant_id) != str(tenant_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Run not found.")
    return rec


@api_routes.get("/runs/agents")
async def list_agents(_: str = Depends(get_current_user)) -> List[Dict[str, Any]]:
    return [
        {"id": sid, "name": spec.name, "tool_name": spec.tool_name, "description": spec.description}
        for sid, spec in strands_engine.settings.specialists.items()
    ]


@api_routes.post("/runs", response_model=CreateRunResponse, status_code=status.HTTP_202_ACCEPTED)
async def create_run(
    req: CreateRunRequest,
    request: Request,
    user_id: str = Depends(get_current_user),
    caller_claims: dict = Depends(get_current_user_payload),
):
    tenant_id = resolve_tenant_id(caller_claims)
    user_email = str(caller_claims.get("email") or "").strip().lower()
    caller_jwt = normalize_jwt(request.headers.get("authorization"))
    effective_mode = req.mode or strands_engine.settings.runtime.default_mode
    if primary_role(caller_claims) not in SCHOOL_ROLES:
        # The specialists are office desks. Everyone else gets the single assistant with their own tools.
        effective_mode, req.target_agent = "single", None

    validated_photos = []
    if req.images:
        validated_photos = validate_and_sanitize_photos(req.images)

    def _validate() -> None:
        if req.target_agent and req.target_agent not in strands_engine.settings.specialists:
            raise HTTPException(status_code=400, detail=f"Unknown specialist '{req.target_agent}'.")

    run_id, launch = await reserve_submission(
        req, tenant_id, user_id, _validate, get_redis_client, execution_mode=effective_mode,
    )
    if not launch:
        original = _get_authorized_run(run_id, user_id, tenant_id)
        return CreateRunResponse(
            run_id=run_id, status=original.status, mode=original.mode, message="Reused the original run.",
        )

    pending = strands_engine.init_pending_run(
        run_id=run_id,
        user_id=user_id,
        prompt=req.prompt,
        mode=effective_mode,
        conversation_id=req.conversation_id or "default",
    )
    pending.tenant_id = tenant_id
    pending.task = asyncio.create_task(
        strands_engine.execute_run(
            prompt=req.prompt,
            user_id=user_id,
            user_email=user_email,
            conversation_id=req.conversation_id or "default",
            run_id=run_id,
            mode=effective_mode,
            target_agent=req.target_agent,
            task_mode=req.task_mode,
            images=validated_photos,
            caller_claims=caller_claims,
            caller_jwt=caller_jwt,
        )
    )
    return CreateRunResponse(run_id=run_id, status="pending", mode=effective_mode, message="Request received.")


@api_routes.get("/runs/active")
async def list_active_runs(
    user_id: str = Depends(get_current_user),
    claims: dict = Depends(get_current_user_payload),
) -> Dict[str, Any]:
    runs = strands_engine.list_active_runs(user_id=str(user_id), tenant_id=resolve_tenant_id(claims))
    return {"runs": runs}


@api_routes.get("/runs/{run_id}")
async def get_run_status(
    run_id: str,
    user_id: str = Depends(get_current_user),
    claims: dict = Depends(get_current_user_payload),
) -> Dict[str, Any]:
    rec = _get_authorized_run(run_id, user_id, resolve_tenant_id(claims))
    return {
        "run_id": rec.run_id,
        "status": rec.status,
        "mode": rec.mode,
        "conversation_id": rec.conversation_id,
        "final_text": rec.final_response,
        "error_message": rec.error_message,
        "total_tokens": rec.total_tokens,
        "pdf_meta": rec.pdf_meta,
        "actions": rec.actions,
    }


@api_routes.get("/runs/{run_id}/events")
async def stream_run_events(
    run_id: str,
    last_event_id: Optional[str] = Query(None, alias="last_event_id"),
    header_last_event_id: Optional[str] = Header(None, alias="Last-Event-ID"),
    user_id: str = Depends(get_current_user),
    claims: dict = Depends(get_current_user_payload),
):
    _get_authorized_run(run_id, user_id, resolve_tenant_id(claims))
    effective_last_id = header_last_event_id or last_event_id
    return StreamingResponse(
        strands_engine.stream_events(run_id, last_event_id=effective_last_id),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@api_routes.post("/runs/{run_id}/steer")
async def steer_run(
    run_id: str,
    req: SteerRequest,
    user_id: str = Depends(get_current_user),
    claims: dict = Depends(get_current_user_payload),
):
    rec = _get_authorized_run(run_id, user_id, resolve_tenant_id(claims))
    return await steer_owned_run(rec, req)


@api_routes.post("/runs/{run_id}/cancel")
async def cancel_run(
    run_id: str,
    user_id: str = Depends(get_current_user),
    claims: dict = Depends(get_current_user_payload),
):
    rec = _get_authorized_run(run_id, user_id, resolve_tenant_id(claims))
    await strands_engine.cancel(rec)
    return {"run_id": rec.run_id, "cancelled": rec.cancel_signal.is_set(), "status": rec.status}


@api_routes.get("/runs/{run_id}/pdf")
async def download_run_pdf(
    run_id: str,
    user_id: str = Depends(get_current_user),
    claims: dict = Depends(get_current_user_payload),
):
    rec = _get_authorized_run(run_id, user_id, resolve_tenant_id(claims))
    pdf_meta = rec.pdf_meta or {}
    filename = str(pdf_meta.get("filename") or "").strip()
    if not filename:
        raise HTTPException(status_code=404, detail="No PDF generated for this run.")
    local_path = Path(pdf_meta.get("path") or "")
    if local_path.is_file():
        return FileResponse(path=str(local_path), filename=filename, media_type="application/pdf")
    if gcs_pdf_store.enabled:
        url = gcs_pdf_store.get_signed_url(pdf_meta.get("object_key") or filename)
        if url:
            return {"download_url": url, "filename": filename}
    raise HTTPException(status_code=404, detail="PDF file not available.")


@api_routes.get("/runs/history/sessions")
async def list_sessions(
    days: int = Query(7, ge=1, le=365),
    limit: int = Query(50, ge=1, le=100),
    page: int = Query(1, ge=1),
    user_id: str = Depends(get_current_user),
    claims: dict = Depends(get_current_user_payload),
) -> Dict[str, Any]:
    tenant_id = resolve_tenant_id(claims)
    skip = (page - 1) * limit
    try:
        sessions = await AgentSessionDocument.find(
            {"tenant_id": tenant_id, "owner_id": str(user_id)}
        ).sort("-updated_at").skip(skip).limit(limit).to_list()
        return {
            "sessions": [
                {
                    "session_id": s.session_id,
                    "title": getattr(s, "title", None) or "New ERP session",
                    "updated_at": s.updated_at.isoformat() if getattr(s, "updated_at", None) else None,
                }
                for s in sessions
            ],
            "page": page,
            "limit": limit,
            "days": days,
        }
    except Exception as exc:
        logger.debug("[TinyERP] History sessions unavailable (%s); returning empty list.", type(exc).__name__)
        return {"sessions": [], "page": page, "limit": limit, "days": days, "degraded": True}


@api_routes.get("/runs/history/sessions/{session_id}")
async def get_session_messages(
    session_id: str,
    user_id: str = Depends(get_current_user),
    claims: dict = Depends(get_current_user_payload),
) -> Dict[str, Any]:
    tenant_id = resolve_tenant_id(claims)
    try:
        msgs = await AgentSessionMessageDocument.find(
            {"tenant_id": tenant_id, "owner_id": str(user_id), "session_id": session_id}
        ).sort("created_at").to_list()
        return {
            "session_id": session_id,
            "messages": [
                {
                    "id": str(getattr(m, "message_id", m.id)),
                    "role": m.role,
                    "content": m.content,
                    "metadata": getattr(m, "metadata", {}) or {},
                    "created_at": m.created_at.isoformat() if getattr(m, "created_at", None) else None,
                }
                for m in msgs
            ],
        }
    except Exception as exc:
        logger.debug("[TinyERP] Session detail unavailable (%s); returning empty list.", type(exc).__name__)
        return {"session_id": session_id, "messages": [], "degraded": True}


@api_routes.patch("/runs/history/sessions/{session_id}")
async def rename_session(
    session_id: str,
    req: RenameSessionRequest,
    user_id: str = Depends(get_current_user),
    claims: dict = Depends(get_current_user_payload),
) -> Dict[str, Any]:
    tenant_id = resolve_tenant_id(claims)
    sess = await AgentSessionDocument.find_one(
        {"tenant_id": tenant_id, "owner_id": str(user_id), "session_id": session_id}
    )
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found.")
    sess.title = req.title.strip()
    await sess.save()
    return {"session_id": session_id, "title": sess.title}


@api_routes.delete("/runs/history/sessions/{session_id}")
async def delete_session(
    session_id: str,
    user_id: str = Depends(get_current_user),
    claims: dict = Depends(get_current_user_payload),
) -> Dict[str, Any]:
    tenant_id = resolve_tenant_id(claims)
    await AgentSessionMessageDocument.find(
        {"tenant_id": tenant_id, "owner_id": str(user_id), "session_id": session_id}
    ).delete()
    await AgentSessionDocument.find(
        {"tenant_id": tenant_id, "owner_id": str(user_id), "session_id": session_id}
    ).delete()
    return {"status": "deleted", "session_id": session_id}


@api_routes.get("/runs/history/files")
async def list_files(
    kind: str = Query("", max_length=32),
    q: str = Query("", max_length=120),
    page: int = Query(1, ge=1),
    limit: int = Query(40, ge=1, le=100),
    user_id: str = Depends(get_current_user),
    claims: dict = Depends(get_current_user_payload),
) -> Dict[str, Any]:
    return {"items": [], "page": page, "limit": limit, "kind": kind, "q": q, "tenant_id": resolve_tenant_id(claims)}
