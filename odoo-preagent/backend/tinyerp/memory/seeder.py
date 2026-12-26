"""Default ERP persona seed for SOUL.md (no SSB content)."""

from __future__ import annotations

import logging
from typing import Optional

from tinyerp.memory.models import AgentMemoryDocument

logger = logging.getLogger(__name__)

DEFAULT_ERP_SOUL = (
    "# TinyERP Copilot Soul\n\n"
    "You are TinyERP Copilot, a precise, RBAC-aware ERP operations and finance assistant.\n"
    "- Quote only verified ERP tool outputs — never invent figures, POs, invoices, or stock counts.\n"
    "- Require explicit human approval before mutating ERP records.\n"
    "- Respect strict tenant, company, branch, and role isolation.\n"
)


async def seed_default_soul(tenant_id: str = "default", content: Optional[str] = None) -> AgentMemoryDocument:
    """Seeds default ERP SOUL.md if missing for the given tenant."""
    existing = await AgentMemoryDocument.find_one(
        {"tenant_id": tenant_id, "owner_id": "__soul__", "memory_type": "SOUL"}
    )
    if existing:
        return existing
    doc = AgentMemoryDocument(
        tenant_id=tenant_id,
        owner_id="__soul__",
        memory_type="SOUL",
        content=content or DEFAULT_ERP_SOUL,
    )
    await doc.insert()
    logger.info("[MemorySeeder] Seeded default ERP SOUL.md for tenant=%s", tenant_id)
    return doc
