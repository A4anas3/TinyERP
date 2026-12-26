"""
MongoDB connection and Beanie ODM initializer for tinyerp Skill System.
"""

import os
import asyncio
import logging
from typing import Optional, List, Type
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from beanie import init_beanie, Document

# Monkey-patch AsyncIOMotorClient to support append_metadata for Beanie compatibility
if not hasattr(AsyncIOMotorClient, "_append_metadata_patched"):
    def _append_metadata(self, *args, **kwargs):
        if hasattr(self, "delegate") and hasattr(self.delegate, "append_metadata"):
            return self.delegate.append_metadata(*args, **kwargs)
        return None
    AsyncIOMotorClient.append_metadata = _append_metadata
    AsyncIOMotorClient._append_metadata_patched = True

from tinyerp.core.config.settings import settings
from tinyerp.skills.models import (
    SkillDefinitionDocument,
    SkillVersionDocument,
    SkillComponentDocument,
    SkillAuditLogDocument,
)

logger = logging.getLogger(__name__)

_mongo_client: Optional[AsyncIOMotorClient] = None
_db: Optional[AsyncIOMotorDatabase] = None
_initialized: bool = False

SKILL_DOCUMENT_MODELS: List[Type[Document]] = [
    SkillDefinitionDocument,
    SkillVersionDocument,
    SkillComponentDocument,
    SkillAuditLogDocument,
]


def _get_all_core_document_models() -> List[Type[Document]]:
    """Lazily loads all models for Skill, Memory, Knowledge Base, and Master Agent."""
    models: List[Type[Document]] = list(SKILL_DOCUMENT_MODELS)
    try:
        from tinyerp.memory.models import (
            AgentMemoryDocument,
            AgentSessionDocument,
            AgentSessionMessageDocument,
            AgentUserArtifactDocument,
            MemoryPersistenceFailureDocument,
        )
        models.extend([
            AgentMemoryDocument,
            AgentSessionDocument,
            AgentSessionMessageDocument,
            AgentUserArtifactDocument,
            MemoryPersistenceFailureDocument,
        ])
    except Exception as e:
        logger.debug(f"[SkillMongo] Could not load memory models: {e}")

    return models


async def init_skill_mongodb(database: Optional[AsyncIOMotorDatabase] = None) -> AsyncIOMotorDatabase:
    """
    Initializes Beanie ODM for Skill Management document models.
    Can reuse an existing Motor database or connect via MONGO_URI from settings.
    """
    global _mongo_client, _db, _initialized
    try:
        current_loop = asyncio.get_running_loop()
    except RuntimeError:
        current_loop = None

    if _initialized and _db is not None:
        if _mongo_client is not None:
            io_loop = getattr(_mongo_client, "get_io_loop", lambda: None)()
            if io_loop is not None and (io_loop.is_closed() or (current_loop and io_loop != current_loop)):
                _initialized = False
                _mongo_client = None
                _db = None
            else:
                return _db
        else:
            return _db

    if database is not None:
        _db = database
    else:
        uri = settings.mongo_uri or os.getenv("MONGO_URI")
        if not uri:
            raise RuntimeError("MONGO_URI environment variable is not configured.")
        _mongo_client = AsyncIOMotorClient(uri)
        db_name = settings.mongodb_db or os.getenv("MONGODB_DB", "tinyerp_ai")
        _db = _mongo_client[db_name]

    await init_beanie(
        database=_db,
        document_models=SKILL_DOCUMENT_MODELS,
    )
    _initialized = True
    logger.info("[SkillMongo] Successfully initialized Beanie for Skill collections.")
    return _db


async def init_memory_mongodb(database: Optional[AsyncIOMotorDatabase] = None) -> AsyncIOMotorDatabase:
    """Convenience alias for initializing memory models with Beanie."""
    global _mongo_client, _db, _initialized
    if database is not None:
        _db = database
    elif _db is None:
        uri = settings.mongo_uri or os.getenv("MONGO_URI")
        if not uri:
            raise RuntimeError("MONGO_URI environment variable is not configured.")
        _mongo_client = AsyncIOMotorClient(uri)
        db_name = settings.mongodb_db or os.getenv("MONGODB_DB", "tinyerp_ai")
        _db = _mongo_client[db_name]

    models = _get_all_core_document_models()
    await init_beanie(database=_db, document_models=models)
    _initialized = True
    return _db


async def init_tinyerp_mongodb(database: Optional[AsyncIOMotorDatabase] = None) -> AsyncIOMotorDatabase:
    """Convenience alias for initializing all tinyerp models (Skills, Memory, ERP) with Beanie."""
    return await init_memory_mongodb(database=database)


async def close_skill_mongodb() -> None:
    """Close the mongo client if opened by this module."""
    global _mongo_client, _initialized, _db
    if _mongo_client is not None:
        _mongo_client.close()
        _mongo_client = None
    _db = None
    _initialized = False


async def close_tinyerp_mongodb() -> None:
    """Convenience alias for closing MongoDB client."""
    await close_skill_mongodb()


# Public helpers & aliases
init_mongodb = init_tinyerp_mongodb
close_mongodb = close_tinyerp_mongodb
ALL_CORE_DOCUMENT_MODELS = SKILL_DOCUMENT_MODELS
