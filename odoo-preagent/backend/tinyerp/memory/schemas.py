"""
Pydantic Schemas and DTOs for tinyerp Multi-User Memory Management Module.
"""

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class MemoryType(str, Enum):
    SOUL = "soul"
    LONG_TERM = "long_term"
    USER = "user"


class MemoryDocumentDTO(BaseModel):
    """Data transfer object for a single logical memory document."""
    tenant_id: str
    owner_id: str
    agent_id: Optional[str] = None
    memory_type: str
    content: str
    version: int
    character_limit: int
    updated_at: datetime
    source: str = "database"               # "cache" | "database" | "default"
    metadata: Dict[str, Any] = Field(default_factory=dict)

    @property
    def char_count(self) -> int:
        return len(self.content)

    @property
    def remaining_budget(self) -> int:
        return max(0, self.character_limit - len(self.content))


class MemoryBundleDTO(BaseModel):
    """
    Combined bundle consumed directly by orchestrators and prompt builders.
    Contains SOUL.md, MEMORY.md, and USER.md formatted into an elite prompt context.
    """
    soul: MemoryDocumentDTO
    long_term: MemoryDocumentDTO
    user: MemoryDocumentDTO
    compiled_prompt: str
    total_chars: int
    versions: Dict[str, int]

    @property
    def formatted_prompt(self) -> str:
        return self.compiled_prompt

    @property
    def long_term_memory(self) -> MemoryDocumentDTO:
        return self.long_term

    @property
    def user_memory(self) -> MemoryDocumentDTO:
        return self.user


class PersistenceStatusDTO(BaseModel):
    """Synchronization and queue lag metrics for a memory document."""
    tenant_id: str
    owner_id: str
    memory_type: str
    agent_id: Optional[str] = None
    cached_version: int
    persisted_version: int
    is_in_sync: bool
    pending_lag: int
    last_persisted_at: Optional[datetime] = None


class CompactedMemoryDTO(BaseModel):
    """Result of deterministic or LLM-assisted memory compaction."""
    compacted_markdown: str
    retained_facts: List[str] = Field(default_factory=list)
    merged_facts: List[str] = Field(default_factory=list)
    method: str = "deterministic"          # "deterministic" | "llm"
    original_chars: int
    final_chars: int


class CandidateFact(BaseModel):
    """Candidate memory extracted from conversation or completed task."""
    fact: str
    classification: str                    # "long_term" | "user" | "temporary" | "skip"
    confidence: float = 1.0
    reason: str = ""


class ExtractionResultDTO(BaseModel):
    """Outcome of classifying and appending candidate memories."""
    accepted_facts: List[Dict[str, Any]] = Field(default_factory=list)
    rejected_facts: List[Dict[str, Any]] = Field(default_factory=list)
    updated_long_term: Optional[MemoryDocumentDTO] = None
    updated_user: Optional[MemoryDocumentDTO] = None


class SessionMessageDTO(BaseModel):
    """DTO representing a message turn within a persistent session."""
    message_id: str
    session_id: str
    tenant_id: str
    owner_id: str
    role: str
    content: str
    tool_calls: Optional[List[Dict[str, Any]]] = None
    tool_call_id: Optional[str] = None
    status: str = "completed"
    created_at: datetime
    updated_at: datetime
    metadata: Dict[str, Any] = Field(default_factory=dict)


class SessionDTO(BaseModel):
    """DTO representing a persistent chat session."""
    session_id: str
    tenant_id: str
    owner_id: str
    agent_id: Optional[str] = None
    title: str
    summary: Optional[str] = None
    message_count: int = 0
    created_at: datetime
    updated_at: datetime
    metadata: Dict[str, Any] = Field(default_factory=dict)
