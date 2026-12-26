"""
Redis-First Cache-Aside Layer for tinyerp Multi-User Memory System.
Provides sub-millisecond document retrieval, graceful degradation upon Redis outage,
and version-guarded cache population.
"""

import json
import logging
from typing import Any, Dict, Optional
import redis.asyncio as aioredis
from tinyerp.core.database.redis import get_redis_client
from tinyerp.memory.config import memory_settings

logger = logging.getLogger(__name__)


class MemoryCache:
    """Manages low-latency Redis caching for memory documents."""

    def __init__(self, client: Optional[aioredis.Redis] = None) -> None:
        self._client = client

    def _get_client(self) -> aioredis.Redis:
        if self._client is not None:
            return self._client
        return get_redis_client()

    async def get_document(self, key: str) -> Optional[Dict[str, Any]]:
        """
        Retrieve cached memory document JSON by key.
        Returns None on cache miss or Redis connection error.
        """
        if not memory_settings.cache_enabled:
            return None
        try:
            r = self._get_client()
            raw = await r.get(key)
            if not raw:
                return None
            data = json.loads(raw)
            if not isinstance(data, dict):
                return None
            return data
        except Exception as e:
            logger.warning(f"[MemoryCache] Redis GET failed for key '{key}': {e}. Falling back to MongoDB.")
            return None

    async def set_document(
        self,
        key: str,
        data: Dict[str, Any],
        ttl_seconds: Optional[int] = None,
    ) -> bool:
        """
        Populate or update document in Redis cache.
        Prevents stale fills by checking existing cached version.
        """
        if not memory_settings.cache_enabled:
            return False
        try:
            r = self._get_client()
            ttl = ttl_seconds if ttl_seconds is not None else memory_settings.cache_ttl_seconds

            # Stale cache fill prevention: check if existing version in Redis is already newer
            existing_raw = await r.get(key)
            if existing_raw:
                try:
                    existing_data = json.loads(existing_raw)
                    existing_ver = int(existing_data.get("version", 0))
                    incoming_ver = int(data.get("version", 0))
                    if existing_ver > incoming_ver:
                        logger.debug(
                            f"[MemoryCache] Stale cache fill prevented for key '{key}': "
                            f"cached v{existing_ver} > incoming v{incoming_ver}."
                        )
                        return False
                except Exception:
                    pass

            serialized = json.dumps(data)
            await r.setex(key, ttl, serialized)
            return True
        except Exception as e:
            logger.warning(f"[MemoryCache] Redis SETEX failed for key '{key}': {e}.")
            return False

    async def delete_document(self, key: str) -> bool:
        """Invalidate a document from Redis cache."""
        try:
            r = self._get_client()
            await r.delete(key)
            return True
        except Exception as e:
            logger.warning(f"[MemoryCache] Redis DELETE failed for key '{key}': {e}.")
            return False

    async def set_tombstone(self, key: str, version: int, ttl_seconds: int = 86400) -> bool:
        """
        Set a deletion tombstone in Redis with version barrier.
        Ensures deleted memory cannot be recreated by out-of-order older stream events.
        """
        try:
            r = self._get_client()
            tombstone_data = {
                "is_deleted": True,
                "version": version,
                "content": "",
            }
            await r.setex(key, ttl_seconds, json.dumps(tombstone_data))
            return True
        except Exception as e:
            logger.warning(f"[MemoryCache] Redis set_tombstone failed for key '{key}': {e}.")
            return False


# Shared cache singleton
memory_cache = MemoryCache()

__all__ = ["MemoryCache", "memory_cache"]
