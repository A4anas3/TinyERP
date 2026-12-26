"""
Pydantic schemas for tinyerp Skill Management System.
Validates all administrative requests, public selections, components, versions, and context building.
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator


# ── Component Schemas ─────────────────────────────────────────────────────────

VALID_COMPONENT_TYPES = {
    "core",
    "operation",
    "instruction",
    "workflow",
    "workflow_step",
    "template",
    "template_rule",
    "example",
    "rubric",
    "rubric_criterion",
    "output_schema",
    "input_schema",
    "validation_rule",
    "domain_guidance",
    "reference",
    "shared_module",
}

VALID_RELATIONSHIP_TYPES = {
    "contains",
    "requires",
    "uses_template",
    "uses_rubric",
    "uses_examples",
    "inherits_rules",
    "references",
}


class ComponentRelationshipSchema(BaseModel):
    target_id: str
    relationship_type: str = "contains"
    order: int = 0
    target_version: Optional[int] = None

    @field_validator("relationship_type")
    @classmethod
    def validate_relationship_type(cls, v: str) -> str:
        if v not in VALID_RELATIONSHIP_TYPES:
            raise ValueError(f"Invalid relationship_type: '{v}'. Valid types: {VALID_RELATIONSHIP_TYPES}")
        return v


class SkillComponentCreateRequest(BaseModel):
    component_id: str = Field(..., min_length=2, max_length=100)
    component_type: str
    name: str = Field(..., min_length=2, max_length=150)
    description: str = ""
    content: str = ""
    structured_data: Dict[str, Any] = Field(default_factory=dict)
    relationships: List[ComponentRelationshipSchema] = Field(default_factory=list)
    order: int = 0

    @field_validator("component_type")
    @classmethod
    def validate_type(cls, v: str) -> str:
        if v not in VALID_COMPONENT_TYPES:
            raise ValueError(f"Invalid component_type: '{v}'. Valid types: {VALID_COMPONENT_TYPES}")
        return v


class SkillComponentUpdateRequest(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    content: Optional[str] = None
    structured_data: Optional[Dict[str, Any]] = None
    relationships: Optional[List[ComponentRelationshipSchema]] = None
    order: Optional[int] = None


class SkillComponentResponse(BaseModel):
    composite_id: str
    component_id: str
    version: int
    skill_id: str
    component_type: str
    name: str
    description: str = ""
    status: str
    content: str = ""
    structured_data: Dict[str, Any] = Field(default_factory=dict)
    relationships: List[ComponentRelationshipSchema] = Field(default_factory=list)
    order: int = 0
    created_at: datetime
    updated_at: datetime


# ── Skill Metadata & CRUD Schemas ─────────────────────────────────────────────

class SkillCreateRequest(BaseModel):
    skill_id: str = Field(..., min_length=2, max_length=100, pattern=r"^[a-zA-Z0-9_\.\-]+$")
    name: str = Field(..., min_length=2, max_length=150)
    description: str = Field(..., min_length=5, max_length=500)
    type: str = Field(default="domain")     # domain | shared | utility | system
    tags: List[str] = Field(default_factory=list)
    triggers: List[str] = Field(default_factory=list)
    capabilities: List[str] = Field(default_factory=list)
    dependencies: List[str] = Field(default_factory=list)
    allowed_modes: List[str] = Field(default_factory=list)
    priority: int = 100
    root_component_ids: List[str] = Field(default_factory=list)


class SkillUpdateRequest(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    type: Optional[str] = None
    tags: Optional[List[str]] = None
    triggers: Optional[List[str]] = None
    capabilities: Optional[List[str]] = None
    dependencies: Optional[List[str]] = None
    allowed_modes: Optional[List[str]] = None
    priority: Optional[int] = None
    root_component_ids: Optional[List[str]] = None


class SkillCatalogueItem(BaseModel):
    skill_id: str
    name: str
    description: str
    type: str
    status: str
    active_version: Optional[int] = None
    tags: List[str] = Field(default_factory=list)
    triggers: List[str] = Field(default_factory=list)
    capabilities: List[str] = Field(default_factory=list)
    dependencies: List[str] = Field(default_factory=list)
    allowed_modes: List[str] = Field(default_factory=list)
    priority: int = 100


class SkillResponse(BaseModel):
    skill_id: str
    name: str
    description: str
    type: str
    status: str
    active_version: Optional[int] = None
    tags: List[str] = Field(default_factory=list)
    triggers: List[str] = Field(default_factory=list)
    capabilities: List[str] = Field(default_factory=list)
    dependencies: List[str] = Field(default_factory=list)
    allowed_modes: List[str] = Field(default_factory=list)
    priority: int = 100
    root_component_ids: List[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


# ── Versioning & Publication Schemas ──────────────────────────────────────────

class SkillPublishRequest(BaseModel):
    published_by: str = "admin"
    change_summary: str = "Publishing new immutable version"


class SkillPublishResponse(BaseModel):
    skill_id: str
    version: int
    status: str
    content_hash: str
    manifest_components_count: int
    resolved_dependencies: Dict[str, int]
    published_at: datetime


class SkillRollbackRequest(BaseModel):
    target_version: int
    actor_id: str = "admin"
    reason: str = "Administrative rollback"


class SkillVersionResponse(BaseModel):
    version_id: str
    skill_id: str
    version: int
    status: str
    metadata: Dict[str, Any]
    manifest: Dict[str, Any]
    resolved_dependencies: Dict[str, int]
    content_hash: str
    published_by: str
    published_at: Optional[datetime]
    created_at: datetime


# ── Selection & Context Building Schemas ──────────────────────────────────────

class SkillSelectionRequest(BaseModel):
    request: str = Field(..., min_length=1)
    task_mode: Optional[str] = None
    explicit_skill_ids: Optional[List[str]] = None
    max_skills: Optional[int] = None


class SkillSelectionResult(BaseModel):
    selected_skill_ids: List[str]
    selected_versions: Dict[str, int]
    selection_reasons: Dict[str, str]
    confidence_score: float
    required_shared_modules: List[str]
    estimated_context_tokens: int
    strategy_used: str                     # deterministic | classifier | explicit
    warnings: List[str] = Field(default_factory=list)


class SkillContextRequest(BaseModel):
    request: str = Field(..., min_length=1)
    task_mode: Optional[str] = None
    explicit_skill_ids: Optional[List[str]] = None
    topic: Optional[str] = None
    token_budget: Optional[int] = None


class SkillContextResponse(BaseModel):
    global_rules: str
    selected_skills: List[Dict[str, Any]]
    shared_modules: List[Dict[str, Any]]
    templates: List[Dict[str, Any]]
    examples: List[Dict[str, Any]]
    rubrics: List[Dict[str, Any]]
    metadata: Dict[str, Any]


class ValidationResultResponse(BaseModel):
    valid: bool
    skill_id: str
    errors: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    component_count: int = 0
    resolved_dependencies: List[str] = Field(default_factory=list)


class AuditLogResponse(BaseModel):
    audit_id: str
    skill_id: str
    version: Optional[int] = None
    action: str
    actor_id: str
    details: Dict[str, Any]
    timestamp: datetime
