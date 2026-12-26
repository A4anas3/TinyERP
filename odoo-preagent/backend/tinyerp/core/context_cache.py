"""
Recent Conversation Context Cache for Multiple Users.
Provides isolated, bounded, sliding-window conversation turns caching:
Shares the tenant, owner and conversation namespace with session history.
Features:
- Completely isolated per tenant and user (zero leakage)
- Sequence numbers to guarantee turn ordering
- Bounded token / message limit
- Scoped loading for child agents (never dumps entire main conversation)
"""

import json
import logging
from datetime import datetime
from typing import Any, Dict, List, Optional
from tinyerp.core.runtime_settings import agent_settings
from tinyerp.core.database.redis import get_redis_client
from tinyerp.memory.keys import session_scope_key

logger = logging.getLogger(__name__)


class RecentConversationContextCache:
    """
    Multi-tenant, user-isolated sliding-window cache for recent conversation turns.
    """

    def __init__(self):
        # Fallback in-memory map: key -> list of turns
        self._mem_cache: Dict[str, List[Dict[str, Any]]] = {}
        # key -> latest sequence number
        self._sequence_numbers: Dict[str, int] = {}
        # key -> rolling summary string
        self._mem_summary: Dict[str, str] = {}
        self.max_turns = max(agent_settings.runtime.recent_conversation_max_turns, 30)
        self.ttl_seconds = agent_settings.runtime.recent_conversation_ttl_seconds

    def _build_key(self, tenant_id: str, user_id: str, conversation_id: str) -> str:
        return session_scope_key(tenant_id, user_id, conversation_id) + ":context:recent"

    def _build_summary_key(self, tenant_id: str, user_id: str, conversation_id: str) -> str:
        return session_scope_key(tenant_id, user_id, conversation_id) + ":context:summary"

    def _get_redis(self):
        try:
            return get_redis_client()
        except Exception:
            return None

    async def append_turn(
        self,
        tenant_id: str,
        user_id: str,
        conversation_id: str,
        role: str,
        content: str,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> int:
        """
        Appends a conversation turn with an atomic incremented sequence number.
        Maintains sliding window of max_turns.
        """
        key = self._build_key(tenant_id, user_id, conversation_id)
        current_seq = self._sequence_numbers.get(key, 0) + 1
        self._sequence_numbers[key] = current_seq

        turn_data = {
            "seq": current_seq,
            "role": role,
            "content": content,
            "metadata": metadata or {},
            "timestamp": datetime.utcnow().isoformat(),
        }

        # Memory store
        if key not in self._mem_cache:
            self._mem_cache[key] = []
        self._mem_cache[key].append(turn_data)
        if len(self._mem_cache[key]) > self.max_turns:
            self._mem_cache[key].pop(0)

        # Redis store
        r = self._get_redis()
        if r is not None:
            try:
                pipe = r.pipeline()
                pipe.rpush(key, json.dumps(turn_data))
                pipe.ltrim(key, -self.max_turns, -1)
                pipe.expire(key, self.ttl_seconds)
                await pipe.execute()
            except Exception as e:
                logger.warning(f"[ContextCache] Redis append_turn error ({e}), kept in-memory.")

        return current_seq

    async def get_recent_turns(
        self,
        tenant_id: str,
        user_id: str,
        conversation_id: str,
        limit: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        """
        Returns recent conversation turns strictly isolated to the calling tenant and user.
        """
        key = self._build_key(tenant_id, user_id, conversation_id)
        max_items = limit or self.max_turns

        r = self._get_redis()
        if r is not None:
            try:
                items = await r.lrange(key, -max_items, -1)
                if items:
                    return [json.loads(i) for i in items]
            except Exception:
                pass

        turns = self._mem_cache.get(key, [])
        return turns[-max_items:]

    async def get_scoped_context_for_child(
        self,
        tenant_id: str,
        user_id: str,
        conversation_id: str,
        context_refs: Dict[str, Any],
        max_turns: int = 3,
    ) -> Dict[str, Any]:
        """
        Extracts only task-relevant context references for a child agent.
        Never blindly passes full conversation history.
        """
        recent = await self.get_recent_turns(tenant_id, user_id, conversation_id, limit=max_turns)
        compact_turns = [
            f"[{t['role'].upper()}]: {t['content'][:250]}" for t in recent
        ]

        return {
            "tenant_id": tenant_id,
            "user_id": user_id,
            "conversation_id": conversation_id,
            "recent_summary": "\n".join(compact_turns),
            "context_refs": context_refs,
        }

    async def get_summary(self, tenant_id: str, user_id: str, conversation_id: str) -> str:
        key = self._build_summary_key(tenant_id, user_id, conversation_id)
        r = self._get_redis()
        if r is not None:
            try:
                s = await r.get(key)
                if s:
                    return s
            except Exception:
                pass
        return self._mem_summary.get(key, "")

    async def set_summary(self, tenant_id: str, user_id: str, conversation_id: str, summary: str) -> None:
        key = self._build_summary_key(tenant_id, user_id, conversation_id)
        self._mem_summary[key] = summary
        r = self._get_redis()
        if r is not None:
            try:
                await r.set(key, summary, ex=self.ttl_seconds)
            except Exception:
                pass

    async def get_context_window(
        self,
        tenant_id: str,
        user_id: str,
        conversation_id: str,
        keep_last_turns: int = 5,
        summarize: bool = True,
    ) -> Dict[str, Any]:
        """
        Retrieves:
        1. The last `keep_last_turns` (default 5, i.e., 10 messages) conversation turns verbatim (as-is).
        2. A rolling summary of all turns prior to those last 5 turns.
        3. A compiled Markdown text ready to inject into the LLM synthesis context.
        """
        # 1 turn = 1 user message + 1 assistant message. 5 turns = 10 messages.
        max_messages_to_keep = keep_last_turns * 2
        all_turns = await self.get_recent_turns(tenant_id, user_id, conversation_id, limit=60)
        summary = await self.get_summary(tenant_id, user_id, conversation_id)

        if summarize and len(all_turns) > max_messages_to_keep:
            older_turns = all_turns[:-max_messages_to_keep]
            recent_turns = all_turns[-max_messages_to_keep:]

            # Summarize older turns into the rolling summary
            try:
                from tinyerp.memory.summarizer import distill_conversation
                summary_input = [
                    {
                        "role": "human" if t.get("role") in ["user", "human", "candidate"] else "ai",
                        "content": t.get("content", ""),
                    }
                    for t in older_turns
                ]
                new_summary = await distill_conversation(summary, summary_input)
                if new_summary:
                    summary = new_summary
                    await self.set_summary(tenant_id, user_id, conversation_id, summary)

                    # Trim older messages from Redis & in-memory cache now that they are summarized
                    key = self._build_key(tenant_id, user_id, conversation_id)
                    self._mem_cache[key] = recent_turns
                    r = self._get_redis()
                    if r is not None:
                        try:
                            pipe = r.pipeline()
                            pipe.delete(key)
                            for t in recent_turns:
                                pipe.rpush(key, json.dumps(t))
                            pipe.expire(key, self.ttl_seconds)
                            await pipe.execute()
                        except Exception:
                            pass
            except Exception as e:
                logger.warning(f"[ContextCache] Summarization fallback for {conversation_id}: {e}")
        else:
            recent_turns = all_turns

        # Compile formatted context
        formatted_parts = []
        if summary.strip():
            formatted_parts.append(
                f"### [Prior Conversation Summary (Before last {keep_last_turns} turns)]:\n{summary.strip()}"
            )

        if recent_turns:
            turns_lines = []
            for t in recent_turns:
                role_label = "Candidate" if t.get("role") in ["user", "human", "candidate"] else "TinyERP Copilot Assessor"
                turns_lines.append(f"**{role_label}:** {t.get('content', '').strip()}")
            formatted_parts.append(
                f"### [Recent Conversation History (Last {len(recent_turns) // 2 or 1} Turns - Verbatim)]:\n"
                + "\n\n".join(turns_lines)
            )

        formatted_history = "\n\n".join(formatted_parts) if formatted_parts else ""

        return {
            "summary": summary,
            "recent_turns": recent_turns,
            "formatted_history": formatted_history,
        }

    async def has_pending_turns(self, tenant_id, user_id, conversation_id, *, client):
        """The first chat turn can be visible before the worker inserts its Mongo session."""
        key = self._build_key(tenant_id, user_id, conversation_id)
        return bool(self._mem_cache.get(key)) or bool(await client.exists(key))

    async def clear_cache(self, tenant_id: str, user_id: str, conversation_id: str, *, client=None) -> None:
        key = self._build_key(tenant_id, user_id, conversation_id)
        summary_key = self._build_summary_key(tenant_id, user_id, conversation_id)
        self._mem_cache.pop(key, None)
        self._mem_summary.pop(summary_key, None)
        self._sequence_numbers.pop(key, None)

        r = client if client is not None else get_redis_client()
        await r.delete(key)
        await r.delete(summary_key)


conversation_context_cache = RecentConversationContextCache()
