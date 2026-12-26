"""
Post-run persistence helpers for MainAgentOrchestrator:
- Compress and persist uploaded input photos privately
- Update hot Redis context and enqueue durable session history and artifact indexing
- Index generated images/PDF artifacts per owner
- Record daily PostgreSQL token usage and extract durable candidate facts
"""

import asyncio
import logging
import re
from typing import Any, Dict, List, Optional

from gateway.token_budget import current_budget
from tinyerp.core.config.settings import settings

logger = logging.getLogger(__name__)


async def save_uploaded_images(
    *,
    object_store_ref: Any,
    validated_images: List[str],
    user_id: str,
    conversation_id: str,
    run_id: str,
) -> List[Dict[str, Any]]:
    """Compresses and stores validated candidate upload photos privately."""
    saved_input_images: List[Dict[str, Any]] = []
    if not (validated_images and conversation_id):
        return saved_input_images

    for img_idx, raw_img in enumerate(validated_images):
        try:
            img_meta = await asyncio.to_thread(
                object_store_ref.save_compressed_chat_image,
                raw_img,
                owner_id=user_id,
                session_id=conversation_id,
                image_id=f"img_{run_id}_{img_idx}",
                filename=f"upload_{img_idx + 1}.webp",
            )
            if img_meta:
                saved_input_images.append(img_meta)
        except Exception as img_save_err:
            logger.warning("[OrchestratorPersistence] Input image persistence skipped: %s", img_save_err)
    return saved_input_images


async def persist_conversation_and_artifacts(
    *,
    context_cache_ref: Any,
    streaming_gateway_ref: Any,
    tenant_id: str,
    user_id: str,
    conversation_id: str,
    run_id: str,
    prompt: str,
    final_text: str,
    display_text: str,
    synth_tool_calls: List[Dict[str, Any]],
    follow_up_suggestions: List[str],
    saved_input_images: List[Dict[str, Any]],
    pdf_ready: bool,
    pdf_builder_used: str,
    pdf_mode_used: str,
    workspace: Any,
    run_url_prefix: str = "/runs",
    extra_metadata: Optional[Dict[str, Any]] = None,
) -> bool:
    """Update hot Redis context and enqueue durable chat-history persistence."""
    await context_cache_ref.append_turn(
        tenant_id=tenant_id,
        user_id=user_id,
        conversation_id=conversation_id,
        role="user",
        content=prompt,
        metadata={"run_id": run_id},
    )
    await context_cache_ref.append_turn(
        tenant_id=tenant_id,
        user_id=user_id,
        conversation_id=conversation_id,
        role="assistant",
        content=display_text or final_text,
        metadata={"run_id": run_id},
    )

    if not settings.mongo_uri:
        return True  # History storage is optional; the live conversation is kept by the session backend.

    metadata = dict(extra_metadata or {})
    if hasattr(streaming_gateway_ref, "get_run_step_tool_calls"):
        try:
            persisted_steps = streaming_gateway_ref.get_run_step_tool_calls(run_id)
            if isinstance(persisted_steps, list) and persisted_steps:
                metadata.setdefault("agent_steps", persisted_steps)
        except Exception:
            pass

    pdf_meta = getattr(workspace, "pdf_meta", None) if workspace is not None else None
    pdf_args = getattr(workspace, "pdf_args", None) if workspace is not None else None
    payload = {
        "tenant_id": tenant_id,
        "user_id": user_id,
        "conversation_id": conversation_id,
        "run_id": run_id,
        "prompt": prompt,
        "final_text": final_text,
        "display_text": display_text,
        "synth_tool_calls": synth_tool_calls or [],
        "follow_up_suggestions": follow_up_suggestions or [],
        "saved_input_images": saved_input_images or [],
        "pdf_ready": bool(pdf_ready),
        "pdf_builder_used": pdf_builder_used,
        "pdf_mode_used": pdf_mode_used,
        "pdf_meta": dict(pdf_meta) if isinstance(pdf_meta, dict) else {},
        "pdf_args": dict(pdf_args) if isinstance(pdf_args, dict) else {},
        "run_url_prefix": run_url_prefix,
        "extra_metadata": metadata,
    }

    try:
        from tinyerp.core.persistence.queue import chat_history_queue

        await chat_history_queue.enqueue("chat_history", payload, job_id=run_id)
    except Exception as queue_err:
        logger.error(
            "[OrchestratorPersistence] Redis queue unavailable for run %s; trying direct history save: %s",
            run_id,
            type(queue_err).__name__,
        )
        try:
            from tinyerp.core.persistence.chat_history import persist_conversation_history_job

            from tinyerp.core.persistence.chat_jobs import persistence_lock

            async with persistence_lock(tenant_id, user_id, conversation_id):
                await persist_conversation_history_job(payload)
        except Exception as exc:
            logger.error(
                "[OrchestratorPersistence] Failed to save chat history for run %s (%s)",
                run_id, type(exc).__name__,
            )
            return False
    return True


