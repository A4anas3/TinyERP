"""
Administrative APIs for tinyerp Skill System.
Enforces role-based authorization via require_admin_role, optimistic concurrency safeguards,
draft/publication lifecycle, version history, rollback, and audit logging.
"""

from datetime import datetime
import logging
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from security.jwt_auth import require_admin_role

from tinyerp.skills.models import SkillDefinitionDocument, SkillComponentDocument
from tinyerp.skills.cache import skill_cache
from tinyerp.skills.registry import skill_registry
from tinyerp.skills.repository import skill_repo
from tinyerp.skills.services.publication import publication_service
from tinyerp.skills.services.rollback import rollback_service
from tinyerp.skills.services.preview import preview_service
from tinyerp.skills.dependency_resolver import dependency_resolver
from tinyerp.skills.validators import validate_skill_identifier, validate_component_content_length
from tinyerp.skills.exceptions import SkillException
from tinyerp.skills.schemas import (
    SkillCreateRequest,
    SkillUpdateRequest,
    SkillResponse,
    SkillComponentCreateRequest,
    SkillComponentResponse,
    SkillPublishRequest,
    SkillPublishResponse,
    SkillRollbackRequest,
    SkillVersionResponse,
    ValidationResultResponse,
    SkillSelectionRequest,
    SkillContextRequest,
    SkillContextResponse,
    AuditLogResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/admin/skills",
    tags=["Skills Admin"],
    dependencies=[Depends(require_admin_role)],
)


# ── 1. Skill CRUD ─────────────────────────────────────────────────────────────

@router.get("", response_model=List[SkillResponse])
async def list_skills(
    status_filter: Optional[str] = Query(None, alias="status"),
    type_filter: Optional[str] = Query(None, alias="type"),
    tag: Optional[str] = None,
    skip: int = 0,
    limit: int = 50,
):
    skills = await skill_repo.list_skills(
        status=status_filter, skill_type=type_filter, tag=tag, skip=skip, limit=limit
    )
    return skills


@router.post("", response_model=SkillResponse, status_code=status.HTTP_201_CREATED)
async def create_skill_draft(
    payload: SkillCreateRequest,
    admin_user: dict = Depends(require_admin_role),
):
    validate_skill_identifier(payload.skill_id)
    existing = await skill_repo.get_skill_or_none(payload.skill_id)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Skill with ID '{payload.skill_id}' already exists.",
        )

    doc = SkillDefinitionDocument(
        skill_id=payload.skill_id,
        name=payload.name,
        description=payload.description,
        type=payload.type,
        status="draft",
        active_version=None,
        tags=payload.tags,
        triggers=payload.triggers,
        capabilities=payload.capabilities,
        dependencies=payload.dependencies,
        allowed_modes=payload.allowed_modes,
        priority=payload.priority,
        root_component_ids=payload.root_component_ids,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    created = await skill_repo.create_skill(doc)
    actor_id = admin_user.get("sub", "admin")
    await skill_repo.record_audit(
        skill_id=payload.skill_id,
        action="create_draft",
        actor_id=actor_id,
        details={"name": payload.name, "type": payload.type},
    )
    return created


@router.get("/{skill_id}", response_model=SkillResponse)
async def get_skill(skill_id: str):
    skill = await skill_repo.get_skill(skill_id)
    return skill


@router.put("/{skill_id}/draft", response_model=SkillResponse)
async def update_skill_draft(
    skill_id: str,
    payload: SkillUpdateRequest,
    admin_user: dict = Depends(require_admin_role),
):
    skill = await skill_repo.get_skill(skill_id)
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(skill, field, val)

    updated = await skill_repo.update_skill(skill)
    await skill_cache.invalidate_skill(skill_id)
    skill_registry.invalidate_local_cache()
    actor_id = admin_user.get("sub", "admin")
    await skill_repo.record_audit(
        skill_id=skill_id,
        action="update_draft",
        actor_id=actor_id,
        details={"updated_fields": list(payload.model_dump(exclude_unset=True).keys())},
    )
    return updated


# ── 2. Component Management ───────────────────────────────────────────────────

@router.get("/{skill_id}/components", response_model=List[SkillComponentResponse])
async def list_components(skill_id: str, version: Optional[int] = None):
    comps = await skill_repo.list_components_for_skill(skill_id, version=version)
    return comps


@router.post("/{skill_id}/components", response_model=SkillComponentResponse)
async def create_or_update_component(
    skill_id: str,
    payload: SkillComponentCreateRequest,
    admin_user: dict = Depends(require_admin_role),
):
    validate_component_content_length(payload.content)
    skill = await skill_repo.get_skill(skill_id)

    # In draft mode, component version defaults to draft (e.g. active_version + 1 or 1)
    draft_version = (skill.active_version or 0) + 1

    comp_doc = SkillComponentDocument(
        composite_id=f"{payload.component_id}:v{draft_version}",
        component_id=payload.component_id,
        version=draft_version,
        skill_id=skill_id,
        component_type=payload.component_type,
        name=payload.name,
        description=payload.description,
        status="draft",
        content=payload.content,
        structured_data=payload.structured_data,
        relationships=[r.model_dump() for r in payload.relationships],
        order=payload.order,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    saved = await skill_repo.save_component(comp_doc)

    # Ensure component_id is in root_component_ids if it's a core or operation component
    if payload.component_id not in skill.root_component_ids:
        skill.root_component_ids.append(payload.component_id)
        await skill_repo.update_skill(skill)

    await skill_cache.invalidate_skill(skill_id)
    skill_registry.invalidate_local_cache()

    actor_id = admin_user.get("sub", "admin")
    await skill_repo.record_audit(
        skill_id=skill_id,
        action="save_component_draft",
        actor_id=actor_id,
        details={"component_id": payload.component_id, "type": payload.component_type},
    )
    return saved


# ── 3. Validation, Publication & Rollback ──────────────────────────────────────

@router.post("/{skill_id}/validate", response_model=ValidationResultResponse)
async def validate_skill(skill_id: str):
    skill = await skill_repo.get_skill(skill_id)
    components = await skill_repo.list_components_for_skill(skill_id)
    errors: List[str] = []
    warnings: List[str] = []

    if not components:
        errors.append("Skill has no components.")

    # Validate dependencies
    resolved_deps: List[str] = []
    try:
        pinned = await dependency_resolver.validate_dependency_graph_for_publication(
            skill_id=skill_id, declared_dependencies=skill.dependencies
        )
        resolved_deps = list(pinned.keys())
    except SkillException as e:
        errors.append(e.message)
    except Exception as e:
        errors.append(f"Dependency validation error: {str(e)}")

    valid = len(errors) == 0
    return ValidationResultResponse(
        valid=valid,
        skill_id=skill_id,
        errors=errors,
        warnings=warnings,
        component_count=len(components),
        resolved_dependencies=resolved_deps,
    )


@router.post("/{skill_id}/publish", response_model=SkillPublishResponse)
async def publish_skill_endpoint(
    skill_id: str,
    payload: SkillPublishRequest,
    admin_user: dict = Depends(require_admin_role),
):
    try:
        actor_id = admin_user.get("sub", payload.published_by)
        result = await publication_service.publish_skill(
            skill_id=skill_id,
            published_by=actor_id,
            change_summary=payload.change_summary,
        )
        skill_registry.invalidate_local_cache()
        return result
    except SkillException as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))


