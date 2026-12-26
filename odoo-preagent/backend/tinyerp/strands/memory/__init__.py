"""AWS Strands Memory Package (Short-Term Session + Context Reduction + SOUL/Long-Term Memory)."""

from tinyerp.strands.memory.long_term_memory import (
    ERPCoreSoulMemoryStore,
    StrandsMemoryBundle,
    build_strands_long_term_memory_manager,
    compose_system_prompt_with_memory,
    extract_and_persist_post_run_memories,
    queue_post_run_memories,
    load_soul_and_user_memory,
    resolve_tenant_id,
)
from tinyerp.strands.memory.mongo_session_storage import MongoRedisSessionStorage
from tinyerp.strands.memory.session_memory import (
    build_scoped_session_id,
    build_strands_conversation_manager,
    build_strands_session_manager,
    resolve_session_storage_dir,
)

__all__ = [
    "MongoRedisSessionStorage",
    "ERPCoreSoulMemoryStore",
    "StrandsMemoryBundle",
    "build_scoped_session_id",
    "build_strands_conversation_manager",
    "build_strands_long_term_memory_manager",
    "build_strands_session_manager",
    "compose_system_prompt_with_memory",
    "extract_and_persist_post_run_memories",
    "queue_post_run_memories",
    "load_soul_and_user_memory",
    "resolve_session_storage_dir",
    "resolve_tenant_id",
]
