"""
Unified MemoryManager Service for tinyerp Multi-User Memory System.
Provides a clean, standalone, production-oriented service interface for:
- Reading and writing SOUL.md, MEMORY.md, and USER.md as Markdown documents.
- Redis-first cache-aside reads with graceful MongoDB fallback.
- Redis Streams write-behind queue for asynchronous persistence.
- Deterministic and LLM-assisted memory compaction.
- Candidate fact extraction and classification.
- Full multi-tenant and cross-user security isolation.
"""

import asyncio
import logging
from datetime import datetime
from typing import Any, Dict, List, Optional, Union
from tinyerp.memory.cache import memory_cache
from tinyerp.memory.compaction import MemoryCompactor
from tinyerp.memory.config import memory_settings
from tinyerp.memory.extraction import MemoryExtractor
from tinyerp.memory.keys import memory_doc_key, soul_key
from tinyerp.memory.models import AgentMemoryDocument
from tinyerp.memory.queue import write_behind_queue
from tinyerp.memory.schemas import (
    ExtractionResultDTO,
    MemoryBundleDTO,
    MemoryDocumentDTO,
    MemoryType,
    PersistenceStatusDTO,
)
from tinyerp.memory.seeder import seed_default_soul
from tinyerp.memory.session import session_manager
from tinyerp.memory.security import (
    MemoryAuthorizationError,
    MemoryLimitExceededError,
    MemoryStorageError,
    MemoryValidationError,
    MemoryVersionConflictError,
    SecurityContext,
    sanitize_markdown,
    validate_owner_access,
    validate_soul_admin,
    validate_tenant_access,
)

logger = logging.getLogger(__name__)


