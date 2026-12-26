"""
Async MongoDB + Redis Session Storage for AWS Strands `SnapshotSessionManager` (`tinyerp_Strands`).
Implements Strands' `Storage` protocol (`write`, `read`, `delete`, `list`, `search`) using:
- Redis cache-aside (base64-encoded payloads, fast ~1ms reads across workers)
- Async Motor MongoDB (`strands_session_snapshots` collection) for durable multi-node persistence
- Graceful in-memory fallback when MongoDB is unavailable (e.g. offline tests)
"""

from __future__ import annotations

import asyncio
import base64
from concurrent.futures import Future, ThreadPoolExecutor
import logging
import os
import re
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

from bson.binary import Binary
import pymongo
import redis as sync_redis
from strands._async import is_run_async_bridge
from strands.storage.search import KeywordSearchStrategy
from strands.storage.storage import StorageError, StorageSearchResult

logger = logging.getLogger(__name__)


async def _default_get_mongo_db() -> Optional[Any]:
    """Resolves the shared Motor database without failing when offline or across loops."""
    try:
        from tinyerp.core.database import mongodb as core_mongo

        uri = os.getenv("MONGO_URI")
        if not uri:
            try:
                from tinyerp.core.config.settings import settings as core_settings

                uri = getattr(core_settings, "mongo_uri", None)
            except Exception:
                uri = None
        if not uri and getattr(core_mongo, "_db", None) is None:
            return None
        return await core_mongo.init_tinyerp_mongodb()
    except Exception as exc:
        logger.debug("[StrandsMongoStorage] MongoDB unavailable: %s", exc)
        return None


def _default_get_redis_client() -> Optional[Any]:
    """Resolves the shared async Redis client without failing when Redis is offline."""
    try:
        from tinyerp.core.database.redis import get_redis_client

        return get_redis_client()
    except Exception as exc:
        logger.debug("[StrandsMongoStorage] Redis unavailable: %s", exc)
        return None


_sync_mongo_client: Optional[pymongo.MongoClient] = None
_sync_redis_client: Optional[sync_redis.Redis] = None
_BG_MONGO_EXECUTOR = ThreadPoolExecutor(max_workers=2, thread_name_prefix="strands_mongo_bg")


def _resolve_mongo_uri_and_db() -> tuple[Optional[str], str]:
    try:
        from tinyerp.core.config.settings import settings as core_settings

        uri = getattr(core_settings, "mongo_uri", None) or os.getenv("MONGO_URI") or os.getenv("MONGODB_URI")
        db_name = getattr(core_settings, "mongodb_db", None) or os.getenv("MONGODB_DB") or os.getenv("MONGODB_DB_NAME", "tinyerp_ai")
        return uri, str(db_name)
    except Exception:
        return (
            os.getenv("MONGO_URI") or os.getenv("MONGODB_URI"),
            os.getenv("MONGODB_DB") or os.getenv("MONGODB_DB_NAME", "tinyerp_ai"),
        )


def _default_get_sync_mongo_collection(collection_name: str) -> Optional[Any]:
    """Thread-safe PyMongo collection used when Strands run_async executes on a separate thread/loop."""
    global _sync_mongo_client
    uri, db_name = _resolve_mongo_uri_and_db()
    if not uri:
        return None
    if _sync_mongo_client is None:
        _sync_mongo_client = pymongo.MongoClient(uri)
    return _sync_mongo_client[db_name][collection_name]


def _default_get_sync_redis_client() -> Optional[sync_redis.Redis]:
    """Thread-safe synchronous Redis client for Strands run_async worker threads."""
    global _sync_redis_client
    if _sync_redis_client is not None:
        return _sync_redis_client
    try:
        from tinyerp.core.config.settings import settings as core_settings

        redis_uri = getattr(core_settings, "redis_uri", None) or os.getenv("REDIS_URI", "redis://localhost:6379")
        timeout = float(getattr(getattr(core_settings, "cache", None), "redis_timeout_seconds", 2.0) or 2.0)
    except Exception:
        redis_uri = os.getenv("REDIS_URI", "redis://localhost:6379")
        timeout = 2.0
    try:
        _sync_redis_client = sync_redis.Redis.from_url(
            redis_uri,
            decode_responses=True,
            socket_timeout=timeout,
            socket_connect_timeout=timeout,
        )
        return _sync_redis_client
    except Exception:
        return None


