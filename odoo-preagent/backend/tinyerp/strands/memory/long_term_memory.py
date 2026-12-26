"""
SOUL + Long-Term Memory Bridge for AWS Strands (`tinyerp_Strands`).
Combines:
1. Shared TinyERP Copilot SOUL.md (operating identity, 15 OLQs, guardrails) with disk fallback.
2. Scoped Candidate Long-Term Memory (MEMORY.md & USER.md) stored via `tinyerp.memory.manager`.
3. Native `strands.memory.MemoryStore` + `strands.memory.MemoryManager` (`search_memory` / `add_memory`).
4. Post-run candidate fact extraction back into durable MEMORY.md / USER.md.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

from strands.memory import MemoryEntry, MemoryManager as StrandsMemoryManager

from security.tenant import resolve_tenant_id as resolve_tenant_id
from tinyerp.strands.config.settings import StrandsEngineSettings, get_strands_settings

logger = logging.getLogger(__name__)

_SOUL_DISK_FALLBACK = Path(__file__).resolve().parents[2] / "tinyerp" / "memory" / "SOUL.md"


def _read_disk_soul() -> str:
    if _SOUL_DISK_FALLBACK.exists():
        try:
            return _SOUL_DISK_FALLBACK.read_text(encoding="utf-8").strip()
        except Exception as exc:
            logger.debug("[StrandsMemory] Disk SOUL.md read failed: %s", exc)
    return ""


@dataclass
class StrandsMemoryBundle:
    """Loaded SOUL + Long-Term Memory payload for one authenticated candidate run."""

    tenant_id: str
    user_id: str
    soul_text: str = ""
    long_term_text: str = ""
    user_text: str = ""
    compiled_prompt: str = ""
    versions: Dict[str, int] = field(default_factory=lambda: {"soul": 0, "long_term": 0, "user": 0})
    source: str = "none"
    saved_facts: set[str] = field(default_factory=set, repr=False)

    @property
    def has_soul(self) -> bool:
        return bool(self.soul_text.strip())


async def load_soul_and_user_memory(
    *,
    tenant_id: str,
    user_id: str,
    agent_id: Optional[str] = None,
    settings: Optional[StrandsEngineSettings] = None,
) -> StrandsMemoryBundle:
    """
    Loads global SOUL.md + scoped candidate MEMORY.md and USER.md via tinyerp's MemoryManager.
    Falls back gracefully to on-disk `SOUL.md` when Redis/Mongo are unavailable.
    """
    cfg = settings or get_strands_settings()
    if not cfg.memory.enable_soul_memory and not cfg.memory.enable_long_term_memory:
        return StrandsMemoryBundle(tenant_id=tenant_id, user_id=user_id)

    bundle = StrandsMemoryBundle(tenant_id=tenant_id, user_id=user_id)
    try:
        from tinyerp.memory.manager import memory_manager as core_memory_manager
        from tinyerp.memory.security import SecurityContext

        sec_ctx = SecurityContext(tenant_id=tenant_id, user_id=user_id, roles=["user"])
        if cfg.memory.enable_long_term_memory:
            dto = await core_memory_manager.get_memory_bundle(
                tenant_id=tenant_id,
                owner_id=user_id,
                agent_id=agent_id,
                context=sec_ctx,
            )
            bundle.soul_text = (dto.soul.content or "").strip() if cfg.memory.enable_soul_memory else ""
            bundle.long_term_text = (dto.long_term.content or "").strip()
            bundle.user_text = (dto.user.content or "").strip()
            bundle.versions = dict(dto.versions or {"soul": 1, "long_term": 1, "user": 1})
            bundle.source = "memory_manager"
        elif cfg.memory.enable_soul_memory:
            soul_dto = await core_memory_manager.get_soul(agent_id=agent_id, context=sec_ctx)
            bundle.soul_text = (soul_dto.content or "").strip()
            bundle.versions["soul"] = int(soul_dto.version or 1)
            bundle.source = "memory_manager_soul"
    except Exception as exc:
        logger.debug("[StrandsMemory] Core memory_manager unavailable (%s); falling back to SOUL.md", exc)

    if cfg.memory.enable_soul_memory and not bundle.soul_text:
        disk_soul = _read_disk_soul()
        if disk_soul:
            bundle.soul_text = disk_soul
            bundle.versions["soul"] = max(1, bundle.versions.get("soul", 0))
            bundle.source = "disk_soul_fallback"

    sections: List[str] = []
    if bundle.soul_text:
        sections.append(f"### Global Operating Identity & 15 OLQs (SOUL.md)\n{bundle.soul_text}")
    # Strands retrieves observations from MEMORY.md on demand.
    if bundle.user_text:
        sections.append(f"### Candidate Profile & Preferences (USER.md)\n{bundle.user_text}")
    compiled = "\n\n".join(sections).strip()
    max_chars = max(500, int(cfg.memory.max_injected_memory_chars or 4500))
    if len(compiled) > max_chars:
        compiled = compiled[: max_chars - 3].rstrip() + "..."
    bundle.compiled_prompt = compiled
    return bundle


def compose_system_prompt_with_memory(base_prompt: str, memory_bundle: Optional[StrandsMemoryBundle]) -> str:
    """Appends SOUL & scoped candidate long-term memory block to an agent system prompt."""
    base = (base_prompt or "").strip()
    if memory_bundle is None or not memory_bundle.compiled_prompt:
        return base
    return (
        f"{base}\n\n"
        "[SOUL & LONG-TERM CANDIDATE MEMORY CONTEXT]:\n"
        f"{memory_bundle.compiled_prompt}"
    ).strip()


_COMMON_TERMS = frozenset(
    "the is am are an as it in on for at to of from or and my me can you your "
    "how what who why do did does have has help please tell about with that this".split()
)


def _terms(text: str) -> set[str]:
    return set(re.findall(r"[^\W_]{2,}", (text or "").casefold())) - _COMMON_TERMS


def _fact_key(fact: str) -> str:
    return " ".join(fact.casefold().strip(" -.?!").split())


def _chunk_markdown_sections(text: str, category: str) -> List[Dict[str, str]]:
    """Splits a Markdown document into searchable section/bullet entries."""
    cleaned = (text or "").strip()
    if not cleaned:
        return []
    blocks = [b.strip() for b in re.split(r"\n{2,}|(?=^#{1,3}\s)|(?=^[-*•]\s)", cleaned, flags=re.MULTILINE) if b.strip()]
    entries: List[Dict[str, str]] = []
    for block in blocks:
        if len(block) <= 600:
            entries.append({"content": block, "category": category})
        else:
            for line in block.splitlines():
                line_s = line.strip()
                if line_s:
                    entries.append({"content": line_s[:600], "category": category})
    return entries


class ERPCoreSoulMemoryStore:
    """
    Strands `MemoryStore` implementation backed by `tinyerp.memory.manager` (`MEMORY.md`, `USER.md`, `SOUL.md`).
    Strictly isolated per `(tenant_id, user_id)` via `SecurityContext`.
    """

    name = "tinyerp_soul_long_term_memory"
    description = (
        "Long-term ERP context memory (MEMORY.md), user preferences (USER.md), "
        "and TinyERP Copilot operating identity (SOUL.md)."
    )
    writable = True
    extraction = None

    def __init__(
        self,
        *,
        tenant_id: str,
        user_id: str,
        preloaded_bundle: Optional[StrandsMemoryBundle] = None,
        max_search_results: int = 5,
        settings: Optional[StrandsEngineSettings] = None,
    ) -> None:
        self.tenant_id = tenant_id
        self.user_id = user_id
        self._bundle = preloaded_bundle
        self.max_search_results = max(1, int(max_search_results))
        self._settings = settings or get_strands_settings()

    async def _get_fresh_bundle(self) -> StrandsMemoryBundle:
        if self._bundle is not None:
            return self._bundle
        self._bundle = await load_soul_and_user_memory(
            tenant_id=self.tenant_id,
            user_id=self.user_id,
            settings=self._settings,
        )
        return self._bundle

    async def search(self, query: str, options: Any = None) -> List[MemoryEntry]:
        """Searches SOUL.md, MEMORY.md, and USER.md scoped to the authenticated user."""
        bundle = await self._get_fresh_bundle()
        requested = (options or {}).get("max_search_results")
        limit = min(self.max_search_results, requested or self.max_search_results)

        candidates: List[Dict[str, str]] = []
        candidates.extend(_chunk_markdown_sections(bundle.user_text, "user_profile"))
        candidates.extend(_chunk_markdown_sections(bundle.long_term_text, "long_term_memory"))
        candidates.extend(_chunk_markdown_sections(bundle.soul_text, "soul_identity"))
        if not candidates:
            return []

        tokens = _terms(query)
        if not tokens:
            return []

        # Skip entries already present in the static prompt. Keep the SDK's
        # default escaped memory formatting and per-invocation retrieval.
        included = bundle.compiled_prompt if self._settings.memory.inject_memory_prompt else ""
        ranked = []
        seen = set()
        for item in candidates:
            text = item["content"]
            if text in included or text.casefold() in seen:
                continue
            seen.add(text.casefold())
            hits = len(tokens & _terms(text))
            if hits:
                ranked.append((hits, item))
        matched = [item for _, item in sorted(ranked, key=lambda pair: -pair[0])]

        return [
            MemoryEntry(
                content=item["content"],
                store_name=self.name,
                metadata={
                    "category": item["category"],
                    "tenant_id": self.tenant_id,
                    "user_id": self.user_id,
                },
            )
            for item in matched[:limit]
        ]

    async def add(self, content: str, metadata: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """Persists durable candidate facts/preferences to scoped MEMORY.md / USER.md."""
        text = (content or "").strip()
        if not text:
            return {"status": "skipped", "reason": "empty_content"}

        try:
            from tinyerp.memory.manager import memory_manager as core_memory_manager
            from tinyerp.memory.security import SecurityContext

            sec_ctx = SecurityContext(tenant_id=self.tenant_id, user_id=self.user_id, roles=["user"])
            result = await core_memory_manager.extract_and_update_memories(
                tenant_id=self.tenant_id,
                owner_id=self.user_id,
                candidate_facts=[text[:500]],
                context=sec_ctx,
            )
            # Reuse the versioned documents returned by the write. No second bundle read.
            bundle = await self._get_fresh_bundle()
            for category, attr in (("long_term", "long_term_text"), ("user", "user_text")):
                updated = getattr(result, "updated_" + category, None)
                if updated is not None:
                    setattr(bundle, attr, updated.content)
                    bundle.versions[category] = updated.version
            if getattr(result, "accepted_facts", None):
                bundle.saved_facts.add(_fact_key(text[:500]))
            return {
                "status": "saved",
                "accepted_facts": list(getattr(result, "accepted_facts", []) or []),
                "rejected_facts": list(getattr(result, "rejected_facts", []) or []),
            }
        except Exception as exc:
            logger.warning("[StrandsMemory] Store add skipped (%s)", exc)
            return {"status": "unavailable", "error": str(exc)}


def build_strands_long_term_memory_manager(
    *,
    tenant_id: str,
    user_id: str,
    preloaded_bundle: Optional[StrandsMemoryBundle] = None,
    settings: Optional[StrandsEngineSettings] = None,
) -> Optional[StrandsMemoryManager]:
    """
    Wraps `ERPCoreSoulMemoryStore` inside Strands' built-in `MemoryManager` plugin
    (providing `search_memory`, `add_memory`, and native `<memory>` context injection).
    """
    cfg = settings or get_strands_settings()
    if not cfg.memory.enable_soul_memory and not cfg.memory.enable_long_term_memory:
        return None
    store = ERPCoreSoulMemoryStore(
        tenant_id=tenant_id,
        user_id=user_id,
        preloaded_bundle=preloaded_bundle,
        max_search_results=int(cfg.memory.memory_max_search_results or 5),
        settings=cfg,
    )
    return StrandsMemoryManager(
        stores=[store],
        search_tool_config=True,
        add_tool_config=bool(cfg.memory.enable_long_term_memory),
        injection={"max_entries": store.max_search_results},
    )


def _memory_candidates(prompt: str, saved_facts: Optional[set[str]]) -> List[str]:
    seen = set(saved_facts or ())
    candidate_facts = []
    for sentence in re.split(r"[\r\n]+|(?<=[.!?])\s+", prompt or ""):
        fact = sentence.strip()[:500]
        key = _fact_key(fact)
        if key and key not in seen:
            candidate_facts.append(fact)
            seen.add(key)
        if len(candidate_facts) >= 10:
            break
    return candidate_facts


async def persist_memory_candidates(tenant_id: str, user_id: str, candidate_facts: List[str]):
    """Worker exceptions propagate so the existing consumer can retry."""
    from tinyerp.memory.manager import memory_manager as core_memory_manager
    from tinyerp.memory.security import SecurityContext

    sec_ctx = SecurityContext(tenant_id=tenant_id, user_id=user_id, roles=["user"])
    res = await core_memory_manager.extract_and_update_memories(
        tenant_id=tenant_id,
        owner_id=user_id,
        candidate_facts=candidate_facts,
        context=sec_ctx,
    )
    return {
        "status": "ok",
        "accepted": len(getattr(res, "accepted_facts", []) or []),
        "rejected": len(getattr(res, "rejected_facts", []) or []),
    }


async def queue_post_run_memories(*, tenant_id, user_id, conversation_id, run_id, prompt, settings, saved_facts):
    from tinyerp.core.persistence.queue import chat_history_queue

    if not settings.memory.enable_long_term_memory or not settings.memory.enable_post_run_extraction:
        return {"status": "disabled"}
    facts = _memory_candidates(prompt, saved_facts)
    if not facts:
        return {"status": "no_candidates"}
    await chat_history_queue.enqueue(
        "strands_memory",
        {"tenant_id": tenant_id, "user_id": user_id, "conversation_id": conversation_id,
         "candidate_facts": facts},
        job_id=f"memory:{run_id}",
    )
    return {"status": "queued"}


async def extract_and_persist_post_run_memories(
    *,
    tenant_id: str,
    user_id: str,
    prompt: str,
    settings: Optional[StrandsEngineSettings] = None,
    saved_facts: Optional[set[str]] = None,
) -> Dict[str, Any]:
    """Extracts durable candidate facts/preferences from the user's prompt into MEMORY.md / USER.md."""
    cfg = settings or get_strands_settings()
    if not cfg.memory.enable_long_term_memory or not cfg.memory.enable_post_run_extraction:
        return {"status": "disabled"}

    candidate_facts = _memory_candidates(prompt, saved_facts)
    if not candidate_facts:
        return {"status": "no_candidates"}

    try:
        return await persist_memory_candidates(tenant_id, user_id, candidate_facts)
    except Exception as exc:
        logger.warning("[StrandsMemory] Post-run memory extraction skipped: %s", exc)
        return {"status": "skipped", "error": str(exc)}
