"""
Redis Streams Write-Behind Queue for tinyerp Multi-User Memory System.
Provides:
1. Atomic Lua script for simultaneous cache update and persistence event stream enqueue.
2. Optimistic version conflict checking.
3. Consumer group creation and stream lag inspection.
"""

import json
import logging
from datetime import datetime
from typing import Any, Dict, Optional, Tuple
import redis.asyncio as aioredis
from tinyerp.core.database.redis import REDIS_CONNECTION_ERRORS, get_redis_client
from tinyerp.memory.config import memory_settings
from tinyerp.memory.security import MemoryVersionConflictError, MemoryStorageError

logger = logging.getLogger(__name__)

# Lua script for atomic version check, cache update, and stream enqueue
ATOMIC_WRITE_BEHIND_LUA = """
local cache_key = KEYS[1]
local stream_key = KEYS[2]

local exp_ver = tonumber(ARGV[1])
local new_content = ARGV[2]
local memory_type = ARGV[3]
local tenant_id = ARGV[4]
local owner_id = ARGV[5]
local agent_id = ARGV[6]
local char_limit = tonumber(ARGV[7]) or 0
local metadata_raw = ARGV[8]
local timestamp = ARGV[9]
local ttl = tonumber(ARGV[10]) or 86400
local action = ARGV[11]

-- 1. Read current cached document to check version
local existing_raw = redis.call('GET', cache_key)
local current_version = 0
if existing_raw then
    local ok, parsed = pcall(cjson.decode, existing_raw)
    if ok and parsed and parsed.version then
        current_version = tonumber(parsed.version) or 0
    end
end

-- 2. Validate optimistic locking version if requested
if exp_ver and exp_ver >= 0 then
    if current_version ~= exp_ver then
        return redis.error_reply("VERSION_CONFLICT: expected " .. exp_ver .. " but found " .. current_version)
    end
end

-- 3. Calculate new version counter
local new_version = current_version + 1
local is_del = (action == "delete")

-- 4. Construct cached document JSON
local doc_data = {
    tenant_id = tenant_id,
    owner_id = owner_id,
    agent_id = (agent_id ~= "" and agent_id or nil),
    memory_type = memory_type,
    content = (is_del and "" or new_content),
    version = new_version,
    character_limit = char_limit,
    is_deleted = is_del,
    metadata = cjson.decode(metadata_raw),
    updated_at = timestamp
}

local encoded = cjson.encode(doc_data)

-- 5. Atomically update cache with TTL
redis.call('SETEX', cache_key, ttl, encoded)

-- 6. Atomically enqueue persistence event in Redis Stream (bounded safety cap)
local stream_id = redis.call('XADD', stream_key, 'MAXLEN', '~', 1000, '*',
    'action', action,
    'tenant_id', tenant_id,
    'owner_id', owner_id,
    'agent_id', agent_id,
    'memory_type', memory_type,
    'version', tostring(new_version),
    'character_limit', tostring(char_limit),
    'content', (is_del and "" or new_content),
    'metadata', metadata_raw,
    'updated_at', timestamp,
    'is_deleted', (is_del and "true" or "false")
)

return {tostring(new_version), stream_id}
"""


class MemoryWriteBehindQueue:
    """Manages Redis Streams write-behind persistence and consumer groups."""

    def __init__(self, client: Optional[aioredis.Redis] = None) -> None:
        self._client = client
        self._lua_sha: Optional[str] = None

    def _get_client(self) -> aioredis.Redis:
        if self._client is not None:
            return self._client
        return get_redis_client()

    async def enqueue_write(
        self,
        cache_key: str,
        tenant_id: str,
        owner_id: str,
        memory_type: str,
        content: str,
        character_limit: int,
        expected_version: Optional[int] = None,
        agent_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
        action: str = "upsert",
    ) -> Tuple[int, str]:
        """
        Atomically updates Redis cache and enqueues event to Redis Streams.
        Returns: (new_version, stream_message_id)
        Raises MemoryVersionConflictError if expected_version does not match.
        """
        r = self._get_client()
        stream_key = memory_settings.stream_key
        exp_ver = expected_version if expected_version is not None else -1
        meta_json = json.dumps(metadata or {})
        now_iso = datetime.utcnow().isoformat()
        ttl = memory_settings.cache_ttl_seconds
        agent_str = agent_id or ""

        try:
            res = await r.eval(
                ATOMIC_WRITE_BEHIND_LUA,
                2,
                cache_key,
                stream_key,
                exp_ver,
                content,
                memory_type,
                tenant_id,
                owner_id,
                agent_str,
                character_limit,
                meta_json,
                now_iso,
                ttl,
                action,
            )
            new_version_str, stream_id = res[0], res[1]
            return int(new_version_str), str(stream_id)
        except Exception as e:
            err_msg = str(e)
            if "VERSION_CONFLICT" in err_msg:
                raise MemoryVersionConflictError(f"Optimistic lock conflict on key '{cache_key}': {err_msg}")
            logger.error(f"[WriteBehindQueue] Failed to enqueue event for key '{cache_key}': {e}")
            raise MemoryStorageError(f"Redis write-behind enqueue failed: {e}") from e

    async def ensure_consumer_group(
        self,
        stream_key: Optional[str] = None,
        group_name: Optional[str] = None,
    ) -> bool:
        """Create consumer group with MKSTREAM if it does not already exist."""
        r = self._get_client()
        s_key = stream_key or memory_settings.stream_key
        g_name = group_name or memory_settings.stream_consumer_group
        try:
            await r.xgroup_create(s_key, g_name, id="0", mkstream=True)
            logger.info(f"[WriteBehindQueue] Created consumer group '{g_name}' on stream '{s_key}'.")
            return True
        except REDIS_CONNECTION_ERRORS:
            raise
        except Exception as e:
            if "BUSYGROUP" in str(e):
                return True
            logger.warning(f"[WriteBehindQueue] Error creating consumer group '{g_name}': {e}")
            return False

    async def get_stream_lag(
        self,
        stream_key: Optional[str] = None,
        group_name: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Return stream metrics: total length, pending unacked messages."""
        r = self._get_client()
        s_key = stream_key or memory_settings.stream_key
        g_name = group_name or memory_settings.stream_consumer_group
        try:
            stream_len = await r.xlen(s_key)
            pending_info = await r.xpending(s_key, g_name)
            pending_count = pending_info["pending"] if isinstance(pending_info, dict) else (pending_info[0] if isinstance(pending_info, (list, tuple)) else 0)
            return {
                "stream_length": stream_len,
                "pending_messages": pending_count,
            }
        except Exception as e:
            logger.warning(f"[WriteBehindQueue] Failed to query stream lag: {e}")
            return {"stream_length": 0, "pending_messages": 0}


# Shared write-behind queue singleton
write_behind_queue = MemoryWriteBehindQueue()

__all__ = ["MemoryWriteBehindQueue", "write_behind_queue"]
