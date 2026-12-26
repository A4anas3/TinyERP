"""Coordinate the shared chat transcript with the two engines in this worker."""

import asyncio
import logging
from weakref import WeakValueDictionary

from tinyerp.core.context_cache import conversation_context_cache
from tinyerp.memory.security import SecurityContext

logger = logging.getLogger(__name__)
_chat_locks = WeakValueDictionary()


def conversation_lock(tenant_id, user_id, conversation_id):
    # Owners and waiters retain a strong reference. Idle sessions need no lock.
    key = (asyncio.get_running_loop(), tenant_id, user_id, conversation_id)
    return _chat_locks.setdefault(key, asyncio.Lock())


async def recent_history(tenant_id, user_id, conversation_id, *, native=False, cache=None):
    """Read fresh turns before queued Mongo writes land. Strands reduces its own history."""
    cache = cache or conversation_context_cache
    scope = dict(tenant_id=tenant_id, user_id=user_id, conversation_id=conversation_id)
    try:
        window = await cache.get_context_window(
            **scope, keep_last_turns=5, **({"summarize": False} if native else {})
        )
        if window and (window.get("recent_turns") or window.get("formatted_history")):
            return window
    except Exception as exc:
        logger.warning("Conversation cache unavailable (%s)", type(exc).__name__)

    try:
        from tinyerp.memory.manager import memory_manager

        context = SecurityContext(tenant_id=tenant_id, user_id=user_id, roles=["user"])
        session = dict(session_id=conversation_id, tenant_id=tenant_id, owner_id=user_id, context=context)
        if native:
            # Read the scoped persistent transcript without running a second summarizer.
            messages = await memory_manager.session.get_recent_messages(**session, limit=50)
            window = {"recent_messages": messages}
        else:
            window = await memory_manager.get_context_window(**session, keep_last_turns=5)
    except Exception as exc:
        logger.debug("Shared history unavailable (%s)", type(exc).__name__)
        return {}

    # Warm a cold cache before the next write so it won't hide the earlier turns.
    try:
        for message in (window or {}).get("recent_messages", []):
            item = message if isinstance(message, dict) else message.model_dump()
            await cache.append_turn(
                **scope,
                role=item["role"],
                content=item["content"],
                metadata={"run_id": (item.get("metadata") or {}).get("run_id")},
            )
        if (window or {}).get("summary"):
            await cache.set_summary(**scope, summary=window["summary"])
    except Exception as exc:
        logger.warning("Could not refill conversation cache (%s)", type(exc).__name__)
    return window or {}
