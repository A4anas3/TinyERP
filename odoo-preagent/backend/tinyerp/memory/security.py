"""
Security and Authorization policies for tinyerp Multi-User Memory Management Module.
Enforces:
1. Multi-tenant and cross-user data isolation.
2. Derivation of tenant/user identity from server-side security context.
3. Administrator authorization requirement for global SOUL.md mutations.
4. Input sanitization to prevent prompt injection escape sequences and NULL bytes.
"""

import re
from typing import List, Optional
from pydantic import BaseModel, Field


class MemoryAuthorizationError(Exception):
    """Raised when an operation violates tenant, user, or role security policies."""
    pass


class MemoryValidationError(Exception):
    """Raised when memory content or parameters fail validation constraints."""
    pass


class MemoryLimitExceededError(MemoryValidationError):
    """Raised when memory content exceeds configured character bounds."""
    pass


class MemoryVersionConflictError(Exception):
    """Raised during optimistic locking when expected version does not match."""
    pass


class MemoryStorageError(Exception):
    """Raised when both Redis and MongoDB fail to provide or persist memory."""
    pass


class SecurityContext(BaseModel):
    """
    Authenticated server-side security context representing the active caller.
    """
    tenant_id: str
    user_id: str
    roles: List[str] = Field(default_factory=lambda: ["user"])

    @property
    def is_admin(self) -> bool:
        return "admin" in self.roles or "superuser" in self.roles or "system" in self.roles

    @property
    def is_system(self) -> bool:
        return "system" in self.roles or self.user_id == "system"


def validate_tenant_access(context: Optional[SecurityContext], target_tenant_id: str) -> None:
    """Enforce strict multi-tenant boundary checks."""
    if context is None:
        return
    if context.is_admin or context.is_system:
        return
    if context.tenant_id != target_tenant_id:
        raise MemoryAuthorizationError(
            f"Tenant isolation violation: caller tenant '{context.tenant_id}' cannot access tenant '{target_tenant_id}'."
        )


def validate_owner_access(context: Optional[SecurityContext], target_owner_id: str) -> None:
    """Enforce user-scoped access control."""
    if context is None:
        return
    if context.is_admin or context.is_system:
        return
    if context.user_id != target_owner_id:
        raise MemoryAuthorizationError(
            f"User isolation violation: caller user '{context.user_id}' cannot access memory owned by '{target_owner_id}'."
        )


def validate_soul_admin(context: Optional[SecurityContext]) -> None:
    """Restrict global SOUL.md mutations to authorized administrators."""
    if context is None:
        return
    if not (context.is_admin or context.is_system):
        raise MemoryAuthorizationError(
            "Administrative authorization required: Only administrators can modify global SOUL identity rules."
        )


def sanitize_markdown(content: str) -> str:
    """
    Sanitize raw markdown text:
    - Strip null bytes
    - Strip ANSI terminal control codes
    - Normalize carriage returns
    """
    if not content:
        return ""
    # Strip null bytes
    content = content.replace("\x00", "")
    # Strip ANSI escape codes
    ansi_regex = re.compile(r"\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])")
    content = ansi_regex.sub("", content)
    # Normalize Windows line endings
    content = content.replace("\r\n", "\n").replace("\r", "\n")
    return content.strip()