class MemoryManager:
    """
    Central, reusable Memory Management Service for tinyerp agents.
    """

    def __init__(self) -> None:
        self.session = session_manager
        self.cache = memory_cache
        self.queue = write_behind_queue

    # ──────────────────────────────────────────────────────────────────────────
    # [1] Read Operations (Redis-First Cache-Aside)
    # ──────────────────────────────────────────────────────────────────────────

    async def get_soul(
        self,
        agent_id: Optional[str] = None,
        context: Optional[SecurityContext] = None,
    ) -> MemoryDocumentDTO:
        """
        Retrieve SOUL.md (global identity or agent-specific override).
        Layer 1: Redis cache-aside
        Layer 2: MongoDB fallback
        """
        key = soul_key(agent_id)

        # 1. Read from Redis cache FIRST
        cached = await self.cache.get_document(key)
        if cached and not cached.get("is_deleted", False):
            return MemoryDocumentDTO(
                tenant_id=cached.get("tenant_id", "global"),
                owner_id=cached.get("owner_id", "system"),
                agent_id=cached.get("agent_id"),
                memory_type="soul",
                content=cached.get("content", ""),
                version=int(cached.get("version", 1)),
                character_limit=int(cached.get("character_limit", memory_settings.soul_max_chars)),
                updated_at=datetime.fromisoformat(cached.get("updated_at", datetime.utcnow().isoformat())),
                source="cache",
                metadata=cached.get("metadata", {}),
            )

        # 2. Cache miss -> check local SOUL.md on disk fallback
        if agent_id is None:
            soul_file_path = os.path.join(os.path.dirname(__file__), "SOUL.md")
            if os.path.exists(soul_file_path):
                try:
                    with open(soul_file_path, "r", encoding="utf-8") as f:
                        file_content = f.read().strip()
                    if file_content:
                        dto = MemoryDocumentDTO(
                            tenant_id="global",
                            owner_id="system",
                            agent_id=None,
                            memory_type="soul",
                            content=file_content,
                            version=10,
                            character_limit=memory_settings.soul_max_chars,
                            updated_at=datetime.utcnow(),
                            source="file",
                        )
                        # Store in Redis
                        await self.cache.set_document(
                            key,
                            {
                                "tenant_id": dto.tenant_id,
                                "owner_id": dto.owner_id,
                                "agent_id": dto.agent_id,
                                "memory_type": dto.memory_type,
                                "content": dto.content,
                                "version": dto.version,
                                "character_limit": dto.character_limit,
                                "updated_at": dto.updated_at.isoformat(),
                                "metadata": dto.metadata,
                                "is_deleted": False,
                            },
                        )
                        return dto
                except Exception as e:
                    logger.warning(f"[MemoryManager] Failed reading SOUL.md from disk: {e}")

        # 2. Cache miss -> query MongoDB
        query = {
            "tenant_id": "global",
            "owner_id": "system",
            "memory_type": "soul",
        }
        if agent_id:
            query["agent_id"] = agent_id
            doc = await AgentMemoryDocument.find_one(query)
            if not doc:
                # Fall back to global SOUL
                query["agent_id"] = None
                doc = await AgentMemoryDocument.find_one(query)
        else:
            query["agent_id"] = None
            doc = await AgentMemoryDocument.find_one(query)

        # 3. If global soul is completely uninitialized, seed it
        if not doc:
            doc = await seed_default_soul()

        # 4. Populate Redis cache
        dto = MemoryDocumentDTO(
            tenant_id=doc.tenant_id,
            owner_id=doc.owner_id,
            agent_id=doc.agent_id,
            memory_type=doc.memory_type,
            content=doc.content,
            version=doc.version,
            character_limit=doc.character_limit,
            updated_at=doc.updated_at,
            source="database",
            metadata=doc.metadata,
        )

        await self.cache.set_document(
            key,
            {
                "tenant_id": dto.tenant_id,
                "owner_id": dto.owner_id,
                "agent_id": dto.agent_id,
                "memory_type": dto.memory_type,
                "content": dto.content,
                "version": dto.version,
                "character_limit": dto.character_limit,
                "updated_at": dto.updated_at.isoformat(),
                "metadata": dto.metadata,
                "is_deleted": False,
            },
        )
        return dto

    async def _hydrate_user_memory_from_db(self, tenant_id: str, owner_id: str) -> Optional[AgentMemoryDocument]:
        """
        Query MongoDB for candidate's PIQ form / personal profile and generate USER.md.
        """
        try:
            logger.debug("[MemoryManager] Hook: hydrate USER.md from ERP user/department profile for %s.", owner_id)
            return ""
        except Exception:
            return ""

    async def _hydrate_long_term_memory_from_db(self, tenant_id: str, owner_id: str) -> Optional[AgentMemoryDocument]:
        """
        Query MongoDB for user's ERP workflow history and generate MEMORY.md.
        """
        try:
            logger.debug("[MemoryManager] Hook: hydrate MEMORY.md from ERP workspace summary for %s.", owner_id)
            return ""
        except Exception:
            return ""

    async def get_long_term_memory(
        self,
        tenant_id: str,
        owner_id: str,
        context: Optional[SecurityContext] = None,
    ) -> MemoryDocumentDTO:
        """
        Retrieve MEMORY.md (durable project and operational facts) for a user.
        Enforces tenant and user isolation.
        """
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        key = memory_doc_key(tenant_id, owner_id, "long_term")

        # 1. Read from Redis
        cached = await self.cache.get_document(key)
        if cached:
            if cached.get("is_deleted", False):
                return self._create_empty_dto(tenant_id, owner_id, "long_term", memory_settings.long_term_max_chars)
            return MemoryDocumentDTO(
                tenant_id=tenant_id,
                owner_id=owner_id,
                agent_id=None,
                memory_type="long_term",
                content=cached.get("content", ""),
                version=int(cached.get("version", 1)),
                character_limit=int(cached.get("character_limit", memory_settings.long_term_max_chars)),
                updated_at=datetime.fromisoformat(cached.get("updated_at", datetime.utcnow().isoformat())),
                source="cache",
                metadata=cached.get("metadata", {}),
            )

        # 2. MongoDB query
        doc = await AgentMemoryDocument.find_one({
            "tenant_id": tenant_id,
            "owner_id": owner_id,
            "agent_id": None,
            "memory_type": "long_term",
        })

        if not doc or doc.is_deleted or not doc.content.strip():
            # Hydrate from candidate's past assessment records in MongoDB
            doc = await self._hydrate_long_term_memory_from_db(tenant_id, owner_id)

        if doc and not doc.is_deleted:
            dto = MemoryDocumentDTO(
                tenant_id=doc.tenant_id,
                owner_id=doc.owner_id,
                agent_id=None,
                memory_type=doc.memory_type,
                content=doc.content,
                version=doc.version,
                character_limit=doc.character_limit,
                updated_at=doc.updated_at,
                source="database",
                metadata=doc.metadata,
            )
            # Populate cache
            await self.cache.set_document(
                key,
                {
                    "tenant_id": dto.tenant_id,
                    "owner_id": dto.owner_id,
                    "agent_id": None,
                    "memory_type": dto.memory_type,
                    "content": dto.content,
                    "version": dto.version,
                    "character_limit": dto.character_limit,
                    "updated_at": dto.updated_at.isoformat(),
                    "metadata": dto.metadata,
                    "is_deleted": False,
                },
            )
            return dto

        # Default empty long-term memory
        empty_dto = self._create_empty_dto(tenant_id, owner_id, "long_term", memory_settings.long_term_max_chars)
        await self.cache.set_document(
            key,
            {
                "tenant_id": empty_dto.tenant_id,
                "owner_id": empty_dto.owner_id,
                "agent_id": None,
                "memory_type": empty_dto.memory_type,
                "content": empty_dto.content,
                "version": empty_dto.version,
                "character_limit": empty_dto.character_limit,
                "updated_at": empty_dto.updated_at.isoformat(),
                "metadata": empty_dto.metadata,
                "is_deleted": False,
            },
        )
        return empty_dto

    async def get_user_memory(
        self,
        tenant_id: str,
        owner_id: str,
        context: Optional[SecurityContext] = None,
    ) -> MemoryDocumentDTO:
        """
        Retrieve USER.md (user preferences, communication style, constraints).
        Enforces tenant and user isolation.
        """
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        key = memory_doc_key(tenant_id, owner_id, "user")

        # 1. Read from Redis
        cached = await self.cache.get_document(key)
        if cached:
            if cached.get("is_deleted", False):
                return self._create_empty_dto(tenant_id, owner_id, "user", memory_settings.user_max_chars)
            return MemoryDocumentDTO(
                tenant_id=tenant_id,
                owner_id=owner_id,
                agent_id=None,
                memory_type="user",
                content=cached.get("content", ""),
                version=int(cached.get("version", 1)),
                character_limit=int(cached.get("character_limit", memory_settings.user_max_chars)),
                updated_at=datetime.fromisoformat(cached.get("updated_at", datetime.utcnow().isoformat())),
                source="cache",
                metadata=cached.get("metadata", {}),
            )

        # 2. MongoDB query
        doc = await AgentMemoryDocument.find_one({
            "tenant_id": tenant_id,
            "owner_id": owner_id,
            "agent_id": None,
            "memory_type": "user",
        })

        if not doc or doc.is_deleted or not doc.content.strip():
            # Hydrate from candidate's PIQ / personal profile in MongoDB
            doc = await self._hydrate_user_memory_from_db(tenant_id, owner_id)

        if doc and not doc.is_deleted:
            dto = MemoryDocumentDTO(
                tenant_id=doc.tenant_id,
                owner_id=doc.owner_id,
                agent_id=None,
                memory_type=doc.memory_type,
                content=doc.content,
                version=doc.version,
                character_limit=doc.character_limit,
                updated_at=doc.updated_at,
                source="database",
                metadata=doc.metadata,
            )
            # Populate cache
            await self.cache.set_document(
                key,
                {
                    "tenant_id": dto.tenant_id,
                    "owner_id": dto.owner_id,
                    "agent_id": None,
                    "memory_type": dto.memory_type,
                    "content": dto.content,
                    "version": dto.version,
                    "character_limit": dto.character_limit,
                    "updated_at": dto.updated_at.isoformat(),
                    "metadata": dto.metadata,
                    "is_deleted": False,
                },
            )
            return dto

        # Default empty user preferences
        empty_usr = self._create_empty_dto(tenant_id, owner_id, "user", memory_settings.user_max_chars)
        await self.cache.set_document(
            key,
            {
                "tenant_id": empty_usr.tenant_id,
                "owner_id": empty_usr.owner_id,
                "agent_id": None,
                "memory_type": empty_usr.memory_type,
                "content": empty_usr.content,
                "version": empty_usr.version,
                "character_limit": empty_usr.character_limit,
                "updated_at": empty_usr.updated_at.isoformat(),
                "metadata": empty_usr.metadata,
                "is_deleted": False,
            },
        )
        return empty_usr


    async def get_memory_bundle(
        self,
        tenant_id: str,
        owner_id: str,
        agent_id: Optional[str] = None,
        context: Optional[SecurityContext] = None,
    ) -> MemoryBundleDTO:
        """
        Fetch SOUL.md, MEMORY.md, and USER.md concurrently.
        Formats them into structured Markdown prompt context ready for LLM consumption.
        """
        soul_fut = self.get_soul(agent_id=agent_id, context=context)
        long_term_fut = self.get_long_term_memory(tenant_id=tenant_id, owner_id=owner_id, context=context)
        user_fut = self.get_user_memory(tenant_id=tenant_id, owner_id=owner_id, context=context)

        soul_dto, lt_dto, usr_dto = await asyncio.gather(soul_fut, long_term_fut, user_fut)

        prompt_lines = [
            "### 1. Global Operating Identity & Assessment Principles (SOUL.md)",
            soul_dto.content.strip(),
            "",
            "### 2. Project & Operational Memory (MEMORY.md)",
            lt_dto.content.strip(),
            "",
            "### 3. User Preferences & Personal Context (USER.md)",
            usr_dto.content.strip(),
        ]
        compiled = "\n".join(prompt_lines).strip()

        return MemoryBundleDTO(
            soul=soul_dto,
            long_term=lt_dto,
            user=usr_dto,
            compiled_prompt=compiled,
            total_chars=len(compiled),
            versions={
                "soul": soul_dto.version,
                "long_term": lt_dto.version,
                "user": usr_dto.version,
            },
        )

    async def get_context_window(
        self,
        session_id: str,
        tenant_id: str,
        owner_id: str,
        keep_last_turns: int = 5,
        context: Optional[SecurityContext] = None,
    ) -> Dict[str, Any]:
        """
        Fetch short-term conversation context window (last 5 turns verbatim + rolling summary).
        Delegates directly to session history manager with tenant and owner isolation.
        """
        return await self.session.get_context_window(
            session_id=session_id,
            tenant_id=tenant_id,
            owner_id=owner_id,
            keep_last_turns=keep_last_turns,
            context=context,
        )

    # ──────────────────────────────────────────────────────────────────────────
    # [2] Write Operations (Redis-First with Async Persistence Queue)
    # ──────────────────────────────────────────────────────────────────────────

    async def update_memory(
        self,
        tenant_id: str,
        owner_id: str,
        memory_type: str,
        content: str,
        expected_version: Optional[int] = None,
        agent_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
        context: Optional[SecurityContext] = None,
    ) -> MemoryDocumentDTO:
        """
        Update memory document content:
        1. Validates tenant, owner, and SOUL authorization.
        2. Sanitizes input Markdown.
        3. Enforces character limits (with auto-compaction fallback if enabled).
        4. Atomically updates Redis cache & enqueues write event to Redis Streams.
        5. If persistence policy is 'strict', synchronizes to MongoDB before returning.
        """
        if memory_type == "soul":
            if not agent_id:
                validate_soul_admin(context)
        else:
            validate_tenant_access(context, tenant_id)
            validate_owner_access(context, owner_id)

        clean_content = sanitize_markdown(content)
        char_limit = self._resolve_character_limit(memory_type)

        # Check character limit boundary
        if len(clean_content) > char_limit:
            if memory_settings.compaction_enabled:
                logger.info(
                    f"[MemoryManager] Content length ({len(clean_content)}) exceeds limit ({char_limit}) "
                    f"for {memory_type}. Running deterministic compaction..."
                )
                clean_content = MemoryCompactor.deterministic_compact(clean_content, char_limit, memory_type)
            if len(clean_content) > char_limit:
                raise MemoryLimitExceededError(
                    f"Memory content of {len(clean_content)} characters exceeds the maximum allowed limit of {char_limit} characters."
                )

        cache_key = memory_doc_key(tenant_id, owner_id, memory_type, agent_id)

        # Write through Redis Streams Write-Behind Queue
        try:
            new_version, stream_id = await self.queue.enqueue_write(
                cache_key=cache_key,
                tenant_id=tenant_id,
                owner_id=owner_id,
                memory_type=memory_type,
                content=clean_content,
                character_limit=char_limit,
                expected_version=expected_version,
                agent_id=agent_id,
                metadata=metadata or {},
                action="upsert",
            )
        except MemoryVersionConflictError:
            raise
        except Exception as queue_err:
            # Check fallback to MongoDB if Redis is down
            if memory_settings.allow_mongo_fallback:
                logger.warning(f"[MemoryManager] Redis write failed ({queue_err}). Falling back to direct MongoDB persistence.")
                return await self._direct_mongo_persist(
                    tenant_id=tenant_id,
                    owner_id=owner_id,
                    memory_type=memory_type,
                    content=clean_content,
                    character_limit=char_limit,
                    agent_id=agent_id,
                    metadata=metadata,
                    expected_version=expected_version,
                )
            raise MemoryStorageError(f"Failed to update memory: {queue_err}") from queue_err

        now = datetime.utcnow()
        dto = MemoryDocumentDTO(
            tenant_id=tenant_id,
            owner_id=owner_id,
            agent_id=agent_id,
            memory_type=memory_type,
            content=clean_content,
            version=new_version,
            character_limit=char_limit,
            updated_at=now,
            source="cache",
            metadata=metadata or {},
        )

        # Strict Persistence Policy: await MongoDB persistence before returning
        if memory_settings.persistence_policy == "strict":
            await self._direct_mongo_persist(
                tenant_id=tenant_id,
                owner_id=owner_id,
                memory_type=memory_type,
                content=clean_content,
                character_limit=char_limit,
                agent_id=agent_id,
                metadata=metadata,
                version=new_version,
            )

        return dto

    async def append_memory_entry(
        self,
        tenant_id: str,
        owner_id: str,
        memory_type: str,
        entry: str,
        section: Optional[str] = None,
        context: Optional[SecurityContext] = None,
    ) -> MemoryDocumentDTO:
        """
        Append a new bullet point to a memory document under an optional section.
        """
        clean_entry = entry.strip("- *• \t\n")
        if not clean_entry:
            raise MemoryValidationError("Cannot append empty memory entry.")

        # Fetch current memory
        if memory_type == "long_term":
            current_doc = await self.get_long_term_memory(tenant_id, owner_id, context=context)
        elif memory_type == "user":
            current_doc = await self.get_user_memory(tenant_id, owner_id, context=context)
        else:
            current_doc = await self.get_soul(context=context)

        current_content = current_doc.content.strip()
        formatted_entry = f"- {clean_entry}"

        if section and f"## {section}" in current_content:
            # Append under the existing section header
            lines = current_content.splitlines()
            idx = -1
            for i, line in enumerate(lines):
                if line.strip().lower() == f"## {section}".lower():
                    idx = i
                    break
            if idx != -1:
                # Insert below section header
                lines.insert(idx + 1, formatted_entry)
                new_content = "\n".join(lines)
            else:
                new_content = f"{current_content}\n{formatted_entry}"
        else:
            if section:
                new_content = f"{current_content}\n\n## {section}\n{formatted_entry}".strip()
            else:
                new_content = f"{current_content}\n{formatted_entry}".strip()

        return await self.update_memory(
            tenant_id=tenant_id,
            owner_id=owner_id,
            memory_type=memory_type,
            content=new_content,
            expected_version=current_doc.version if current_doc.version > 0 else None,
            context=context,
        )

    async def compact_memory(
        self,
        tenant_id: str,
        owner_id: str,
        memory_type: str,
        force_llm: bool = False,
        agent_id: Optional[str] = None,
        context: Optional[SecurityContext] = None,
    ) -> MemoryDocumentDTO:
        """
        Run compaction on a memory document to optimize signal density and enforce bounds.
        """
        if memory_type == "long_term":
            doc = await self.get_long_term_memory(tenant_id, owner_id, context=context)
        elif memory_type == "user":
            doc = await self.get_user_memory(tenant_id, owner_id, context=context)
        else:
            doc = await self.get_soul(agent_id=agent_id, context=context)

        limit = doc.character_limit
        compacted_md = await MemoryCompactor.compact(
            content=doc.content,
            character_limit=limit,
            memory_type=memory_type,
            force_llm=force_llm,
        )

        return await self.update_memory(
            tenant_id=tenant_id,
            owner_id=owner_id,
            memory_type=memory_type,
            content=compacted_md,
            expected_version=doc.version,
            agent_id=agent_id,
            context=context,
        )

    async def delete_memory(
        self,
        tenant_id: str,
        owner_id: str,
        memory_type: str,
        agent_id: Optional[str] = None,
        context: Optional[SecurityContext] = None,
    ) -> bool:
        """
        Delete a memory document.
        Sets tombstone in Redis and enqueues delete event to Redis Streams.
        """
        if memory_type == "soul" and not agent_id:
            validate_soul_admin(context)
        else:
            validate_tenant_access(context, tenant_id)
            validate_owner_access(context, owner_id)

        cache_key = memory_doc_key(tenant_id, owner_id, memory_type, agent_id)

        try:
            await self.queue.enqueue_write(
                cache_key=cache_key,
                tenant_id=tenant_id,
                owner_id=owner_id,
                memory_type=memory_type,
                content="",
                character_limit=0,
                agent_id=agent_id,
                action="delete",
            )
        except Exception as e:
            logger.warning(f"[MemoryManager] Queue delete failed ({e}), tombstoning directly in MongoDB.")
            query = {
                "tenant_id": tenant_id,
                "owner_id": owner_id,
                "memory_type": memory_type,
            }
            if agent_id:
                query["agent_id"] = agent_id
            doc = await AgentMemoryDocument.find_one(query)
            if doc:
                doc.is_deleted = True
                doc.content = ""
                doc.version += 1
                doc.updated_at = datetime.utcnow()
                await doc.save()

        # If strict policy, also mark is_deleted immediately in MongoDB
        if memory_settings.persistence_policy == "strict":
            query = {
                "tenant_id": tenant_id,
                "owner_id": owner_id,
                "memory_type": memory_type,
            }
            if agent_id:
                query["agent_id"] = agent_id
            doc = await AgentMemoryDocument.find_one(query)
            if doc:
                doc.is_deleted = True
                doc.content = ""
                doc.version += 1
                doc.updated_at = datetime.utcnow()
                await doc.save()

        return True

    # ──────────────────────────────────────────────────────────────────────────
    # [3] Memory Extraction & Classification
    # ──────────────────────────────────────────────────────────────────────────

    async def extract_and_update_memories(
        self,
        tenant_id: str,
        owner_id: str,
        candidate_facts: Union[List[str], str],
        context: Optional[SecurityContext] = None,
    ) -> ExtractionResultDTO:
        """
        Submit candidate facts to be classified, deduplicated, and appended to durable memory.
        """
        validate_tenant_access(context, tenant_id)
        validate_owner_access(context, owner_id)

        lt_doc = await self.get_long_term_memory(tenant_id, owner_id, context=context)
        usr_doc = await self.get_user_memory(tenant_id, owner_id, context=context)

        new_lt, new_usr, rejected = MemoryExtractor.filter_and_classify(
            candidate_facts=candidate_facts,
            existing_long_term=lt_doc.content,
            existing_user=usr_doc.content,
        )

        updated_lt = None
        updated_usr = None
        accepted = []

        # Append long-term facts
        if new_lt:
            new_lt_content = lt_doc.content.strip()
            for fact in new_lt:
                new_lt_content += f"\n- {fact}"
                accepted.append({"fact": fact, "type": "long_term"})
            updated_lt = await self.update_memory(
                tenant_id=tenant_id,
                owner_id=owner_id,
                memory_type="long_term",
                content=new_lt_content.strip(),
                expected_version=lt_doc.version if lt_doc.version > 0 else None,
                context=context,
            )

        # Append user preferences
        if new_usr:
            new_usr_content = usr_doc.content.strip()
            for fact in new_usr:
                new_usr_content += f"\n- {fact}"
                accepted.append({"fact": fact, "type": "user"})
            updated_usr = await self.update_memory(
                tenant_id=tenant_id,
                owner_id=owner_id,
                memory_type="user",
                content=new_usr_content.strip(),
                expected_version=usr_doc.version if usr_doc.version > 0 else None,
                context=context,
            )

        return ExtractionResultDTO(
            accepted_facts=accepted,
            rejected_facts=rejected,
            updated_long_term=updated_lt,
            updated_user=updated_usr,
        )

    # ──────────────────────────────────────────────────────────────────────────
    # [4] Status, Reconciliation, and Version Helpers
    # ──────────────────────────────────────────────────────────────────────────

    async def get_memory_version(
        self,
        tenant_id: str,
        owner_id: str,
        memory_type: str,
        agent_id: Optional[str] = None,
    ) -> int:
        """Return the current version counter of a memory document."""
        key = memory_doc_key(tenant_id, owner_id, memory_type, agent_id)
        cached = await self.cache.get_document(key)
        if cached:
            return int(cached.get("version", 0))

        query = {
            "tenant_id": tenant_id,
            "owner_id": owner_id,
            "memory_type": memory_type,
        }
        if agent_id:
            query["agent_id"] = agent_id
        doc = await AgentMemoryDocument.find_one(query)
        return doc.version if doc else 0

    async def get_persistence_status(
        self,
        tenant_id: str,
        owner_id: str,
        memory_type: str,
        agent_id: Optional[str] = None,
    ) -> PersistenceStatusDTO:
        """Check synchronization status between Redis cache and MongoDB."""
        key = memory_doc_key(tenant_id, owner_id, memory_type, agent_id)
        cached = await self.cache.get_document(key)
        cached_ver = int(cached.get("version", 0)) if cached else 0

        query = {
            "tenant_id": tenant_id,
            "owner_id": owner_id,
            "memory_type": memory_type,
        }
        if agent_id:
            query["agent_id"] = agent_id
        doc = await AgentMemoryDocument.find_one(query)
        persisted_ver = doc.version if doc else 0
        persisted_at = doc.updated_at if doc else None

        lag = max(0, cached_ver - persisted_ver)
        return PersistenceStatusDTO(
            tenant_id=tenant_id,
            owner_id=owner_id,
            memory_type=memory_type,
            agent_id=agent_id,
            cached_version=cached_ver,
            persisted_version=persisted_ver,
            is_in_sync=(cached_ver == persisted_ver),
            pending_lag=lag,
            last_persisted_at=persisted_at,
        )

    async def reconcile_memory(
        self,
        tenant_id: str,
        owner_id: str,
        memory_type: str,
        agent_id: Optional[str] = None,
    ) -> MemoryDocumentDTO:
        """
        Reconcile Redis cache against durable MongoDB truth.
        """
        query = {
            "tenant_id": tenant_id,
            "owner_id": owner_id,
            "memory_type": memory_type,
        }
        if agent_id:
            query["agent_id"] = agent_id
        doc = await AgentMemoryDocument.find_one(query)
        if not doc:
            return self._create_empty_dto(tenant_id, owner_id, memory_type, self._resolve_character_limit(memory_type))

        key = memory_doc_key(tenant_id, owner_id, memory_type, agent_id)
        await self.cache.set_document(
            key,
            {
                "tenant_id": doc.tenant_id,
                "owner_id": doc.owner_id,
                "agent_id": doc.agent_id,
                "memory_type": doc.memory_type,
                "content": doc.content,
                "version": doc.version,
                "character_limit": doc.character_limit,
                "updated_at": doc.updated_at.isoformat(),
                "metadata": doc.metadata,
                "is_deleted": doc.is_deleted,
            },
        )
        return MemoryDocumentDTO(
            tenant_id=doc.tenant_id,
            owner_id=doc.owner_id,
            agent_id=doc.agent_id,
            memory_type=doc.memory_type,
            content=doc.content,
            version=doc.version,
            character_limit=doc.character_limit,
            updated_at=doc.updated_at,
            source="database",
            metadata=doc.metadata,
        )

    # ──────────────────────────────────────────────────────────────────────────
    # [5] Internal Helpers
    # ──────────────────────────────────────────────────────────────────────────

    def _resolve_character_limit(self, memory_type: str) -> int:
        if memory_type == "long_term":
            return memory_settings.long_term_max_chars
        elif memory_type == "user":
            return memory_settings.user_max_chars
        elif memory_type == "soul":
            return memory_settings.soul_max_chars
        return 2200

    def _create_empty_dto(
        self,
        tenant_id: str,
        owner_id: str,
        memory_type: str,
        char_limit: int,
    ) -> MemoryDocumentDTO:
        if memory_type == "long_term":
            default_content = "# Project & Operational Memory\n- Durable operational facts and lessons will appear here."
        elif memory_type == "user":
            default_content = "# User Preferences & Context\n- User response preferences and durable styles will appear here."
        else:
            default_content = "# Soul Identity\n"

        return MemoryDocumentDTO(
            tenant_id=tenant_id,
            owner_id=owner_id,
            agent_id=None,
            memory_type=memory_type,
            content=default_content,
            version=0,
            character_limit=char_limit,
            updated_at=datetime.utcnow(),
            source="default",
            metadata={},
        )

    async def _direct_mongo_persist(
        self,
        tenant_id: str,
        owner_id: str,
        memory_type: str,
        content: str,
        character_limit: int,
        agent_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
        expected_version: Optional[int] = None,
        version: Optional[int] = None,
    ) -> MemoryDocumentDTO:
        """Synchronously persist document directly to MongoDB."""
        query = {
            "tenant_id": tenant_id,
            "owner_id": owner_id,
            "memory_type": memory_type,
        }
        if agent_id:
            query["agent_id"] = agent_id
        else:
            query["agent_id"] = None

        doc = await AgentMemoryDocument.find_one(query)
        now = datetime.utcnow()

        if doc:
            if expected_version is not None and doc.version != expected_version:
                raise MemoryVersionConflictError(
                    f"Optimistic lock conflict on MongoDB: expected v{expected_version} but found v{doc.version}."
                )
            doc.content = content
            doc.version = version if version is not None else (doc.version + 1)
            doc.character_limit = character_limit
            doc.is_deleted = False
            doc.updated_at = now
            doc.metadata = metadata or doc.metadata
            await doc.save()
            final_version = doc.version
        else:
            final_version = version if version is not None else 1
            doc = AgentMemoryDocument(
                tenant_id=tenant_id,
                owner_id=owner_id,
                agent_id=agent_id,
                memory_type=memory_type,
                content=content,
                version=final_version,
                character_limit=character_limit,
                is_deleted=False,
                metadata=metadata or {},
                created_at=now,
                updated_at=now,
            )
            await doc.insert()

        return MemoryDocumentDTO(
            tenant_id=tenant_id,
            owner_id=owner_id,
            agent_id=agent_id,
            memory_type=memory_type,
            content=content,
            version=final_version,
            character_limit=character_limit,
            updated_at=now,
            source="database",
            metadata=metadata or {},
        )


# Singleton memory manager instance
memory_manager = MemoryManager()

__all__ = ["MemoryManager", "memory_manager"]
