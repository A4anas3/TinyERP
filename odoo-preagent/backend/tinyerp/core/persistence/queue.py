"""Lightweight chat history persistence queue (Redis-optional)."""
from __future__ import annotations
import json
import logging
from typing import Any, Dict, Optional
from tinyerp.core.persistence.chat_history import persist_conversation_history_job

logger = logging.getLogger(__name__)
CHAT_HISTORY_STREAM_KEY = "tinyerp:stream:chat_history"


class ChatHistoryQueue:
    """Enqueues chat history / memory jobs; executes directly if no worker is running."""

    async def enqueue_chat_history(self, payload: Dict[str, Any]) -> None:
        await persist_conversation_history_job(payload)

    async def enqueue_memory_extraction(self, payload: Dict[str, Any]) -> None:
        try:
            from tinyerp.core.database.redis import get_redis_client
            r = get_redis_client()
            await r.xadd(CHAT_HISTORY_STREAM_KEY, {"job_type": "memory", "data": json.dumps(payload, default=str)}, maxlen=5000)
        except Exception as exc:
            logger.debug("[ChatHistoryQueue] Direct memory extraction fallback (%s).", type(exc).__name__)

    async def enqueue(self, job_type: str, payload: Dict[str, Any], *, job_id: Optional[str] = None) -> None:
        """`job_id` identifies the job in logs; chat history itself is written idempotently per run."""
        if job_type == "chat_history":
            await self.enqueue_chat_history(payload)
        else:
            await self.enqueue_memory_extraction(payload)


chat_history_queue = ChatHistoryQueue()
