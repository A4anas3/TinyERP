"""
Database package for tinyerp Skill Management System.
"""

from tinyerp.core.database.mongodb import (
    init_skill_mongodb,
    init_memory_mongodb,
    init_tinyerp_mongodb,
    init_mongodb,
    close_skill_mongodb,
    close_tinyerp_mongodb,
    close_mongodb,
    ALL_CORE_DOCUMENT_MODELS,
)
from tinyerp.core.database.redis import (
    get_redis_pool,
    get_redis_client,
    check_redis_health,
    close_redis_pool,
)

__all__ = [
    "init_skill_mongodb",
    "init_memory_mongodb",
    "init_tinyerp_mongodb",
    "init_mongodb",
    "close_skill_mongodb",
    "close_tinyerp_mongodb",
    "close_mongodb",
    "ALL_CORE_DOCUMENT_MODELS",
    "get_redis_pool",
    "get_redis_client",
    "check_redis_health",
    "close_redis_pool",
]

