"""
tinyerp Skill Management Package.
"""

from tinyerp.skills.models import (
    SkillDefinitionDocument,
    SkillVersionDocument,
    SkillComponentDocument,
    SkillAuditLogDocument,
)
from tinyerp.skills.repository import SkillRepository, skill_repo
from tinyerp.skills.cache import SkillCacheService, skill_cache
from tinyerp.skills.registry import SkillRegistry, skill_registry
from tinyerp.skills.dependency_resolver import DependencyResolver, dependency_resolver
from tinyerp.skills.template_engine import TemplateEngine, template_engine
from tinyerp.skills.selector import SkillSelector, skill_selector
from tinyerp.skills.context_builder import ContextBuilder, context_builder
from tinyerp.skills.services.publication import PublicationService, publication_service
from tinyerp.skills.services.rollback import RollbackService, rollback_service
from tinyerp.skills.services.preview import PreviewService, preview_service
from tinyerp.skills.api.admin import router as admin_router
from tinyerp.skills.metrics import skill_metrics

__all__ = [
    "SkillDefinitionDocument",
    "SkillVersionDocument",
    "SkillComponentDocument",
    "SkillAuditLogDocument",
    "SkillRepository",
    "skill_repo",
    "SkillCacheService",
    "skill_cache",
    "SkillRegistry",
    "skill_registry",
    "DependencyResolver",
    "dependency_resolver",
    "TemplateEngine",
    "template_engine",
    "SkillSelector",
    "skill_selector",
    "ContextBuilder",
    "context_builder",
    "PublicationService",
    "publication_service",
    "RollbackService",
    "rollback_service",
    "PreviewService",
    "preview_service",
    "admin_router",
    "skill_metrics",
]
