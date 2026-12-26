"""
Session History Manager for tinyerp Multi-User Memory System.
Provides:
- MongoDB storage for sessions and turn-by-turn messages.
- Separation of ephemeral session history from durable long-term memory.
- Multi-tenant and owner isolation.
- Pagination and bounded recent-message retrieval.
- Streaming chunk buffer with periodic batch flushes (updating 1 assistant message instead of 1 doc per token).
"""

import asyncio
import json
import logging
import re
import uuid
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from typing import Any, Dict, List, Optional
import redis.asyncio as aioredis
from pymongo.errors import DuplicateKeyError
from tinyerp.core.database.redis import get_redis_client
from tinyerp.memory.config import memory_settings
from tinyerp.memory.keys import (
    session_messages_key, session_meta_key, session_summary_key, session_transcript_key,
)
from tinyerp.memory.models import (
    AgentSessionDocument,
    AgentSessionMessageDocument,
    AgentUserArtifactDocument,
)
from tinyerp.memory.schemas import SessionDTO, SessionMessageDTO
from tinyerp.memory.security import MemoryAuthorizationError, SecurityContext, validate_owner_access, validate_tenant_access

logger = logging.getLogger(__name__)

KOLKATA_TZ = ZoneInfo("Asia/Kolkata")
PLACEHOLDER_SESSION_TITLES = {"", "hi", "hello", "hey", "hii", "new session", "new chat", "tinyerp session"}


class MessageContentConflict(ValueError):
    """A stable message ID is already associated with another role or reply."""


def now_kolkata() -> datetime:
    """Current timestamp in Asia/Kolkata (IST, UTC+05:30) timezone."""
    return datetime.now(KOLKATA_TZ)


def display_session_title(title: Optional[str], manually_set: bool = False) -> str:
    title = (title or "").strip()
    if not manually_set and title.lower() in PLACEHOLDER_SESSION_TITLES:
        return "Candidate Introduction & Guidance"
    return title


def generate_smart_session_title(text: str) -> str:
    """
    ChatGPT-style smart session title generator.
    Converts greetings and user queries into concise, descriptive summary headings.
    """
    if not text:
        return "New ERP Session"

    trimmed = text.strip()
    lower = trimmed.lower()

    # 1. Greetings & brief casual openers (do not name chat 'hi' or 'hello')
    greetings = {
        "hi", "hello", "hey", "hii", "heya", "greetings", "namaste", "good morning",
        "good evening", "good afternoon", "erp", "test", "start", "help", "howdy", "hola",
        "ready", "hi copilot", "hello copilot",
    }
    if lower in greetings or len(lower) <= 3:
        return "New ERP Session"

    # 2. Key ERP modules & workflows
    if re.search(r"\b(purchase order|po-\d+|\bpo\b|procurement|vendor approval)\b", lower):
        return "Purchase Order Review"
    if re.search(r"\b(invoice|ap/ar|aging|reconcil|gst|payable|receivable)\b", lower):
        return "Invoice & Aging Review"
    if re.search(r"\b(inventory|stock|sku|warehouse|reorder)\b", lower):
        return "Inventory & Stock Alerts"
    if re.search(r"\b(order|shipment|tracking|delivery|so-\d+)\b", lower):
        return "Order Status & Tracking"
    if re.search(r"\b(kpi|dashboard|revenue|margin|executive|summary)\b", lower):
        return "Executive KPI Snapshot"
    if re.search(r"\b(pdf|report|dossier|export)\b", lower):
        return "ERP PDF Report"
    if re.search(r"\b(payroll|hr|attendance|onboarding)\b", lower):
        return "HR & Payroll Inquiry"
    if re.search(r"\b(a2a|agent card|delegat)\b", lower):
        return "A2A Agent Delegation"

    # 3. Clean conversational filler & questions
    clean = re.sub(
        r"^(can you (please )?|please |could you (please )?|i want to |i need to |help me (with )?|tell me (about )?|explain (to me )?|what is |what are |how (do|can) i |how to |suggest (some )?|guide me (on )?)",
        "",
        trimmed,
        flags=re.IGNORECASE,
    ).strip(" ?!.,;")

    if not clean or len(clean) < 3:
        clean = trimmed.strip(" ?!.,;")

    words = clean.split()[:5]
    title_words = []
    lower_preps = {"in", "on", "at", "for", "to", "and", "or", "of", "with", "a", "an", "the", "by"}
    for idx, w in enumerate(words):
        if idx > 0 and w.lower() in lower_preps:
            title_words.append(w.lower())
        else:
            title_words.append(w.capitalize())

    title = " ".join(title_words)
    return title[:38] + ("..." if len(title) > 38 else "")


