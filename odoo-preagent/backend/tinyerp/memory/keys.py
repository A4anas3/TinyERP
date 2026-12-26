"""
Redis Key Generator and Identifier Sanitizer for tinyerp Memory System.
Ensures namespace isolation, collision prevention, and predictable key structures.
"""

import re
from typing import Optional
from urllib.parse import quote
from tinyerp.memory.security import MemoryValidationError

KEY_PREFIX = "memory:v1"
IDENTIFIER_REGEX = re.compile(r"^[a-zA-Z0-9_\-\.@]+$")


def sanitize_identifier(value: str, name: str = "identifier") -> str:
    """Validate that key components do not contain colons, whitespace, or invalid characters."""
    if not value or not isinstance(value, str):
        raise MemoryValidationError(f"Invalid {name}: must be a non-empty string.")
    cleaned = value.strip()
    if not IDENTIFIER_REGEX.match(cleaned):
        raise MemoryValidationError(
            f"Invalid characters in {name} '{value}'. Allowed: alphanumeric, dashes, dots, underscores, '@'."
        )
    return cleaned


def soul_key(agent_id: Optional[str] = None) -> str:
    """Key for SOUL.md: global or agent-specific override."""
    if agent_id:
        clean_agent = sanitize_identifier(agent_id, "agent_id")
        return f"{KEY_PREFIX}:agent:{clean_agent}:soul"
    return f"{KEY_PREFIX}:global:soul"


def memory_doc_key(tenant_id: str, owner_id: str, memory_type: str, agent_id: Optional[str] = None) -> str:
    """Generate canonical Redis key for a memory document."""
    if memory_type == "soul":
        return soul_key(agent_id)
    clean_tenant = sanitize_identifier(tenant_id, "tenant_id")
    clean_owner = sanitize_identifier(owner_id, "owner_id")
    clean_type = sanitize_identifier(memory_type, "memory_type")
    return f"{KEY_PREFIX}:tenant:{clean_tenant}:user:{clean_owner}:{clean_type}"


def tombstone_key(tenant_id: str, owner_id: str, memory_type: str, agent_id: Optional[str] = None) -> str:
    """Generate Redis key for deletion tombstone."""
    base = memory_doc_key(tenant_id, owner_id, memory_type, agent_id)
    return f"{base}:tombstone"


def session_scope_key(tenant_id: str, owner_id: str, session_id: str) -> str:
    """Encode each component separately so separators in IDs cannot alias another chat."""
    parts = (tenant_id, owner_id, session_id)
    if not all(isinstance(part, str) and part.strip() for part in parts):
        raise MemoryValidationError("Missing session identity.")
    return "memory:v2:chat:" + ":".join(quote(part, safe="") for part in parts)


def session_meta_key(tenant_id: str, owner_id: str, session_id: str) -> str:
    return session_scope_key(tenant_id, owner_id, session_id) + ":meta"


def session_messages_key(tenant_id: str, owner_id: str, session_id: str) -> str:
    return session_scope_key(tenant_id, owner_id, session_id) + ":messages"


def session_summary_key(tenant_id: str, owner_id: str, session_id: str) -> str:
    return session_scope_key(tenant_id, owner_id, session_id) + ":summary"


def session_transcript_key(tenant_id: str, owner_id: str, session_id: str) -> str:
    return session_scope_key(tenant_id, owner_id, session_id) + ":transcript"
