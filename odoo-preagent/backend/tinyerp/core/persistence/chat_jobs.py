"""Serialize destructive chat cleanup with the existing Redis history worker."""

import asyncio
from hashlib import sha256
from weakref import WeakValueDictionary

from tinyerp.core.persistence.queue import CHAT_HISTORY_STREAM_KEY
from tinyerp.memory.keys import session_scope_key

_locks = WeakValueDictionary()


def persistence_lock(tenant_id, user_id, conversation_id):
    # Unlike a live turn, extraction only needs to exclude deletion.
    key = (asyncio.get_running_loop(), tenant_id, user_id, conversation_id)
    return _locks.setdefault(key, asyncio.Lock())


def _cutoff_key(*scope):
    digest = sha256(session_scope_key(*scope).encode()).hexdigest()
    return f"chat:history:deleted:{digest}"


async def fence_pending_jobs(redis, *scope):
    """Reject pre-delete jobs even if reclaimed after a restart or a chat ID is reused."""
    latest = await redis.xrevrange(CHAT_HISTORY_STREAM_KEY, count=1)
    if latest:
        # Pending stream entries have no TTL. A timer must never revive a deleted chat.
        await redis.set(_cutoff_key(*scope), latest[0][0])


def _stream_id(value):
    if isinstance(value, bytes):
        value = value.decode("ascii")
    return tuple(map(int, value.split("-")))


async def process_chat_job(redis, msg_id, job_type, data):
    from tinyerp.core.persistence.chat_history import persist_conversation_history_job

    scope = data["tenant_id"], data["user_id"], data["conversation_id"]
    async with persistence_lock(*scope):
        key = _cutoff_key(*scope)
        cutoff = await redis.get(key)
        if cutoff:
            if _stream_id(msg_id) <= _stream_id(cutoff):
                return
            if not await redis.xrange(CHAT_HISTORY_STREAM_KEY, max=cutoff, count=1):
                await redis.delete(key)

        if job_type == "chat_history":
            await persist_conversation_history_job(data)
        elif job_type == "core_memory":
            from tinyerp.core.persistence.service import extract_post_run_memories

            await extract_post_run_memories(
                tenant_id=scope[0], user_id=scope[1], candidate_facts=data["candidate_facts"]
            )
        else:
            from tinyerp.strands.memory.long_term_memory import persist_memory_candidates

            await persist_memory_candidates(scope[0], scope[1], data["candidate_facts"])
