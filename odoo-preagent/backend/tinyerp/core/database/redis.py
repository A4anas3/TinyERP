"""
Asynchronous Redis client and connection pool management for tinyerp Skill System.
Provides resilient connection pooling, timeout handling, and graceful degradation.
"""

import os
import asyncio
import logging
from typing import Optional
import redis.asyncio as aioredis
from redis.exceptions import ConnectionError as RedisConnectionError, TimeoutError as RedisTimeoutError
from tinyerp.core.config.settings import settings

logger = logging.getLogger(__name__)

_pool: Optional[aioredis.ConnectionPool] = None
REDIS_CONNECTION_ERRORS = (RedisConnectionError, RedisTimeoutError)


class RedisReconnectBackoff:
    """Space out failed Redis polls and log once per outage."""

    def __init__(self, logger: logging.Logger, worker_name: str):
        self._logger = logger
        self._worker_name = worker_name
        self._delay = 2
        self._disconnected = False

    async def wait(self, error: Exception) -> None:
        if not self._disconnected:
            self._logger.warning(
                "[%s] Redis unavailable (%s). Retrying with up to 30 seconds between attempts.",
                self._worker_name,
                type(error).__name__,
            )
            self._disconnected = True
        await asyncio.sleep(self._delay)
        self._delay = min(self._delay * 2, 30)

    def connected(self) -> None:
        if self._disconnected:
            self._logger.info("[%s] Redis connection restored.", self._worker_name)
            self._disconnected = False
        self._delay = 2


def get_redis_pool() -> aioredis.ConnectionPool:
    """Return shared asynchronous Redis connection pool."""
    global _pool
    try:
        current_loop = asyncio.get_running_loop()
    except RuntimeError:
        current_loop = None

    if _pool is not None:
        pool_loop = getattr(_pool, "_loop", None)
        if pool_loop is not None and (pool_loop.is_closed() or (current_loop and pool_loop != current_loop)):
            _pool = None

    if _pool is None:
        redis_uri = settings.redis_uri or os.getenv("REDIS_URI", "redis://localhost:6379")
        max_conn = int(os.getenv("REDIS_MAX_CONNECTIONS", "20"))
        pool_cls = getattr(aioredis, "BlockingConnectionPool", aioredis.ConnectionPool)
        pool_kwargs = dict(
            decode_responses=True,
            socket_timeout=settings.cache.redis_timeout_seconds,
            socket_connect_timeout=settings.cache.redis_timeout_seconds,
            max_connections=max_conn,
            retry_on_timeout=True,
        )
        if pool_cls is not aioredis.ConnectionPool:
            pool_kwargs["timeout"] = settings.cache.redis_timeout_seconds
        _pool = pool_cls.from_url(redis_uri, **pool_kwargs)
        logger.info(
            "[RedisPool] Created shared async Redis pool (max_connections=%s) for tinyerp.", max_conn
        )
    return _pool


def get_redis_client() -> aioredis.Redis:
    """Return an async Redis client backed by the shared connection pool."""
    return aioredis.Redis(connection_pool=get_redis_pool())


async def check_redis_health() -> bool:
    """Quick non-blocking health check for Redis."""
    try:
        r = get_redis_client()
        return bool(await r.ping())
    except Exception as e:
        logger.warning(f"[RedisHealth] Redis is unavailable: {e}")
        return False


async def close_redis_pool() -> None:
    """Cleanly close connection pool on application shutdown."""
    global _pool
    if _pool is not None:
        await _pool.disconnect()
        _pool = None
        logger.info("[RedisPool] Disconnected shared async Redis pool.")