@router.get("/{skill_id}/versions", response_model=List[SkillVersionResponse])
async def list_versions(skill_id: str):
    versions = await skill_repo.list_versions(skill_id)
    return versions


@router.get("/{skill_id}/versions/{version}", response_model=SkillVersionResponse)
async def get_version(skill_id: str, version: int):
    ver_doc = await skill_repo.get_version(skill_id, version)
    return ver_doc


@router.post("/{skill_id}/rollback/{version}")
async def rollback_skill_endpoint(
    skill_id: str,
    version: int,
    payload: SkillRollbackRequest,
    admin_user: dict = Depends(require_admin_role),
):
    try:
        actor_id = admin_user.get("sub", payload.actor_id)
        result = await rollback_service.rollback_skill(
            skill_id=skill_id,
            target_version=version,
            actor_id=actor_id,
            reason=payload.reason,
        )
        skill_registry.invalidate_local_cache()
        return result
    except SkillException as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)


@router.post("/{skill_id}/archive")
async def archive_skill(
    skill_id: str,
    admin_user: dict = Depends(require_admin_role),
):
    skill = await skill_repo.get_skill(skill_id)
    skill.status = "archived"
    await skill_repo.update_skill(skill)
    await skill_cache.invalidate_skill(skill_id)
    skill_registry.invalidate_local_cache()
    actor_id = admin_user.get("sub", "admin")
    await skill_repo.record_audit(
        skill_id=skill_id, action="archive", actor_id=actor_id, details={"status": "archived"}
    )
    return {"skill_id": skill_id, "status": "archived", "message": f"Skill '{skill_id}' has been archived."}


# ── 4. Previews & Audits ──────────────────────────────────────────────────────

@router.get("/{skill_id}/preview-hierarchy")
async def preview_hierarchy_endpoint(skill_id: str, version: Optional[int] = None):
    return await preview_service.preview_hierarchy(skill_id, version=version)


@router.post("/preview-selection")
async def preview_selection_endpoint(payload: SkillSelectionRequest):
    return await preview_service.preview_selection(payload.request, task_mode=payload.task_mode)


@router.post("/preview-context", response_model=SkillContextResponse)
async def preview_context_endpoint(payload: SkillContextRequest):
    return await preview_service.preview_context(
        payload.request, task_mode=payload.task_mode, topic=payload.topic, token_budget=payload.token_budget
    )


@router.get("/audit-logs", response_model=List[AuditLogResponse])
async def list_audit_logs(skill_id: Optional[str] = None, limit: int = 50):
    logs = await skill_repo.list_audit_logs(skill_id=skill_id, limit=limit)
    return logs
