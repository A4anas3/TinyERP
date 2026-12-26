"""
MongoDB Repository for tinyerp Skill System.
Handles projection queries, batch fetching, version persistence, and audit logging.
"""

import uuid
import logging
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from beanie.operators import In
from tinyerp.skills.models import (
    SkillDefinitionDocument,
    SkillVersionDocument,
    SkillComponentDocument,
    SkillAuditLogDocument,
)
from tinyerp.skills.exceptions import (
    SkillNotFoundException,
    SkillVersionNotFoundException,
    SkillComponentNotFoundException,
)

logger = logging.getLogger(__name__)


class SkillRepository:
    """
    Data access layer for MongoDB collections: skills, skill_versions, skill_components, skill_audit_logs.
    """

    # ── Skill CRUD ────────────────────────────────────────────────────────────

    async def get_skill(self, skill_id: str) -> SkillDefinitionDocument:
        skill = await SkillDefinitionDocument.find_one(SkillDefinitionDocument.skill_id == skill_id)
        if not skill:
            raise SkillNotFoundException(skill_id)
        return skill

    async def get_skill_or_none(self, skill_id: str) -> Optional[SkillDefinitionDocument]:
        return await SkillDefinitionDocument.find_one(SkillDefinitionDocument.skill_id == skill_id)

    async def get_active_version(self, skill_id: str) -> Optional[int]:
        skill = await self.get_skill_or_none(skill_id)
        return skill.active_version if skill else None

    async def create_skill(self, doc: SkillDefinitionDocument) -> SkillDefinitionDocument:
        doc.created_at = datetime.utcnow()
        doc.updated_at = datetime.utcnow()
        await doc.insert()
        return doc

    async def update_skill(self, skill: SkillDefinitionDocument) -> SkillDefinitionDocument:
        skill.updated_at = datetime.utcnow()
        await skill.save()
        return skill

    async def list_skills(
        self,
        status: Optional[str] = None,
        skill_type: Optional[str] = None,
        tag: Optional[str] = None,
        skip: int = 0,
        limit: int = 50,
    ) -> List[SkillDefinitionDocument]:
        query = {}
        if status:
            query["status"] = status
        if skill_type:
            query["type"] = skill_type
        if tag:
            query["tags"] = tag

        return await SkillDefinitionDocument.find(query).skip(skip).limit(limit).to_list()

    async def get_published_catalogue(self) -> List[Dict[str, Any]]:
        """
        Loads lightweight catalogue projection for published skills only.
        Omits large internal instructions for minimal memory footprint and fast serialization.
        """
        cursor = SkillDefinitionDocument.find(
            SkillDefinitionDocument.status == "published"
        ).project(SkillDefinitionDocument)
        skills = await cursor.to_list()
        
        return [
            {
                "skill_id": s.skill_id,
                "name": s.name,
                "description": s.description,
                "type": s.type,
                "status": s.status,
                "active_version": s.active_version,
                "tags": s.tags,
                "triggers": s.triggers,
                "capabilities": s.capabilities,
                "dependencies": s.dependencies,
                "allowed_modes": s.allowed_modes,
                "priority": s.priority,
                "root_component_ids": s.root_component_ids,
            }
            for s in skills
        ]

    # ── Component CRUD ────────────────────────────────────────────────────────

    async def get_component(self, component_id: str, version: Optional[int] = None) -> SkillComponentDocument:
        if version is not None:
            comp = await SkillComponentDocument.find_one(
                SkillComponentDocument.composite_id == f"{component_id}:v{version}"
            )
        else:
            # Get latest version for this component_id
            comp = await SkillComponentDocument.find(
                SkillComponentDocument.component_id == component_id
            ).sort("-version").first_or_none()

        if not comp:
            raise SkillComponentNotFoundException(component_id, version)
        return comp

    async def save_component(self, comp: SkillComponentDocument) -> SkillComponentDocument:
        if not comp.composite_id:
            comp.composite_id = f"{comp.component_id}:v{comp.version}" if comp.status != "draft" else f"{comp.component_id}:draft"
        comp.updated_at = datetime.utcnow()
        existing = await SkillComponentDocument.find_one(SkillComponentDocument.composite_id == comp.composite_id)
        if existing:
            if existing.status == "published":
                from tinyerp.skills.exceptions import SkillValidationException
                raise SkillValidationException(
                    f"Cannot modify published component '{comp.composite_id}'. Published components are immutable."
                )
            comp.id = existing.id
            await comp.save()
        else:
            await comp.insert()
        return comp

    async def batch_get_components(self, component_specs: List[Tuple[str, int]]) -> Dict[str, SkillComponentDocument]:
        """
        Batch-fetches components by composite_id in a single database round-trip.
        Eliminates N+1 query bottlenecks during context assembly.
        """
        if not component_specs:
            return {}
        composite_ids = [f"{cid}:v{ver}" for cid, ver in component_specs]
        docs = await SkillComponentDocument.find(
            In(SkillComponentDocument.composite_id, composite_ids)
        ).to_list()
        return {doc.composite_id: doc for doc in docs}

    async def list_components_for_skill(
        self,
        skill_id: str,
        version: Optional[int] = None,
        status: Optional[str] = None,
    ) -> List[SkillComponentDocument]:
        query = {"skill_id": skill_id}
        if version is not None:
            query["version"] = version
        if status is not None:
            query["status"] = status
        return await SkillComponentDocument.find(query).sort("order").to_list()

    # ── Version Management ────────────────────────────────────────────────────

    async def get_version(self, skill_id: str, version: int) -> SkillVersionDocument:
        version_id = f"{skill_id}:v{version}"
        v_doc = await SkillVersionDocument.find_one(SkillVersionDocument.version_id == version_id)
        if not v_doc:
            raise SkillVersionNotFoundException(skill_id, version)
        return v_doc

    async def batch_get_versions(self, version_specs: List[Tuple[str, int]]) -> Dict[str, SkillVersionDocument]:
        """
        Batch-fetches version snapshots in a single database round-trip.
        """
        if not version_specs:
            return {}
        version_ids = [f"{sid}:v{ver}" for sid, ver in version_specs]
        docs = await SkillVersionDocument.find(
            In(SkillVersionDocument.version_id, version_ids)
        ).to_list()
        return {doc.version_id: doc for doc in docs}

    async def get_next_version_number(self, skill_id: str) -> int:
        """Determines the next version number monotonically."""
        versions = await self.list_versions(skill_id)
        if not versions:
            return 1
        return max(v.version for v in versions) + 1

    async def list_versions(self, skill_id: str) -> List[SkillVersionDocument]:
        return await SkillVersionDocument.find(
            SkillVersionDocument.skill_id == skill_id
        ).sort("-version").to_list()

    async def create_version(self, doc: SkillVersionDocument) -> SkillVersionDocument:
        doc.version_id = f"{doc.skill_id}:v{doc.version}"
        existing = await SkillVersionDocument.find_one(SkillVersionDocument.version_id == doc.version_id)
        if existing:
            if existing.status == "published":
                from tinyerp.skills.exceptions import SkillValidationException
                raise SkillValidationException(
                    f"Cannot overwrite published version '{doc.version_id}'. Published versions are strictly immutable."
                )
            doc.id = existing.id
            await doc.save()
        else:
            await doc.insert()
        return doc

    async def update_active_version(self, skill_id: str, version: int) -> SkillDefinitionDocument:
        skill = await self.get_skill(skill_id)
        skill.active_version = version
        skill.status = "published"
        skill.updated_at = datetime.utcnow()
        await skill.save()
        return skill

    # ── Audit Logging ─────────────────────────────────────────────────────────

    async def record_audit(
        self,
        skill_id: str,
        action: str,
        actor_id: str = "admin",
        details: Optional[Dict[str, Any]] = None,
        version: Optional[int] = None,
    ) -> SkillAuditLogDocument:
        audit = SkillAuditLogDocument(
            audit_id=str(uuid.uuid4()),
            skill_id=skill_id,
            version=version,
            action=action,
            actor_id=actor_id,
            details=details or {},
            timestamp=datetime.utcnow(),
        )
        await audit.insert()
        return audit

    async def list_audit_logs(self, skill_id: Optional[str] = None, limit: int = 50) -> List[SkillAuditLogDocument]:
        query = {"skill_id": skill_id} if skill_id else {}
        return await SkillAuditLogDocument.find(query).sort("-timestamp").limit(limit).to_list()


# Global singleton instance
skill_repo = SkillRepository()
