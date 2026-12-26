"""
MongoDB Beanie Document Models for tinyerp Skill Management System.
Implements:
1. SkillDefinitionDocument (metadata catalogue & active publication state)
2. SkillVersionDocument (immutable version snapshots with content hash & manifests)
3. SkillComponentDocument (hierarchical, composable content components)
4. SkillAuditLogDocument (audit trail for administrative governance)
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
from beanie import Document, Indexed
from pydantic import Field


class SkillDefinitionDocument(Document):
    """
    Metadata catalogue entry for a logical skill.
    Lightweight enough to load into Redis catalogue cache without loading full instructions.
    """
    skill_id: Indexed(str, unique=True)
    name: str
    description: str
    type: Indexed(str) = "domain"           # "domain" | "shared" | "utility" | "system"
    status: Indexed(str) = "draft"          # "draft" | "published" | "archived"
    active_version: Optional[int] = None    # Points to currently active published version
    tags: List[str] = Field(default_factory=list)
    triggers: List[str] = Field(default_factory=list)
    capabilities: List[str] = Field(default_factory=list)
    dependencies: List[str] = Field(default_factory=list)  # e.g. ["shared.writing_rules", "shared.response_rules"]
    allowed_modes: List[str] = Field(default_factory=list)
    priority: int = 100
    root_component_ids: List[str] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "skills"
        indexes = [
            "skill_id",
            "status",
            "type",
            [("status", 1), ("type", 1)],
            [("tags", 1)],
            [("triggers", 1)],
        ]


class SkillVersionDocument(Document):
    """
    Immutable published version snapshot or editable draft version.
    Published versions are completely frozen and cannot be mutated.
    """
    version_id: Indexed(str, unique=True)   # Format: "{skill_id}:v{version}"
    skill_id: Indexed(str)
    version: int = 1
    status: Indexed(str) = "published"      # "draft" | "published" | "archived"
    metadata: Dict[str, Any] = Field(default_factory=dict)
    manifest: Dict[str, Any] = Field(default_factory=dict)  # component_ids mapped to exact component versions
    resolved_dependencies: Dict[str, int] = Field(default_factory=dict)  # dep_id -> version pinned
    content_hash: str = ""                  # SHA-256 hash of entire component tree for integrity
    published_by: str = "system"
    published_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "skill_versions"
        indexes = [
            "version_id",
            "skill_id",
            [("skill_id", 1), ("version", 1)],
            [("skill_id", 1), ("status", 1)],
        ]


class SkillComponentDocument(Document):
    """
    Hierarchical, composable skill component.
    Can represent core instructions, operations, templates, rubrics, examples, or workflows.
    """
    composite_id: Indexed(str, unique=True)  # Format: "{component_id}:v{version}"
    component_id: Indexed(str)
    version: int = 1
    skill_id: Indexed(str)
    component_type: Indexed(str)             # core, operation, instruction, workflow, template, rubric, example, etc.
    name: str
    description: str = ""
    status: str = "published"                # "draft" | "published" | "archived"
    content: str = ""                        # Textual instructions, template markdown, example content
    structured_data: Dict[str, Any] = Field(default_factory=dict) # criteria, tags, triggers, template rules
    relationships: List[Dict[str, Any]] = Field(default_factory=list) # contains, uses_template, uses_rubric, etc.
    order: int = 0
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "skill_components"
        indexes = [
            "composite_id",
            "component_id",
            "skill_id",
            "component_type",
            [("skill_id", 1), ("version", 1)],
            [("component_id", 1), ("version", 1)],
            [("skill_id", 1), ("component_type", 1)],
        ]


class SkillAuditLogDocument(Document):
    """
    Audit log record tracking all administrative changes, publications, rollbacks, and archival.
    """
    audit_id: Indexed(str, unique=True)
    skill_id: Indexed(str)
    version: Optional[int] = None
    action: Indexed(str)                     # create_draft, publish, rollback, archive, update_component
    actor_id: str = "admin"
    details: Dict[str, Any] = Field(default_factory=dict)
    timestamp: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "skill_audit_logs"
        indexes = [
            "skill_id",
            "action",
            "timestamp",
            [("skill_id", 1), ("timestamp", -1)],
        ]
