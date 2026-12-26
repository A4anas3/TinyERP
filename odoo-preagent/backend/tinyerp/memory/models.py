"""
MongoDB Beanie Document Models for tinyerp Multi-User Memory Management Module.
Implements:
1. AgentMemoryDocument (stores SOUL.md, MEMORY.md, USER.md as Markdown documents)
2. AgentSessionDocument (session metadata and rolling summaries)
3. AgentSessionMessageDocument (paginated session messages and streaming chunk buffers)
4. MemoryPersistenceFailureDocument (Dead-Letter Queue for failed persistence events)
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
from beanie import Document, Indexed, init_beanie
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import Field
from pymongo import IndexModel
import uuid


class AgentMemoryDocument(Document):
    """
    Logical Markdown memory document stored in MongoDB.
    Represents one of:
    - 'soul': Global agent identity & rules, or agent-specific override.
    - 'long_term': Durable project facts, reusable lessons, and operational knowledge (MEMORY.md).
    - 'user': Stable user preferences, response style, and user-requested facts (USER.md).
    """
    tenant_id: Indexed(str)
    owner_id: Indexed(str)
    agent_id: Optional[str] = None
    memory_type: Indexed(str)              # "soul" | "long_term" | "user"
    content: str = ""                      # Markdown formatted content string
    version: int = 1                       # Monotonically increasing version counter
    character_limit: int = 2200            # Configured maximum character boundary
    is_deleted: bool = False               # Tombstone flag for clean asynchronous propagation
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "agent_memories"
        indexes = [
            [
                ("tenant_id", 1),
                ("owner_id", 1),
                ("agent_id", 1),
                ("memory_type", 1),
            ],
            [("tenant_id", 1), ("owner_id", 1)],
            [("memory_type", 1)],
            [("updated_at", -1)],
        ]


class AgentSessionDocument(Document):
    """
    Persistent conversational session record.
    Tracks session lifecycle, ownership, and compact summaries separate from durable long-term memory.
    """
    session_id: Indexed(str, unique=True)
    tenant_id: Indexed(str)
    owner_id: Indexed(str)
    agent_id: Optional[str] = None
    title: str = "New Session"
    summary: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "agent_sessions"
        indexes = [
            "session_id",
            [("tenant_id", 1), ("owner_id", 1)],
            [("created_at", -1)],
            [("updated_at", -1)],
        ]


class AgentSessionMessageDocument(Document):
    """
    Individual message turn within a session.
    Supports user, assistant, system, and tool roles with streaming buffer support.
    """
    message_id: Indexed(str, unique=True)
    session_id: Indexed(str)
    tenant_id: Indexed(str)
    owner_id: Indexed(str)
    role: str                              # "user" | "assistant" | "system" | "tool"
    content: str = ""
    tool_calls: Optional[List[Dict[str, Any]]] = None
    tool_call_id: Optional[str] = None
    status: str = "completed"              # "completed" | "streaming" | "interrupted" | "failed"
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "agent_session_messages"
        indexes = [
            "message_id",
            "session_id",
            [("session_id", 1), ("created_at", 1)],
            [("tenant_id", 1), ("owner_id", 1)],
            IndexModel(
                [("tenant_id", 1), ("metadata.feedback.updated_at", -1), ("_id", -1)],
                name="chat_feedback_review",
                partialFilterExpression={"role": "assistant", "metadata.feedback.vote": {"$exists": True}},
            ),
        ]


class MemoryPersistenceFailureDocument(Document):
    """
    Dead-Letter Queue (DLQ) document for persistence events that failed after max retries.
    Enables manual investigation, forensic audit, and offline replay.
    """
    failure_id: Indexed(str, unique=True)
    event_id: str
    stream_id: str
    tenant_id: str
    owner_id: str
    agent_id: Optional[str] = None
    memory_type: str
    version: int
    payload: Dict[str, Any] = Field(default_factory=dict)
    error: str = ""
    retry_count: int = 0
    resolved: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "agent_memory_failures"
        indexes = [
            "failure_id",
            "event_id",
            [("tenant_id", 1), ("owner_id", 1)],
            [("resolved", 1)],
            [("created_at", -1)],
        ]


class AgentUserArtifactDocument(Document):
    """
    Indexed per-user library of uploaded chat images and generated PDFs.
    Linked strictly to owner_id + session_id (no public links, read-only user library).
    """
    artifact_id: Indexed(str, unique=True)
    owner_id: Indexed(str)
    tenant_id: Indexed(str) = "default"
    session_id: Indexed(str)
    run_id: Optional[str] = None
    kind: Indexed(str)                     # "image" | "pdf"
    name: str
    url: str
    mime_type: str = "application/octet-stream"
    size_bytes: int = 0
    width: Optional[int] = None
    height: Optional[int] = None
    pages: Optional[int] = None
    provider: Optional[str] = None         # "oracle" | "gcp" | "local"
    bucket: Optional[str] = None
    object_key: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "agent_user_artifacts"
        indexes = [
            "artifact_id",
            [("owner_id", 1), ("kind", 1), ("created_at", -1)],
            [("owner_id", 1), ("session_id", 1)],
            [("created_at", -1)],
        ]


class PlatformPdfDocument(Document):
    """
    Indexed catalog of admin-uploaded shared PDFs stored under OCI `public-pdfs/`.
    Admins upload/delete; authenticated users read via opaque `/runs/files/{file_id}` URLs.
    """
    file_id: Indexed(str, unique=True)
    title: str
    filename: str
    category: Indexed(str) = "general"
    description: str = ""
    mime_type: str = "application/pdf"
    size_bytes: int = 0
    pages: Optional[int] = None
    provider: str = "oracle"
    bucket: Optional[str] = None
    object_key: Indexed(str)
    uploaded_by: Indexed(str)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "platform_public_pdfs"
        indexes = [
            "file_id",
            [("category", 1), ("created_at", -1)],
            [("created_at", -1)],
        ]


async def init_memory_mongodb(database: AsyncIOMotorDatabase) -> None:
    """
    Initialize Beanie document models for the Memory System.
    """
    await init_beanie(
        database=database,
        document_models=[
            AgentMemoryDocument,
            AgentSessionDocument,
            AgentSessionMessageDocument,
            AgentUserArtifactDocument,
            PlatformPdfDocument,
            MemoryPersistenceFailureDocument,
        ],
    )


MEMORY_DOCUMENT_MODELS = [
    AgentMemoryDocument,
    AgentSessionDocument,
    AgentSessionMessageDocument,
    AgentUserArtifactDocument,
    PlatformPdfDocument,
    MemoryPersistenceFailureDocument,
]

__all__ = [
    "AgentMemoryDocument",
    "AgentSessionDocument",
    "AgentSessionMessageDocument",
    "AgentUserArtifactDocument",
    "PlatformPdfDocument",
    "MemoryPersistenceFailureDocument",
    "init_memory_mongodb",
    "MEMORY_DOCUMENT_MODELS",
]