async def record_daily_token_usage(
    *,
    usage_db_ref: Any,
    usage_crud_ref: Any,
    user_id: str,
    aggregated: Dict[str, Any],
    synth_input_tokens: int,
    synth_output_tokens: int,
) -> None:
    """Records total run tokens into PostgreSQL usage_management."""
    run_total_tokens = (
        int(aggregated.get("total_input_tokens") or 0)
        + int(aggregated.get("total_output_tokens") or 0)
        + synth_input_tokens
        + synth_output_tokens
    )
    budget = current_budget.get()
    if budget and budget.reported:
        # Includes planner, specialist and fallback attempts. Never bill estimates.
        run_total_tokens = budget.reported
    if run_total_tokens > 0 and getattr(usage_db_ref, "AsyncSessionLocal", None) is not None:
        try:
            async with usage_db_ref.AsyncSessionLocal() as db:
                await usage_crud_ref.add_token_usage(db, user_id, run_total_tokens)
        except Exception as usage_err:
            logger.warning("[OrchestratorPersistence] Daily token usage recording skipped: %s", usage_err)


def _memory_candidates(prompt: str) -> List[str]:
    facts = []
    seen = set()
    for sentence in re.split(r"[\r\n]+|(?<=[.!?])\s+", prompt or ""):
        fact = sentence.strip()[:500]
        if fact and fact not in seen:
            seen.add(fact)
            facts.append(fact)
        if len(facts) == 10:
            break
    return facts


async def enqueue_post_run_memories(*, tenant_id, user_id, conversation_id, run_id, prompt) -> bool:
    """Queue only bounded candidate text. Never block the next turn on extraction."""
    from tinyerp.core.persistence.queue import chat_history_queue

    facts = _memory_candidates(prompt)
    if not facts:
        return True
    try:
        await chat_history_queue.enqueue(
            "core_memory",
            {
                "tenant_id": tenant_id, "user_id": user_id, "conversation_id": conversation_id,
                "candidate_facts": facts,
            },
            job_id=f"memory:{run_id}",
        )
        return True
    except Exception as exc:
        logger.warning("Low memory queue unavailable for run %s (%s)", run_id, type(exc).__name__)
        return False


async def extract_post_run_memories(
    *, tenant_id: str, user_id: str, prompt: str = "", candidate_facts: Optional[List[str]] = None,
) -> None:
    """Persist from the background worker. Exceptions leave the Redis job pending for retry."""
    from tinyerp.memory.manager import memory_manager
    from tinyerp.memory.security import SecurityContext

    facts = candidate_facts if candidate_facts is not None else _memory_candidates(prompt)
    if facts:
        await memory_manager.extract_and_update_memories(
            tenant_id=tenant_id,
            owner_id=user_id,
            candidate_facts=facts,
            context=SecurityContext(tenant_id=tenant_id, user_id=user_id, roles=["user"]),
        )