class SessionHistoryManager:
    """Manages conversational session lifecycle, message logs, and streaming buffers."""

    def __init__(self, client: Optional[aioredis.Redis] = None) -> None:
        self._client = client
        self._stream_buffers: Dict[tuple[str, str, str, str], Dict[str, Any]] = {}

    def _get_client(self) -> aioredis.Redis:
        if self._client is not None:
            return self._client
        return get_redis_client()

    async def create_session(
        self,
        tenant_id: str,
        owner_id: str,
        title: str = "New Session",
        agent_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
        context: Optional[SecurityContext] = None,
    ) -> SessionDTO:
        """Create a new conversational session."""
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        session_id = f"sess_{uuid.uuid4().hex[:16]}"
        now = now_kolkata()
        doc = AgentSessionDocument(
            session_id=session_id,
            tenant_id=tenant_id,
            owner_id=owner_id,
            agent_id=agent_id,
            title=title,
            metadata=metadata or {},
            created_at=now,
            updated_at=now,
        )
        await doc.insert()

        return SessionDTO(
            session_id=session_id,
            tenant_id=tenant_id,
            owner_id=owner_id,
            agent_id=agent_id,
            title=title,
            created_at=now,
            updated_at=now,
            metadata=doc.metadata,
        )

    async def get_session(
        self,
        session_id: str,
        tenant_id: str,
        owner_id: str,
        context: Optional[SecurityContext] = None,
    ) -> Optional[SessionDTO]:
        """Fetch session metadata and verify ownership."""
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        doc = await AgentSessionDocument.find_one({
            "session_id": session_id,
            "tenant_id": tenant_id,
            "owner_id": owner_id,
        })
        if not doc:
            return None

        # Count total messages
        msg_count = await AgentSessionMessageDocument.find({
            "session_id": session_id,
            "tenant_id": tenant_id,
            "owner_id": owner_id,
        }).count()

        clean_title = display_session_title(doc.title, bool(doc.metadata.get("title_manually_set")))

        return SessionDTO(
            session_id=doc.session_id,
            tenant_id=doc.tenant_id,
            owner_id=doc.owner_id,
            agent_id=doc.agent_id,
            title=clean_title,
            summary=doc.summary,
            message_count=msg_count,
            created_at=doc.created_at,
            updated_at=doc.updated_at,
            metadata=doc.metadata,
        )

    async def get_or_create_session(
        self,
        session_id: str,
        tenant_id: str,
        owner_id: str,
        title: str = "New Session",
        agent_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
        context: Optional[SecurityContext] = None,
    ) -> SessionDTO:
        """Fetch existing session or create a new one atomically."""
        existing = await self.get_session(
            session_id=session_id,
            tenant_id=tenant_id,
            owner_id=owner_id,
            context=context,
        )
        if existing:
            return existing

        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        now = now_kolkata()
        doc = AgentSessionDocument(
            session_id=session_id,
            tenant_id=tenant_id,
            owner_id=owner_id,
            agent_id=agent_id,
            title=title,
            metadata=metadata or {},
            created_at=now,
            updated_at=now,
        )
        try:
            await doc.insert()
        except Exception:
            doc = await AgentSessionDocument.find_one({
                "session_id": session_id,
                "tenant_id": tenant_id,
                "owner_id": owner_id,
            })
            if not doc:
                raise

        return SessionDTO(
            session_id=doc.session_id,
            tenant_id=doc.tenant_id,
            owner_id=doc.owner_id,
            agent_id=doc.agent_id,
            title=doc.title,
            created_at=doc.created_at,
            updated_at=doc.updated_at,
            metadata=doc.metadata,
        )

    async def list_user_sessions(
        self,
        owner_id: str,
        tenant_id: str = "default",
        days: Optional[int] = 7,
        limit: int = 50,
        page: int = 1,
        context: Optional[SecurityContext] = None,
    ) -> List[Dict[str, Any]]:
        """
        List sessions for a specific candidate from the last `days` (default 7 days).
        Returns metadata previews for the chat UI sidebar in Asia/Kolkata timezone.
        """
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        query: Dict[str, Any] = {"owner_id": owner_id, "tenant_id": tenant_id}

        if days and days > 0:
            cutoff = now_kolkata() - timedelta(days=days)
            query["$or"] = [
                {"updated_at": {"$gte": cutoff}},
                {"created_at": {"$gte": cutoff}},
            ]

        skip = max(0, (page - 1) * limit)
        docs = await AgentSessionDocument.find(
            query
        ).sort(
            "-created_at"
        ).skip(
            skip
        ).limit(
            limit
        ).to_list()

        results = []
        for d in docs:
            c_at = d.created_at
            if c_at:
                c_at = c_at.replace(tzinfo=ZoneInfo("UTC")).astimezone(KOLKATA_TZ) if c_at.tzinfo is None else c_at.astimezone(KOLKATA_TZ)
            u_at = d.updated_at
            if u_at:
                u_at = u_at.replace(tzinfo=ZoneInfo("UTC")).astimezone(KOLKATA_TZ) if u_at.tzinfo is None else u_at.astimezone(KOLKATA_TZ)

            manually_set = bool(d.metadata.get("title_manually_set"))

            results.append({
                "session_id": d.session_id,
                "title": display_session_title(d.title, manually_set),
                **({"title_manually_set": True} if manually_set else {}),
                "summary": d.summary or "",
                "created_at": c_at.isoformat() if c_at else now_kolkata().isoformat(),
                "updated_at": u_at.isoformat() if u_at else now_kolkata().isoformat(),
            })
        return results

    async def get_session_transcript(
        self,
        session_id: str,
        owner_id: str,
        tenant_id: str = "default",
        context: Optional[SecurityContext] = None,
    ) -> List[Dict[str, Any]]:
        """
        Fetch all messages in chronological order for a session in Asia/Kolkata timezone.
        Uses fast Redis caching for instant retrieval.
        """
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        from tinyerp.core.persistence.chat_jobs import persistence_lock

        # Prevent a concurrent transcript read from repopulating a just-deleted cache.
        async with persistence_lock(tenant_id, owner_id, session_id):
            return await self._read_transcript(tenant_id, owner_id, session_id)

    async def _read_transcript(self, tenant_id: str, owner_id: str, session_id: str) -> List[Dict[str, Any]]:
        r_key = session_transcript_key(tenant_id, owner_id, session_id)
        try:
            r = self._get_client()
            cached_raw = await r.get(r_key)
            if cached_raw:
                return json.loads(cached_raw)
        except Exception:
            pass

        msgs = await AgentSessionMessageDocument.find({
            "session_id": session_id,
            "tenant_id": tenant_id,
            "owner_id": owner_id,
        }).sort(+AgentSessionMessageDocument.created_at).to_list()

        result_msgs = []
        for m in msgs:
            m_at = m.created_at
            if m_at:
                m_at = m_at.replace(tzinfo=ZoneInfo("UTC")).astimezone(KOLKATA_TZ) if m_at.tzinfo is None else m_at.astimezone(KOLKATA_TZ)

            entry: Dict[str, Any] = {
                "id": m.message_id,
                "role": m.role,
                "content": m.content,
                "timestamp": m_at.isoformat() if m_at else now_kolkata().isoformat(),
            }
            tool_calls = getattr(m, "tool_calls", None)
            if tool_calls:
                entry["tool_calls"] = tool_calls
            meta = getattr(m, "metadata", None)
            if meta:
                entry["metadata"] = meta
            result_msgs.append(entry)

        # Cache in Redis with 10-minute TTL
        try:
            r = self._get_client()
            await r.setex(r_key, 600, json.dumps(result_msgs))
        except Exception:
            pass

        return result_msgs

    async def rename_session(
        self,
        session_id: str,
        new_title: str,
        owner_id: str,
        tenant_id: str = "default",
        context: Optional[SecurityContext] = None,
    ) -> bool:
        """Rename an existing session title, or upsert if session was just initiated."""
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        clean_title = new_title.strip()
        now = now_kolkata()

        scope = {
            "session_id": session_id,
            "tenant_id": tenant_id,
            "owner_id": owner_id,
        }
        collection = AgentSessionDocument.get_motor_collection()
        fields = {"$set": {"title": clean_title, "metadata.title_manually_set": True}, "$max": {"updated_at": now}}
        try:
            await collection.update_one(scope, {**fields, "$setOnInsert": {"created_at": now}}, upsert=True)
        except DuplicateKeyError:
            # A history worker can create the session first. A different owner never matches the retry.
            result = await collection.update_one(scope, fields)
            if not result.matched_count:
                return False

        try:
            r = self._get_client()
            await r.delete(session_meta_key(tenant_id, owner_id, session_id))
            await r.delete(session_transcript_key(tenant_id, owner_id, session_id))
        except Exception:
            pass

        return True

    async def delete_session(
        self,
        session_id: str,
        owner_id: str,
        tenant_id: str = "default",
        context: Optional[SecurityContext] = None,
    ) -> bool:
        """Delete a session and all its messages."""
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        from tinyerp.core.persistence.chat_jobs import fence_pending_jobs, persistence_lock
        from tinyerp.core.history import conversation_lock, conversation_context_cache
        from tinyerp.strands.memory.session_memory import delete_strands_session

        scope = (tenant_id, owner_id, session_id)
        query = {"tenant_id": tenant_id, "owner_id": owner_id, "session_id": session_id}
        async with conversation_lock(*scope), persistence_lock(*scope):
            r = self._get_client()
            if not await AgentSessionDocument.find_one(query):
                if not await conversation_context_cache.has_pending_turns(*scope, client=r):
                    return False

            # Keep ownership until cleanup succeeds, so a failed DELETE can be retried.
            await fence_pending_jobs(r, *scope)
            await delete_strands_session(*scope)
            await conversation_context_cache.clear_cache(*scope, client=r)
            for key in (session_messages_key, session_meta_key, session_summary_key, session_transcript_key):
                await r.delete(key(*scope))
            for key in list(self._stream_buffers):
                if key[:3] == scope:
                    self._stream_buffers.pop(key, None)
            await AgentSessionMessageDocument.find(query).delete()
            await AgentSessionDocument.find(query).delete()
            return True

    async def append_message(
        self,
        session_id: str,
        tenant_id: str,
        owner_id: str,
        role: str,
        content: str,
        tool_calls: Optional[List[Dict[str, Any]]] = None,
        tool_call_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
        context: Optional[SecurityContext] = None,
        message_id: Optional[str] = None,
    ) -> SessionMessageDTO:
        """
        Append a completed message to the persistent session history.
        Also invalidates recent session Redis cache and updates session touch time.
        """
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        stable_message_id = message_id or f"msg_{uuid.uuid4().hex[:16]}"
        now = now_kolkata()
        doc = None
        if message_id:
            doc = await AgentSessionMessageDocument.find_one({
                "message_id": stable_message_id,
                "session_id": session_id,
                "tenant_id": tenant_id,
                "owner_id": owner_id,
            })
            if doc and (doc.role != role or doc.content != content):
                raise MessageContentConflict("The idempotent message ID is already used for different content.")

        if doc is None:
            doc = AgentSessionMessageDocument(
                message_id=stable_message_id,
                session_id=session_id,
                tenant_id=tenant_id,
                owner_id=owner_id,
                role=role,
                content=content,
                tool_calls=tool_calls,
                tool_call_id=tool_call_id,
                status="completed",
                metadata=metadata or {},
                created_at=now,
                updated_at=now,
            )
            try:
                await doc.insert()
            except DuplicateKeyError:
                if not message_id:
                    raise
                doc = await AgentSessionMessageDocument.find_one({
                    "message_id": stable_message_id,
                    "session_id": session_id,
                    "tenant_id": tenant_id,
                    "owner_id": owner_id,
                })
                if doc is None:
                    raise
                if doc.role != role or doc.content != content:
                    raise MessageContentConflict("The idempotent message ID is already used for different content.")

        # Touch the session without writing a stale snapshot over a concurrent rename.
        try:
            scope = {
                "session_id": session_id,
                "tenant_id": tenant_id,
                "owner_id": owner_id,
            }
            collection = AgentSessionDocument.get_motor_collection()
            touch = {"$max": {"updated_at": now}}
            renamed = False
            if role in {"user", "human"}:
                sess_doc = await AgentSessionDocument.find_one(scope)
                if sess_doc and not sess_doc.metadata.get("title_manually_set"):
                    current_title = (sess_doc.title or "").strip().lower()
                    if current_title in PLACEHOLDER_SESSION_TITLES or current_title == "candidate introduction & guidance":
                        result = await collection.update_one(
                            {**scope, "title": sess_doc.title, "metadata.title_manually_set": {"$ne": True}},
                            {**touch, "$set": {"title": generate_smart_session_title(content)}},
                        )
                        renamed = bool(result.matched_count)
            if not renamed:
                await collection.update_one(scope, touch)
        except Exception as e:
            logger.warning(f"[SessionManager] Failed updating session touch: {e}")

        # Invalidate / update bounded Redis cache for recent messages and transcripts
        try:
            r = self._get_client()
            await r.delete(session_messages_key(tenant_id, owner_id, session_id))
            await r.delete(session_transcript_key(tenant_id, owner_id, session_id))
        except Exception:
            pass

        return SessionMessageDTO(
            message_id=doc.message_id,
            session_id=doc.session_id,
            tenant_id=doc.tenant_id,
            owner_id=doc.owner_id,
            role=doc.role,
            content=doc.content,
            tool_calls=doc.tool_calls,
            tool_call_id=doc.tool_call_id,
            status=doc.status,
            created_at=doc.created_at,
            updated_at=doc.updated_at,
            metadata=doc.metadata,
        )

    async def get_recent_messages(
        self,
        session_id: str,
        tenant_id: str,
        owner_id: str,
        limit: int = 20,
        offset: int = 0,
        context: Optional[SecurityContext] = None,
    ) -> List[SessionMessageDTO]:
        """
        Fetch paginated recent messages for a session.
        Uses bounded Redis caching for offset=0 default queries.
        """
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        if limit <= 0:
            return []
        # Check Redis cache for standard head query
        r_key = session_messages_key(tenant_id, owner_id, session_id)
        if offset == 0 and limit <= 30:
            try:
                r = self._get_client()
                raw = await r.get(r_key)
                if raw:
                    cached = json.loads(raw)
                    if len(cached) >= limit:
                        return [SessionMessageDTO(**item) for item in cached[-limit:]]
            except Exception:
                pass

        query = {
            "session_id": session_id,
            "tenant_id": tenant_id,
            "owner_id": owner_id,
        }
        total_count = await AgentSessionMessageDocument.find(query).count()
        actual_skip = max(0, total_count - limit) if offset == 0 else offset

        # Query MongoDB
        docs = (
            await AgentSessionMessageDocument.find(query)
            .sort(+AgentSessionMessageDocument.created_at)
            .skip(actual_skip)
            .limit(limit)
            .to_list()
        )

        dtos = [
            SessionMessageDTO(
                message_id=d.message_id,
                session_id=d.session_id,
                tenant_id=d.tenant_id,
                owner_id=d.owner_id,
                role=d.role,
                content=d.content,
                tool_calls=d.tool_calls,
                tool_call_id=d.tool_call_id,
                status=d.status,
                created_at=d.created_at,
                updated_at=d.updated_at,
                metadata=d.metadata,
            )
            for d in docs
        ]

        # Populate bounded cache for offset=0
        if offset == 0 and dtos:
            try:
                r = self._get_client()
                payload = [d.model_dump(mode="json") for d in dtos]
                await r.setex(r_key, 3600, json.dumps(payload))
            except Exception:
                pass

        return dtos

    async def stream_message_chunk(
        self,
        session_id: str,
        tenant_id: str,
        owner_id: str,
        message_id: str,
        chunk: str,
        role: str = "assistant",
        is_final: bool = False,
        flush_interval_chunks: int = 10,
        context: Optional[SecurityContext] = None,
    ) -> SessionMessageDTO:
        """
        Buffers tokens/chunks for streaming assistant responses.
        Flushes partial text to MongoDB every `flush_interval_chunks` chunks or on `is_final=True`.
        Guarantees that a single assistant message document is updated rather than creating 1 doc per token.
        """
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)
        buf_key = (tenant_id, owner_id, session_id, message_id)
        if buf_key not in self._stream_buffers:
            self._stream_buffers[buf_key] = {
                "content": "",
                "chunk_count": 0,
                "created_at": datetime.utcnow(),
            }

        buf = self._stream_buffers[buf_key]
        buf["content"] += chunk
        buf["chunk_count"] += 1
        now = datetime.utcnow()

        should_flush = is_final or (buf["chunk_count"] % flush_interval_chunks == 0)

        if should_flush:
            status = "completed" if is_final else "streaming"
            existing = await AgentSessionMessageDocument.find_one({
                "tenant_id": tenant_id, "owner_id": owner_id,
                "session_id": session_id, "message_id": message_id,
            })
            if existing:
                existing.content = buf["content"]
                existing.status = status
                existing.updated_at = now
                await existing.save()
            else:
                existing = AgentSessionMessageDocument(
                    message_id=message_id,
                    session_id=session_id,
                    tenant_id=tenant_id,
                    owner_id=owner_id,
                    role=role,
                    content=buf["content"],
                    status=status,
                    created_at=buf["created_at"],
                    updated_at=now,
                )
                await existing.insert()

            if is_final:
                del self._stream_buffers[buf_key]
                # Invalidate cache
                try:
                    r = self._get_client()
                    await r.delete(session_messages_key(tenant_id, owner_id, session_id))
                    await r.delete(session_transcript_key(tenant_id, owner_id, session_id))
                except Exception:
                    pass

            return SessionMessageDTO(
                message_id=message_id,
                session_id=session_id,
                tenant_id=tenant_id,
                owner_id=owner_id,
                role=role,
                content=buf["content"],
                status=status,
                created_at=buf["created_at"],
                updated_at=now,
            )

        return SessionMessageDTO(
            message_id=message_id,
            session_id=session_id,
            tenant_id=tenant_id,
            owner_id=owner_id,
            role=role,
            content=buf["content"],
            status="streaming",
            created_at=buf["created_at"],
            updated_at=now,
        )

    async def update_session_summary(
        self,
        session_id: str,
        summary: str,
        tenant_id: str,
        owner_id: str,
        context: Optional[SecurityContext] = None,
    ) -> bool:
        """Store compact rolling summary of a session."""
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        doc = await AgentSessionDocument.find_one({
            "session_id": session_id,
            "tenant_id": tenant_id,
            "owner_id": owner_id,
        })
        if not doc:
            return False

        doc.summary = summary
        doc.updated_at = now_kolkata()
        await doc.save()
        try:
            await self._get_client().delete(session_summary_key(tenant_id, owner_id, session_id))
        except Exception:
            logger.warning("Could not invalidate the session summary")
        return True

    async def get_session_summary(
        self,
        session_id: str,
        tenant_id: str,
        owner_id: str,
        context: Optional[SecurityContext] = None,
    ) -> str:
        """Fetch rolling summary from Redis cache or MongoDB."""
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)
        try:
            r = self._get_client()
            val = await r.get(session_summary_key(tenant_id, owner_id, session_id))
            if val:
                return val
        except Exception:
            pass

        doc = await AgentSessionDocument.find_one({
            "session_id": session_id,
            "tenant_id": tenant_id,
            "owner_id": owner_id,
        })
        return doc.summary if (doc and doc.summary) else ""

    async def get_context_window(
        self,
        session_id: str,
        tenant_id: str,
        owner_id: str,
        keep_last_turns: int = 5,
        context: Optional[SecurityContext] = None,
    ) -> Dict[str, Any]:
        """
        Hermes-style sliding window memory:
        1. Keeps the last `keep_last_turns` (default 5, up to 10 messages) verbatim (as-is).
        2. Older conversation turns are distilled into a rolling summary and stored in Redis + MongoDB.
        3. Returns compiled formatted Markdown history ready for prompt injection.
        """
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        # 1 turn = 1 user message + 1 assistant message. 5 turns = 10 messages.
        max_messages_to_keep = keep_last_turns * 2

        # Fetch recent messages (up to 50)
        messages = await self.get_recent_messages(
            session_id=session_id,
            tenant_id=tenant_id,
            owner_id=owner_id,
            limit=50,
            offset=0,
            context=context,
        )

        summary = await self.get_session_summary(
            session_id=session_id,
            tenant_id=tenant_id,
            owner_id=owner_id,
            context=context,
        )

        if len(messages) > max_messages_to_keep:
            older_msgs = messages[:-max_messages_to_keep]
            recent_msgs = messages[-max_messages_to_keep:]

            # Distill older messages into rolling summary
            try:
                from tinyerp.memory.summarizer import distill_conversation
                summary_input = [
                    {
                        "role": "human" if m.role in ["user", "human", "candidate"] else "ai",
                        "content": m.content,
                    }
                    for m in older_msgs
                ]
                new_summary = await distill_conversation(summary, summary_input)
                if new_summary:
                    summary = new_summary
                    await self.update_session_summary(
                        session_id=session_id,
                        summary=summary,
                        tenant_id=tenant_id,
                        owner_id=owner_id,
                        context=context,
                    )
                    try:
                        r = self._get_client()
                        await r.set(session_summary_key(tenant_id, owner_id, session_id), summary, ex=memory_settings.cache_ttl_seconds)
                    except Exception:
                        pass
            except Exception as e:
                logger.warning(f"[SessionManager] Rolling summarization fallback: {e}")
        else:
            recent_msgs = messages

        # Build clean formatted text
        parts = []
        if summary.strip():
            parts.append(
                f"### [Prior Conversation Summary (Before last {keep_last_turns} turns)]:\n{summary.strip()}"
            )

        if recent_msgs:
            turn_lines = []
            for m in recent_msgs:
                r_label = "Candidate" if m.role in ["user", "human", "candidate"] else "TinyERP Copilot Assessor"
                turn_lines.append(f"**{r_label}:** {m.content.strip()}")
            parts.append(
                f"### [Recent Conversation History (Last {len(recent_msgs) // 2 or 1} Turns - Verbatim)]:\n"
                + "\n\n".join(turn_lines)
            )

        formatted_history = "\n\n".join(parts) if parts else ""

        return {
            "summary": summary,
            "recent_messages": recent_msgs,
            "formatted_history": formatted_history,
        }

    async def record_user_artifact(
        self,
        *,
        artifact_id: str,
        owner_id: str,
        tenant_id: str = "default",
        session_id: str,
        kind: str,
        name: str,
        url: str,
        run_id: Optional[str] = None,
        mime_type: str = "application/octet-stream",
        size_bytes: int = 0,
        width: Optional[int] = None,
        height: Optional[int] = None,
        pages: Optional[int] = None,
        provider: Optional[str] = None,
        bucket: Optional[str] = None,
        object_key: Optional[str] = None,
        context: Optional[SecurityContext] = None,
    ) -> Optional[Dict[str, Any]]:
        """Records or updates an image/PDF artifact entry strictly owned by `(owner_id, session_id)`."""
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        norm_kind = "pdf" if str(kind).lower() == "pdf" else "image"
        clean_name = str(name or artifact_id).strip()[:160] or artifact_id
        existing = await AgentUserArtifactDocument.find_one({
            "artifact_id": artifact_id,
            "tenant_id": tenant_id,
            "session_id": session_id,
            "owner_id": owner_id,
        })
        now = now_kolkata()
        if existing is not None:
            existing.name = clean_name
            existing.url = url
            existing.size_bytes = int(size_bytes or 0)
            existing.pages = pages
            existing.provider = provider
            existing.bucket = bucket
            existing.object_key = object_key
            await existing.save()
            doc = existing
        else:
            doc = AgentUserArtifactDocument(
                artifact_id=artifact_id,
                owner_id=owner_id,
                tenant_id=tenant_id,
                session_id=session_id,
                run_id=run_id,
                kind=norm_kind,
                name=clean_name,
                url=url,
                mime_type=mime_type,
                size_bytes=int(size_bytes or 0),
                width=width,
                height=height,
                pages=pages,
                provider=provider,
                bucket=bucket,
                object_key=object_key,
                created_at=now,
            )
            await doc.insert()

        c_at = doc.created_at
        if c_at:
            c_at = c_at.replace(tzinfo=ZoneInfo("UTC")).astimezone(KOLKATA_TZ) if c_at.tzinfo is None else c_at.astimezone(KOLKATA_TZ)
        return {
            "artifact_id": doc.artifact_id,
            "session_id": doc.session_id,
            "run_id": doc.run_id,
            "kind": doc.kind,
            "name": doc.name,
            "url": doc.url,
            "mime_type": doc.mime_type,
            "size_bytes": doc.size_bytes,
            "width": doc.width,
            "height": doc.height,
            "pages": doc.pages,
            "provider": doc.provider,
            "created_at": c_at.isoformat() if c_at else now.isoformat(),
        }

    async def list_user_artifacts(
        self,
        owner_id: str,
        tenant_id: str = "default",
        kind: Optional[str] = None,
        search: Optional[str] = None,
        limit: int = 40,
        page: int = 1,
        context: Optional[SecurityContext] = None,
    ) -> Dict[str, Any]:
        """Lists paginated artifacts (`image` / `pdf` / all) owned exclusively by the authenticated user."""
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        query: Dict[str, Any] = {"owner_id": owner_id, "tenant_id": tenant_id}
        if kind and str(kind).strip().lower() in ("image", "photos", "photo", "pdf", "documents", "document"):
            k = str(kind).strip().lower()
            query["kind"] = "pdf" if k in ("pdf", "documents", "document") else "image"
        if search and str(search).strip():
            escaped = re.escape(str(search).strip()[:80])
            query["name"] = {"$regex": escaped, "$options": "i"}

        safe_limit = max(1, min(int(limit or 40), 100))
        safe_page = max(1, int(page or 1))
        skip = (safe_page - 1) * safe_limit

        total = await AgentUserArtifactDocument.find(query).count()
        docs = await AgentUserArtifactDocument.find(
            query
        ).sort(
            "-created_at"
        ).skip(
            skip
        ).limit(
            safe_limit
        ).to_list()

        items: List[Dict[str, Any]] = []
        for d in docs:
            c_at = d.created_at
            if c_at:
                c_at = c_at.replace(tzinfo=ZoneInfo("UTC")).astimezone(KOLKATA_TZ) if c_at.tzinfo is None else c_at.astimezone(KOLKATA_TZ)
            items.append({
                "artifact_id": d.artifact_id,
                "session_id": d.session_id,
                "run_id": d.run_id,
                "kind": d.kind,
                "name": d.name,
                "url": d.url,
                "mime_type": d.mime_type,
                "size_bytes": d.size_bytes,
                "width": d.width,
                "height": d.height,
                "pages": d.pages,
                "provider": d.provider,
                "created_at": c_at.isoformat() if c_at else now_kolkata().isoformat(),
            })

        return {
            "items": items,
            "total": total,
            "page": safe_page,
            "limit": safe_limit,
        }


session_manager = SessionHistoryManager()

__all__ = ["SessionHistoryManager", "session_manager"]