class MongoRedisSessionStorage:
    """
    Async `strands.storage.Storage` implementation backed by MongoDB (Motor) + Redis cache.
    Safe with `tinyerp`'s `decode_responses=True` Redis pool via base64 encoding.
    """

    def __init__(
        self,
        *,
        collection_name: str = "strands_session_snapshots",
        cache_ttl_seconds: int = 86400,
        redis_prefix: str = "tinyerp:strands:snap:",
        db_provider: Optional[Callable[[], Any]] = None,
        redis_provider: Optional[Callable[[], Any]] = None,
    ) -> None:
        self.collection_name = (collection_name or "strands_session_snapshots").strip()
        self.cache_ttl_seconds = max(60, int(cache_ttl_seconds or 86400))
        self.redis_prefix = redis_prefix
        self._db_provider = db_provider
        self._redis_provider = redis_provider
        self._indexes_ensured: bool = False
        self._sync_indexes_ensured: bool = False
        self._fallback_store: Dict[str, bytes] = {}
        self._cache_locks: Dict[str, asyncio.Lock] = {}
        self._writes: Dict[str, Future] = {}
        self._tasks: set[asyncio.Task] = set()
        self._write_failed = False

    def _use_sync_mongo(self) -> bool:
        return self._db_provider is None and is_run_async_bridge()

    def _use_sync_redis(self) -> bool:
        return self._redis_provider is None and is_run_async_bridge()

    def _get_sync_collection(self) -> Optional[Any]:
        if self._db_provider is not None:
            return None
        try:
            coll = _default_get_sync_mongo_collection(self.collection_name)
            if coll is not None and not self._sync_indexes_ensured:
                try:
                    coll.create_index("key", unique=True)
                    coll.create_index("session_prefix")
                except Exception:
                    pass
                self._sync_indexes_ensured = True
            return coll
        except Exception as exc:
            logger.debug("[StrandsMongoStorage] Sync MongoDB unavailable: %s", exc)
            return None

    def _sync_read_doc(self, key: str) -> Optional[bytes]:
        coll = self._get_sync_collection()
        if coll is None:
            return None
        doc = coll.find_one({"key": key}, {"data": 1})
        if doc and doc.get("data") is not None:
            return bytes(doc["data"])
        return None

    def _sync_write_doc(self, key: str, payload: bytes) -> bool:
        coll = self._get_sync_collection()
        if coll is None:
            return False
        coll.update_one(
            {"key": key},
            {
                "$set": {
                    "key": key,
                    "session_prefix": self._extract_session_prefix(key),
                    "data": Binary(payload),
                    "size_bytes": len(payload),
                    "updated_at": datetime.now(timezone.utc),
                }
            },
            upsert=True,
        )
        return True

    def _sync_delete_doc(self, key: str) -> bool:
        coll = self._get_sync_collection()
        if coll is None:
            return False
        coll.delete_one({"key": key})
        return True

    def _sync_list_keys(self, prefix: str) -> Optional[List[str]]:
        coll = self._get_sync_collection()
        if coll is None:
            return None
        filt = {"key": {"$regex": f"^{re.escape(prefix)}"}} if prefix else {}
        return [
            doc.get("key")
            for doc in coll.find(filt, {"key": 1})
            if isinstance(doc.get("key"), str) and doc.get("key").startswith(prefix)
        ]

    def _redis_key(self, key: str) -> str:
        return f"{self.redis_prefix}{key}"

    def _redis_index_key(self, session_prefix: str) -> str:
        return f"{self.redis_prefix}idx:{session_prefix}"

    @staticmethod
    def _extract_session_prefix(key: str) -> str:
        parts = [p for p in str(key or "").split("/") if p]
        if len(parts) >= 2 and parts[0] == "session":
            return f"session/{parts[1]}"
        return parts[0] if parts else ""

    async def _persist_mongo_write(self, key: str, payload: bytes) -> bool:
        coll = await self._get_collection()
        if coll is None:
            return False
        await coll.update_one(
            {"key": key},
            {"$set": {
                "key": key,
                "session_prefix": self._extract_session_prefix(key),
                "data": Binary(payload),
                "size_bytes": len(payload),
                "updated_at": datetime.now(timezone.utc),
            }},
            upsert=True,
        )
        return True

    def _schedule_background_write(self, key: str, payload: bytes) -> None:
        # SDK callbacks can use a temporary event loop on a bridge thread. A concurrent
        # Future can be awaited across loops and lets different keys progress independently.
        previous = self._writes.get(key)
        finished = self._writes[key] = Future()

        def done(task):
            try:
                if task.cancelled() or not task.result():
                    self._write_failed = True
            except Exception as exc:
                self._write_failed = True
                logger.warning("Strands snapshot write failed (%s)", type(exc).__name__)
            finally:
                finished.set_result(None)

        if self._use_sync_mongo():
            def persist_sync():
                if previous is not None:
                    previous.result()
                return self._sync_write_doc(key, payload)

            try:
                _BG_MONGO_EXECUTOR.submit(persist_sync).add_done_callback(done)
            except RuntimeError:
                self._write_failed = True
                finished.set_result(None)
                logger.warning("Strands snapshot executor unavailable")
        else:
            async def persist():
                if previous is not None:
                    await asyncio.shield(asyncio.wrap_future(previous))
                return await self._persist_mongo_write(key, payload)

            task = asyncio.create_task(persist())
            self._tasks.add(task)
            task.add_done_callback(done)
            task.add_done_callback(self._tasks.discard)

    async def flush_background_writes(self) -> bool:
        """Drain each key before another turn or deletion can take its lock."""
        pending = list(self._writes.items())
        if pending:
            drained = asyncio.gather(*(asyncio.wrap_future(f) for _, f in pending))
            try:
                await asyncio.shield(drained)
            except asyncio.CancelledError:
                await drained
                raise
            for key, future in pending:
                if self._writes.get(key) is future:
                    self._writes.pop(key)
        return not self._write_failed

    async def _get_collection(self) -> Optional[Any]:
        db_fn = self._db_provider or _default_get_mongo_db
        db = db_fn()
        if hasattr(db, "__await__"):
            db = await db
        if db is None:
            return None
        coll = db[self.collection_name]
        if not self._indexes_ensured:
            try:
                await coll.create_index("key", unique=True)
                await coll.create_index("session_prefix")
                self._indexes_ensured = True
            except Exception as idx_err:
                logger.debug("[StrandsMongoStorage] Index creation skipped: %s", idx_err)
                self._indexes_ensured = True
        return coll

    def _get_redis(self) -> Optional[Any]:
        try:
            r_fn = self._redis_provider or _default_get_redis_client
            return r_fn()
        except Exception:
            return None

    async def _cache_set(self, key: str, data: bytes) -> None:
        encoded = base64.b64encode(data).decode("ascii")
        session_prefix = self._extract_session_prefix(key)
        idx_key = self._redis_index_key(session_prefix) if session_prefix.startswith("session/") else ""
        if self._use_sync_redis():
            sr = _default_get_sync_redis_client()
            if sr is not None:
                try:
                    sr.set(self._redis_key(key), encoded, ex=self.cache_ttl_seconds)
                    if idx_key:
                        sr.sadd(idx_key, key)
                        sr.expire(idx_key, self.cache_ttl_seconds)
                except Exception as exc:
                    logger.debug("[StrandsMongoStorage] Sync Redis write skipped for %s: %s", key, exc)
            return
        r = self._get_redis()
        if r is None:
            return
        try:
            await r.set(self._redis_key(key), encoded, ex=self.cache_ttl_seconds)
            if idx_key:
                await r.sadd(idx_key, key)
                await r.expire(idx_key, self.cache_ttl_seconds)
        except Exception as exc:
            logger.debug("[StrandsMongoStorage] Redis write skipped for %s: %s", key, exc)

    async def _cache_get(self, key: str) -> Optional[bytes]:
        if self._use_sync_redis():
            sr = _default_get_sync_redis_client()
            if sr is not None:
                try:
                    raw = sr.get(self._redis_key(key))
                    if raw is not None:
                        return base64.b64decode(raw if isinstance(raw, bytes) else str(raw).encode("ascii"))
                except Exception as exc:
                    logger.debug("[StrandsMongoStorage] Sync Redis read skipped for %s: %s", key, exc)
            return None
        r = self._get_redis()
        if r is None:
            return None
        try:
            raw = await r.get(self._redis_key(key))
            if raw is None:
                return None
            if isinstance(raw, bytes):
                return base64.b64decode(raw)
            return base64.b64decode(str(raw).encode("ascii"))
        except Exception as exc:
            logger.debug("[StrandsMongoStorage] Redis read skipped for %s: %s", key, exc)
            return None

    async def _cache_delete(self, key: str) -> None:
        session_prefix = self._extract_session_prefix(key)
        idx_key = self._redis_index_key(session_prefix) if session_prefix.startswith("session/") else ""
        if self._use_sync_redis():
            sr = _default_get_sync_redis_client()
            if sr is not None:
                try:
                    sr.delete(self._redis_key(key))
                    if idx_key:
                        sr.srem(idx_key, key)
                except Exception as exc:
                    logger.debug("[StrandsMongoStorage] Sync Redis delete skipped for %s: %s", key, exc)
            return
        r = self._get_redis()
        if r is None:
            return
        try:
            await r.delete(self._redis_key(key))
            if idx_key:
                await r.srem(idx_key, key)
        except Exception as exc:
            logger.debug("[StrandsMongoStorage] Redis delete skipped for %s: %s", key, exc)

    async def _index_list(self, session_prefix: str) -> Optional[List[str]]:
        if not session_prefix.startswith("session/"):
            return None
        idx_key = self._redis_index_key(session_prefix)
        if self._use_sync_redis():
            sr = _default_get_sync_redis_client()
            if sr is None:
                return None
            try:
                members = sr.smembers(idx_key)
                if members:
                    return [m.decode("utf-8") if isinstance(m, bytes) else str(m) for m in members]
            except Exception:
                return None
            return None
        r = self._get_redis()
        if r is None:
            return None
        try:
            members = await r.smembers(idx_key)
            if members:
                return [m.decode("utf-8") if isinstance(m, bytes) else str(m) for m in members]
        except Exception:
            return None
        return None

    async def _index_seed(self, session_prefix: str, keys: List[str]) -> None:
        if not keys or not session_prefix.startswith("session/"):
            return
        idx_key = self._redis_index_key(session_prefix)
        if self._use_sync_redis():
            sr = _default_get_sync_redis_client()
            if sr is not None:
                try:
                    sr.sadd(idx_key, *keys)
                    sr.expire(idx_key, self.cache_ttl_seconds)
                except Exception:
                    pass
            return
        r = self._get_redis()
        if r is not None:
            try:
                await r.sadd(idx_key, *keys)
                await r.expire(idx_key, self.cache_ttl_seconds)
            except Exception:
                pass

    async def write(self, key: str, data: bytes) -> None:
        """Writes snapshot bytes immediately to Redis (+ memory fallback) and persists MongoDB in background."""
        if not isinstance(key, str) or not key:
            raise StorageError("Snapshot key must be a non-empty string.")
        payload = bytes(data)
        # Reserve the write order before yielding to Redis, even if a previous SET stalls.
        async with self._cache_locks.setdefault(key, asyncio.Lock()):
            self._fallback_store[key] = payload
            await self._cache_set(key, payload)
            self._schedule_background_write(key, payload)

    async def read(self, key: str) -> Optional[bytes]:
        """Reads snapshot bytes from Redis first (~1ms), falling back to MongoDB or local buffer."""
        if not isinstance(key, str) or not key:
            return None

        if key in self._writes and key in self._fallback_store:
            return self._fallback_store.get(key)
        cached = await self._cache_get(key)
        if cached is not None:
            self._fallback_store[key] = cached
            return cached

        if self._use_sync_mongo():
            try:
                raw = await asyncio.to_thread(self._sync_read_doc, key)
                if raw is not None:
                    self._fallback_store[key] = raw
                    await self._cache_set(key, raw)
                    return raw
            except Exception as exc:
                logger.warning("[StrandsMongoStorage] Sync Mongo read fallback for %s: %s", key, exc)
        else:
            coll = await self._get_collection()
            if coll is not None:
                try:
                    doc = await coll.find_one({"key": key}, {"data": 1})
                    if doc and doc.get("data") is not None:
                        raw = bytes(doc["data"])
                        self._fallback_store[key] = raw
                        await self._cache_set(key, raw)
                        return raw
                except Exception as exc:
                    logger.warning("[StrandsMongoStorage] Mongo read fallback for %s: %s", key, exc)

        return self._fallback_store.get(key)

    async def delete(self, key: str) -> None:
        """Complete pending saves before deleting the same key."""
        if not isinstance(key, str) or not key:
            return
        await self.flush_background_writes()
        self._fallback_store.pop(key, None)
        await self._cache_delete(key)
        if self._use_sync_mongo():
            await asyncio.to_thread(self._sync_delete_doc, key)
        else:
            coll = await self._get_collection()
            if coll is not None:
                await coll.delete_one({"key": key})

    async def purge_session(self, session_id: str) -> None:
        """Delete snapshots and the SDK context archive even with a cold or partial index."""
        if not re.fullmatch(r"[a-zA-Z0-9_-]+", session_id):
            raise ValueError("Invalid scoped session ID")
        await self.flush_background_writes()
        coll = await self._get_collection()
        redis = self._get_redis()
        if coll is None or redis is None:
            raise StorageError("Session storage unavailable during deletion")
        for prefix in (f"session/{session_id}/", f"context/{session_id}/"):
            # Include Redis-only writes after a Mongo outage and unindexed archive data.
            async for key in redis.scan_iter(match=self._redis_key(prefix) + "*", count=500):
                await redis.delete(key)
            await coll.delete_many({"key": {"$regex": "^" + re.escape(prefix)}})
            for key in list(self._fallback_store):
                if key.startswith(prefix):
                    self._fallback_store.pop(key)
        await redis.delete(self._redis_index_key(f"session/{session_id}"))

    async def list(self, query: str = "") -> List[str]:
        """Lists snapshot keys from Redis index first (~1ms), falling back to MongoDB on cold miss."""
        prefix = str(query or "")
        keys: set[str] = {k for k in self._fallback_store.keys() if k.startswith(prefix)}
        session_prefix = self._extract_session_prefix(prefix)
        indexed = await self._index_list(session_prefix)
        if indexed is not None:
            keys.update(k for k in indexed if k.startswith(prefix))
            return sorted(keys)

        db_keys: List[str] = []
        if self._use_sync_mongo():
            try:
                listed = await asyncio.to_thread(self._sync_list_keys, prefix)
                if isinstance(listed, list):
                    db_keys.extend(listed)
            except Exception as exc:
                logger.warning("[StrandsMongoStorage] Sync Mongo list fallback for %s: %s", prefix, exc)
        else:
            coll = await self._get_collection()
            if coll is not None:
                try:
                    filt = {"key": {"$regex": f"^{re.escape(prefix)}"}} if prefix else {}
                    cursor = coll.find(filt, {"key": 1})
                    async for doc in cursor:
                        k = doc.get("key")
                        if isinstance(k, str) and k.startswith(prefix):
                            db_keys.append(k)
                except Exception as exc:
                    logger.warning("[StrandsMongoStorage] Mongo list fallback for %s: %s", prefix, exc)
        if db_keys:
            keys.update(db_keys)
            await self._index_seed(session_prefix, db_keys)
        return sorted(keys)

    async def has_session_snapshots(self, session_id: str) -> bool:
        """Returns True if any Strands snapshot exists for this scoped session."""
        keys = await self.list(f"session/{session_id}/")
        return bool(keys)

    async def search(self, query: str) -> List[StorageSearchResult]:
        """Performs keyword search across stored snapshot keys via Strands strategy."""
        return await KeywordSearchStrategy().search(self, query)
