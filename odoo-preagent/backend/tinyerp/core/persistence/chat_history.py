"""Idempotent MongoDB writer for completed conversation history jobs."""

from __future__ import annotations

import hashlib
from typing import Any, Dict, Optional


async def persist_conversation_history_job(payload: Dict[str, Any]) -> None:
    """Persist one queued chat-history job; failures propagate so Redis can retry it."""
    from tinyerp.core.database.mongodb import init_mongodb as init_mongo
    from tinyerp.memory.security import SecurityContext
    from tinyerp.memory.session import session_manager

    await init_mongo()

    tenant_id = str(payload["tenant_id"])
    user_id = str(payload["user_id"])
    conversation_id = str(payload["conversation_id"])
    run_id = str(payload["run_id"])
    prompt = str(payload.get("prompt") or "")
    final_text = str(payload.get("final_text") or "")
    display_text = str(payload.get("display_text") or final_text)
    synth_tool_calls = payload.get("synth_tool_calls") or []
    follow_up_suggestions = payload.get("follow_up_suggestions") or []
    saved_input_images = payload.get("saved_input_images") or []
    pdf_ready = bool(payload.get("pdf_ready"))
    pdf_builder_used = str(payload.get("pdf_builder_used") or "")
    pdf_mode_used = str(payload.get("pdf_mode_used") or "")
    pdf_meta = payload.get("pdf_meta") or {}
    pdf_args = payload.get("pdf_args") or {}
    run_url_prefix = str(payload.get("run_url_prefix") or "/runs")
    extra_metadata = payload.get("extra_metadata") or {}

    sec_ctx = SecurityContext(tenant_id=tenant_id, user_id=user_id, roles=["user"])
    sess = await session_manager.get_or_create_session(
        session_id=conversation_id,
        tenant_id=tenant_id,
        owner_id=user_id,
        context=sec_ctx,
    )
    user_msg_metadata: Optional[Dict[str, Any]] = (
        {"run_id": run_id, "input_images": saved_input_images} if saved_input_images else None
    )
    await session_manager.append_message(
        session_id=sess.session_id,
        tenant_id=tenant_id,
        owner_id=user_id,
        role="user",
        content=prompt,
        metadata=user_msg_metadata,
        context=sec_ctx,
        message_id=stable_chat_message_id(run_id, "user"),
    )

    msg_metadata: Dict[str, Any] = {"run_id": run_id}
    if isinstance(extra_metadata, dict):
        msg_metadata.update({key: value for key, value in extra_metadata.items() if value is not None})
    if follow_up_suggestions:
        msg_metadata["suggestions"] = follow_up_suggestions
    if pdf_ready:
        msg_metadata["pdf_markdown"] = final_text
        msg_metadata["pdf_builder"] = pdf_builder_used
        if pdf_builder_used == "weasyprint":
            msg_metadata["pdf_mode"] = pdf_mode_used

    await session_manager.append_message(
        session_id=sess.session_id,
        tenant_id=tenant_id,
        owner_id=user_id,
        role="assistant",
        content=display_text,
        tool_calls=synth_tool_calls or None,
        metadata=msg_metadata,
        context=sec_ctx,
        message_id=stable_chat_message_id(run_id, "assistant"),
    )

    if not hasattr(session_manager, "record_user_artifact"):
        return

    for img_meta in saved_input_images:
        await session_manager.record_user_artifact(
            artifact_id=img_meta["image_id"],
            owner_id=user_id,
            tenant_id=tenant_id,
            session_id=sess.session_id,
            run_id=run_id,
            kind="image",
            name=img_meta.get("filename") or "Uploaded image",
            url=img_meta["url"],
            mime_type=img_meta.get("mime_type") or "image/webp",
            size_bytes=int(img_meta.get("size_bytes") or 0),
            width=img_meta.get("width"),
            height=img_meta.get("height"),
            provider=img_meta.get("provider"),
            bucket=img_meta.get("bucket"),
            object_key=img_meta.get("object_key"),
            context=sec_ctx,
        )

    if pdf_ready and isinstance(pdf_meta, dict) and pdf_meta:
        clean_prefix = run_url_prefix.rstrip("/")
        await session_manager.record_user_artifact(
            artifact_id=f"pdf_{run_id}",
            owner_id=user_id,
            tenant_id=tenant_id,
            session_id=sess.session_id,
            run_id=run_id,
            kind="pdf",
            name=str(pdf_meta.get("title") or pdf_meta.get("filename") or "Document.pdf"),
            url=f"{clean_prefix}/{run_id}/pdf",
            mime_type="application/pdf",
            size_bytes=int(float(pdf_meta.get("size_kb") or 0) * 1024),
            pages=pdf_meta.get("page_count"),
            provider=pdf_args.get("storageProvider") or ("gcp" if pdf_args.get("gcsObject") else None),
            bucket=pdf_args.get("storageBucket") or pdf_args.get("gcsBucket"),
            object_key=pdf_args.get("storageObject") or pdf_args.get("gcsObject"),
            context=sec_ctx,
        )


def stable_chat_message_id(run_id: str, role: str) -> str:
    digest = hashlib.sha256(f"{run_id}:{role}".encode("utf-8")).hexdigest()[:32]
    return f"msg_{digest}"
