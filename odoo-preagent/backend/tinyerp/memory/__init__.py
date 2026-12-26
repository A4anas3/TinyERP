"""
tinyerp Memory Management Module.
Standalone, production-oriented, multi-user memory architecture inspired by Hermes Agent's
compact Markdown memory approach.

Key Guarantees:
1. No physical MEMORY.md or USER.md files on disk: Markdown stored securely in MongoDB.
2. Redis-first cache-aside: Sub-millisecond reads with automatic fallback to MongoDB.
3. Write-behind persistence: Atomic Redis cache update + Redis Streams queue.
4. Concurrency & Idempotency: Optimistic versioning prevents stale overwrite.
5. Strict isolation: Tenant and user security boundaries enforced on all operations.
6. Compaction: Deterministic and LLM-assisted Markdown compaction.
"""

from tinyerp.memory.manager import MemoryManager, memory_manager
from tinyerp.memory.models import (
    AgentMemoryDocument,
    AgentSessionDocument,
    AgentSessionMessageDocument,
    AgentUserArtifactDocument,
    MemoryPersistenceFailureDocument,
    MEMORY_DOCUMENT_MODELS,
    init_memory_mongodb,
)
from tinyerp.memory.schemas import (
    MemoryType,
    MemoryDocumentDTO,
    MemoryBundleDTO,
    PersistenceStatusDTO,
    CompactedMemoryDTO,
    CandidateFact,
    ExtractionResultDTO,
    SessionDTO,
    SessionMessageDTO,
)
from tinyerp.memory.security import (
    SecurityContext,
    MemoryAuthorizationError,
    MemoryValidationError,
    MemoryLimitExceededError,
    MemoryVersionConflictError,
    MemoryStorageError,
)
from tinyerp.memory.cache import MemoryCache, memory_cache
from tinyerp.memory.queue import MemoryWriteBehindQueue, write_behind_queue
from tinyerp.memory.worker import MemoryPersistenceWorker, persistence_worker
from tinyerp.memory.compaction import MemoryCompactor, compactor
from tinyerp.memory.extraction import MemoryExtractor, extractor
from tinyerp.memory.session import SessionHistoryManager, session_manager

__all__ = [
    "MemoryManager",
    "memory_manager",
    "SecurityContext",
    "AgentMemoryDocument",
    "AgentSessionDocument",
    "AgentSessionMessageDocument",
    "AgentUserArtifactDocument",
    "MemoryPersistenceFailureDocument",
    "MEMORY_DOCUMENT_MODELS",
    "init_memory_mongodb",
    "MemoryType",
    "MemoryDocumentDTO",
    "MemoryBundleDTO",
    "PersistenceStatusDTO",
    "CompactedMemoryDTO",
    "CandidateFact",
    "ExtractionResultDTO",
    "SessionDTO",
    "SessionMessageDTO",
    "MemoryAuthorizationError",
    "MemoryValidationError",
    "MemoryLimitExceededError",
    "MemoryVersionConflictError",
    "MemoryStorageError",
    "MemoryCache",
    "memory_cache",
    "MemoryWriteBehindQueue",
    "write_behind_queue",
    "MemoryPersistenceWorker",
    "persistence_worker",
    "MemoryCompactor",
    "compactor",
    "MemoryExtractor",
    "extractor",
    "SessionHistoryManager",
    "session_manager",
    "seed_default_soul",
]
