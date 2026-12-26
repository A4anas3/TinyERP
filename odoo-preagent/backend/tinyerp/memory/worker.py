"""
Asynchronous Persistence Worker for tinyerp Multi-User Memory System.
Consumes Redis Stream write-behind persistence events and persists updates idempotently to MongoDB.
Features:
- Idempotent version-conditional MongoDB upserts (older events never overwrite newer versions).
- Exponential backoff retry for transient MongoDB outages.
- Dead-Letter Queue (DLQ) routing for poisoned or permanently failed events.
- Automatic recovery of pending entries from crashed worker instances via XAUTOCLAIM/XPENDING.
"""

import asyncio
import json
import logging
import os
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional
import redis.asyncio as aioredis
from tinyerp.core.database.redis import REDIS_CONNECTION_ERRORS, RedisReconnectBackoff, get_redis_client
from tinyerp.memory.config import memory_settings
from tinyerp.memory.models import AgentMemoryDocument, MemoryPersistenceFailureDocument
from tinyerp.memory.queue import write_behind_queue

logger = logging.getLogger(__name__)


class MemoryPersistenceWorker:
    """
    Background worker that reliably synchronizes memory events from Redis Streams into MongoDB.
    """

    def __init__(
        self,
        consumer_id: Optional[str] = None,
        client: Optional[aioredis.Redis] = None,
    ) -> None:
        self.consumer_id = consumer_id or f"worker_{os.getpid()}_{uuid.uuid4().hex[:6]}"
        self._client = client
        self._retry_counts: Dict[str, int] = {}

    def _get_client(self) -> aioredis.Redis:
        if self._client is not None:
            return self._client
        return get_redis_client()

    async def initialize(self) -> None:
        """Ensure consumer group exists on startup."""
        if not await write_behind_queue.ensure_consumer_group():
            raise RuntimeError("Could not initialize the memory persistence consumer group")

    async def run_forever(self) -> None:
        backoff = RedisReconnectBackoff(logger, "MemoryPersistenceWorker")
        loop = asyncio.get_running_loop()
        next_recovery = 0.0
        initialized = False
        while True:
            try:
                if not initialized:
                    await self.initialize()
                    initialized = True
                if loop.time() >= next_recovery:
                    await self.recover_pending()
                    next_recovery = loop.time() + max(1.0, memory_settings.min_idle_recovery_ms / 1000)
                processed = await self.process_batch()
                backoff.connected()
                if processed == 0:
                    await asyncio.sleep(0.5)
            except REDIS_CONNECTION_ERRORS as exc:
                initialized = False
                next_recovery = 0.0
                await backoff.wait(exc)
            except Exception as exc:
                logger.warning("[MemoryPersistenceWorker] Loop error (%s)", type(exc).__name__)
                await asyncio.sleep(2.0)

    async def process_batch(self, batch_size: Optional[int] = None) -> int:
        """
        Polls and processes a batch of new events from the stream.
        Returns the number of successfully processed and acknowledged events.
        """
        r = self._get_client()
        s_key = memory_settings.stream_key
        g_name = memory_settings.stream_consumer_group
        count = batch_size or memory_settings.stream_batch_size

        try:
            # Read new messages with XREADGROUP ('>' means undelivered to this group)
            streams_data = await r.xreadgroup(
                g_name,
                self.consumer_id,
                {s_key: ">"},
                count=count,
                block=500,
            )
        except REDIS_CONNECTION_ERRORS:
            raise
        except Exception as e:
            if "NOGROUP" in str(e):
                await self.initialize()
                return 0
            logger.warning(f"[PersistenceWorker] xreadgroup error on stream '{s_key}': {e}", exc_info=True)
            return 0

        if not streams_data:
            return 0

        processed = 0
        for stream_name, messages in streams_data:
            for msg_id, fields in messages:
                success = await self._process_single_message(msg_id, fields)
                if success:
                    processed += 1
        return processed

    async def _process_single_message(self, msg_id: str, fields: Dict[str, Any]) -> bool:
        """
        Process a single Redis Stream message and idempotently persist to MongoDB.
        """
        r = self._get_client()
        s_key = memory_settings.stream_key
        g_name = memory_settings.stream_consumer_group

        try:
            action = fields.get("action", "upsert")
            tenant_id = fields.get("tenant_id")
            owner_id = fields.get("owner_id")
            agent_id = fields.get("agent_id") or None
            memory_type = fields.get("memory_type")
            incoming_version = int(fields.get("version", 1))
            character_limit = int(fields.get("character_limit", 2200))
            content = fields.get("content", "")
            raw_metadata = fields.get("metadata", "{}")
            metadata = json.loads(raw_metadata) if isinstance(raw_metadata, str) else raw_metadata
            timestamp_str = fields.get("updated_at")
            updated_at = datetime.fromisoformat(timestamp_str) if timestamp_str else datetime.utcnow()

            # Locate existing document in MongoDB
            query = {
                "tenant_id": tenant_id,
                "owner_id": owner_id,
                "memory_type": memory_type,
            }
            if agent_id:
                query["agent_id"] = agent_id
            else:
                query["agent_id"] = None

            existing_doc = await AgentMemoryDocument.find_one(query)

            if action == "upsert":
                if existing_doc:
                    # Idempotency check: Older event must NEVER overwrite newer persisted version
                    if existing_doc.version >= incoming_version:
                        logger.debug(
                            f"[PersistenceWorker] Discarding stale event {msg_id}: "
                            f"Mongo version v{existing_doc.version} >= incoming v{incoming_version}."
                        )
                    else:
                        existing_doc.content = content
                        existing_doc.version = incoming_version
                        existing_doc.character_limit = character_limit
                        existing_doc.is_deleted = False
                        existing_doc.updated_at = updated_at
                        existing_doc.metadata = metadata
                        await existing_doc.save()
                        logger.info(
                            f"[PersistenceWorker] Updated memory {tenant_id}:{owner_id}:{memory_type} "
                            f"to v{incoming_version} from event {msg_id}."
                        )
                else:
                    new_doc = AgentMemoryDocument(
                        tenant_id=tenant_id,
                        owner_id=owner_id,
                        agent_id=agent_id,
                        memory_type=memory_type,
                        content=content,
                        version=incoming_version,
                        character_limit=character_limit,
                        is_deleted=False,
                        metadata=metadata,
                        updated_at=updated_at,
                    )
                    await new_doc.insert()
                    logger.info(
                        f"[PersistenceWorker] Inserted new memory {tenant_id}:{owner_id}:{memory_type} "
                        f"v{incoming_version} from event {msg_id}."
                    )

            elif action == "delete":
                if existing_doc:
                    if existing_doc.version <= incoming_version:
                        existing_doc.is_deleted = True
                        existing_doc.content = ""
                        existing_doc.version = incoming_version
                        existing_doc.updated_at = updated_at
                        await existing_doc.save()
                        logger.info(f"[PersistenceWorker] Tombstoned memory for {tenant_id}:{owner_id}:{memory_type} from event {msg_id}.")

            # Successful persistence: acknowledge and delete message from Redis Stream
            try:
                await r.xack(s_key, g_name, msg_id)
                await r.xdel(s_key, msg_id)
            except Exception as xack_err:
                logger.debug(f"[PersistenceWorker] xack/xdel skipped or failed for {msg_id}: {xack_err}")

            if msg_id in self._retry_counts:
                del self._retry_counts[msg_id]
            return True

        except Exception as e:
            logger.error(f"[PersistenceWorker] Failed to persist message {msg_id}: {e}")
            self._retry_counts[msg_id] = self._retry_counts.get(msg_id, 0) + 1

            if self._retry_counts[msg_id] >= memory_settings.stream_retry_limit:
                # Route to Dead-Letter Queue (DLQ) in MongoDB
                await self._route_to_dead_letter(msg_id, fields, str(e), self._retry_counts[msg_id])
                # Acknowledge and delete to unblock and clean the main stream
                try:
                    await r.xack(s_key, g_name, msg_id)
                    await r.xdel(s_key, msg_id)
                except Exception:
                    pass
                del self._retry_counts[msg_id]
            else:
                # Transient backoff
                await asyncio.sleep(min(2 ** self._retry_counts[msg_id] * 0.1, 2.0))
            return False

    async def _route_to_dead_letter(
        self,
        msg_id: str,
        fields: Dict[str, Any],
        error_msg: str,
        retry_count: int,
    ) -> None:
        """Preserve failed persistence event in DLQ collection for audit and replay."""
        try:
            try:
                parsed_ver = int(fields.get("version", 0))
            except Exception:
                parsed_ver = 0

            failure_doc = MemoryPersistenceFailureDocument(
                failure_id=f"failure_{uuid.uuid4().hex[:12]}",
                event_id=msg_id,
                stream_id=msg_id,
                tenant_id=fields.get("tenant_id", "unknown"),
                owner_id=fields.get("owner_id", "unknown"),
                agent_id=fields.get("agent_id") or None,
                memory_type=fields.get("memory_type", "unknown"),
                version=parsed_ver,
                payload=fields,
                error=error_msg,
                retry_count=retry_count,
            )
            await failure_doc.insert()
            logger.critical(
                f"[PersistenceWorker] Moved failed event {msg_id} to Dead-Letter Queue after {retry_count} retries."
            )
        except Exception as dlq_err:
            logger.error(f"[PersistenceWorker] Failed to store dead-letter document: {dlq_err}")

    async def recover_pending(self, min_idle_ms: Optional[int] = None) -> int:
        """
        Recovers and reprocesses unacknowledged messages left behind by crashed or timed-out workers.
        Uses XAUTOCLAIM if available, falling back to XPENDING + XCLAIM.
        """
        r = self._get_client()
        s_key = memory_settings.stream_key
        g_name = memory_settings.stream_consumer_group
        idle_threshold = min_idle_ms or memory_settings.min_idle_recovery_ms

        recovered = 0
        try:
            # Attempt modern XAUTOCLAIM
            claim_res = await r.xautoclaim(
                s_key,
                g_name,
                self.consumer_id,
                min_idle_time=idle_threshold,
                start_id="0-0",
                count=50,
            )
            claimed_messages = claim_res[1] if isinstance(claim_res, (list, tuple)) and len(claim_res) > 1 else []
            for msg_id, fields in claimed_messages:
                success = await self._process_single_message(msg_id, fields)
                if success:
                    recovered += 1
            if recovered > 0:
                logger.info(f"[PersistenceWorker] XAUTOCLAIM recovered and processed {recovered} pending events.")
            return recovered
        except REDIS_CONNECTION_ERRORS:
            raise
        except Exception as e:
            logger.debug(f"[PersistenceWorker] XAUTOCLAIM failed or unsupported ({e}), trying XPENDING fallback...")

        # Fallback using XPENDING
        try:
            pending_entries = await r.xpending_range(
                s_key,
                g_name,
                min="-",
                max="+",
                count=50,
            )
            if not pending_entries:
                return 0

            msg_ids_to_claim = []
            for entry in pending_entries:
                idle_time = (
                    entry.get("time_since_delivered", 0)
                    if isinstance(entry, dict)
                    else (entry[2] if len(entry) > 2 else 0)
                )
                m_id = entry.get("message_id") if isinstance(entry, dict) else entry[0]
                if idle_time >= idle_threshold:
                    msg_ids_to_claim.append(m_id)

            if msg_ids_to_claim:
                claimed = await r.xclaim(
                    s_key,
                    g_name,
                    self.consumer_id,
                    min_idle_time=idle_threshold,
                    message_ids=msg_ids_to_claim,
                )
                for msg_id, fields in claimed:
                    success = await self._process_single_message(msg_id, fields)
                    if success:
                        recovered += 1
                logger.info(f"[PersistenceWorker] XPENDING/XCLAIM recovered and processed {recovered} pending events.")
        except REDIS_CONNECTION_ERRORS:
            raise
        except Exception as e:
            logger.warning(f"[PersistenceWorker] Pending recovery failed: {e}")

        return recovered

    async def replay_failed_event(self, failure_id: str) -> bool:
        """
        Manually replay a failed persistence event from the DLQ.
        """
        failure_doc = await MemoryPersistenceFailureDocument.find_one({"failure_id": failure_id})
        if not failure_doc or failure_doc.resolved:
            return False

        success = await self._process_single_message(failure_doc.event_id, failure_doc.payload)
        if success:
            failure_doc.resolved = True
            failure_doc.updated_at = datetime.utcnow()
            await failure_doc.save()
            logger.info(f"[PersistenceWorker] Replayed and resolved DLQ event {failure_id}.")
            return True
        return False


# Singleton default worker instance
persistence_worker = MemoryPersistenceWorker()

__all__ = ["MemoryPersistenceWorker", "persistence_worker"]
