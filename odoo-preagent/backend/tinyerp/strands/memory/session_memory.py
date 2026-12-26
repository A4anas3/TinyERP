"""
Strands Short-Term Session & Context Reduction Builders (`tinyerp_Strands`).
Wires Strands' built-in `FileSessionManager`, `SummarizingConversationManager`,
and `SlidingWindowConversationManager` with strict tenant + user session isolation.
"""

from __future__ import annotations

import asyncio
import hashlib
import re
import os
import tempfile
from pathlib import Path
from typing import Any, Optional

from strands import Agent
from strands.agent.conversation_manager import (
    SlidingWindowConversationManager,
    SummarizingConversationManager,
)
from strands.session import FileSessionManager, SnapshotSessionManager

from tinyerp.strands.config.settings import StrandsEngineSettings, get_strands_settings
from tinyerp.strands.memory.mongo_session_storage import MongoRedisSessionStorage
from tinyerp.strands.models.factory import build_strands_litellm_model


def _safe_slug(raw: str, max_len: int = 24) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", (raw or "").strip()).strip("_")
    return (cleaned or "default")[:max_len]


def build_scoped_session_id(
    *,
    tenant_id: str,
    user_id: str,
    conversation_id: str,
) -> str:
    """
    Returns a deterministic, path-safe, cross-user isolated Strands session ID.
    Two different tenants or users sharing `conversation_id="default"` never collide.
    """
    t = (tenant_id or "default").strip() or "default"
    u = user_id or "default"
    c = conversation_id or "default"
    t_hash = hashlib.sha256(t.encode("utf-8")).hexdigest()[:8]
    u_hash = hashlib.sha256(u.encode("utf-8")).hexdigest()[:12]
    c_hash = hashlib.sha256(c.encode("utf-8")).hexdigest()[:12]
    return f"t{t_hash}_u{u_hash}_c{_safe_slug(c, 16)}_{c_hash}"


def resolve_session_storage_dir(settings: Optional[StrandsEngineSettings] = None) -> Path:
    """Resolves and ensures the directory where Strands FileSessionManager stores sessions."""
    cfg = settings or get_strands_settings()
    raw_dir = (os.getenv("TINYAI_SESSION_DIR") or cfg.memory.session_storage_dir or "").strip()
    if raw_dir:
        target = Path(raw_dir).expanduser().resolve()
    else:
        target = Path(tempfile.gettempdir()) / "tinyerp_strands_sessions"
    target.mkdir(parents=True, exist_ok=True)
    return target


def build_strands_session_manager(
    *,
    tenant_id: str,
    user_id: str,
    conversation_id: str,
    settings: Optional[StrandsEngineSettings] = None,
) -> Optional[Any]:
    """
    Builds a tenant+user-scoped Strands session manager:
    - `mongo` (default): `SnapshotSessionManager` + `MongoRedisSessionStorage` (async Motor + Redis)
    - `file`: local `FileSessionManager`
    """
    cfg = settings or get_strands_settings()
    if not cfg.memory.enable_session_memory:
        return None
    session_id = build_scoped_session_id(
        tenant_id=tenant_id,
        user_id=user_id,
        conversation_id=conversation_id,
    )
    backend = (cfg.memory.session_backend or "mongo").strip().lower()
    if backend == "file":
        storage_dir = str(resolve_session_storage_dir(cfg))
        return FileSessionManager(session_id=session_id, storage_dir=storage_dir)

    storage = MongoRedisSessionStorage(
        collection_name=cfg.memory.session_collection,
        cache_ttl_seconds=cfg.memory.session_cache_ttl_seconds,
    )
    manager = SnapshotSessionManager(session_id=session_id, storage=storage)
    manager.snapshot_store = storage
    return manager


async def delete_strands_session(tenant_id: str, user_id: str, conversation_id: str) -> None:
    """Remove only this chat. Preserve the user's long-term profile and library."""
    cfg = get_strands_settings()
    scope = dict(tenant_id=tenant_id, user_id=user_id, conversation_id=conversation_id)
    session_id = build_scoped_session_id(**scope)
    if (cfg.memory.session_backend or "mongo").strip().lower() == "file":
        def remove_files():
            directory = resolve_session_storage_dir(cfg)
            manager = FileSessionManager(session_id=session_id, storage_dir=str(directory))
            manager.delete_session(session_id)

        await asyncio.to_thread(remove_files)
    else:
        storage = MongoRedisSessionStorage(
            collection_name=cfg.memory.session_collection,
            cache_ttl_seconds=cfg.memory.session_cache_ttl_seconds,
        )
        await storage.purge_session(session_id)


def build_strands_conversation_manager(
    *,
    settings: Optional[StrandsEngineSettings] = None,
    model_override: Any = None,
    allow_summarizing: bool = True,
):
    """
    Builds Strands' built-in context reducer (`SummarizingConversationManager` by default,
    backed by LiteLLM Proxy, or `SlidingWindowConversationManager`).
    """
    cfg = settings or get_strands_settings()
    conv_type = (cfg.memory.conversation_manager_type or "summarizing").strip().lower()
    if allow_summarizing and conv_type == "summarizing":
        summary_model = model_override or build_strands_litellm_model(
            model_id=cfg.model.fallback_model_id or cfg.model.model_id,
            max_tokens=min(4096, int(cfg.model.max_tokens or 150000)),
            stream=False,
            settings=cfg,
        )
        summarization_agent = Agent(
            name="strands_context_summarizer",
            model=summary_model,
            callback_handler=None,
        )
        return SummarizingConversationManager(
            summary_ratio=float(cfg.memory.summary_ratio or 0.35),
            preserve_recent_messages=int(cfg.memory.preserve_recent_messages or 10),
            summarization_agent=summarization_agent,
        )

    return SlidingWindowConversationManager(
        window_size=int(cfg.runtime.conversation_window_size or 40),
        should_truncate_results=bool(cfg.runtime.truncate_tool_results),
    )
