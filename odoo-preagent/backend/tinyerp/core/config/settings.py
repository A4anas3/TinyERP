"""
Settings and configuration loader for tinyerp Skill Management System.
Loads global.yaml system-wide configuration with environment variable overrides.
"""

import os
from pathlib import Path
from typing import Any, Dict, Optional
import yaml
from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings


class SystemConfig(BaseModel):
    environment: str = "production"
    service_name: str = "tinyerp-ai"
    version: str = "1.0.0"


class SelectionConfig(BaseModel):
    default_strategy: str = "deterministic"
    max_selected_skills: int = 5
    confidence_threshold: float = 0.65
    enable_classifier_fallback: bool = True
    classifier_timeout_seconds: float = 4.0
    max_candidates_for_classifier: int = 0


class DependencyConfig(BaseModel):
    max_depth: int = 5
    max_total_dependencies: int = 20
    allow_missing_optional: bool = True


class ContextConfig(BaseModel):
    default_token_budget: int = 3500
    min_token_budget: int = 500
    max_token_budget: int = 8192
    chars_per_token_estimate: float = 4.0
    omit_examples_on_budget_pressure: bool = True
    never_omit_safety_rules: bool = True
    reserved_headroom_tokens: int = 1000
    global_system_rules: str = (
        "You are TinyERP Copilot, an accurate, RBAC-aware AI assistant for ERP operations.\n"
        "Strict Rules:\n"
        "1. Never fabricate ERP figures, purchase orders, invoices, inventory counts, or customer orders.\n"
        "2. Always call verified ERP read tools and let backend services compute KPIs and totals.\n"
        "3. For mutating ERP actions (approve/reject/hold/cancel), always use a two-phase preview tool and wait for explicit human approval.\n"
        "4. Respect role-based access (ADMIN vs USER) and never expose another customer's private data, tokens, or secrets.\n"
        "5. Maintain a concise, helpful, professional operations tone."
    )


class CacheConfig(BaseModel):
    enabled: bool = True
    namespace: str = "skills"
    catalogue_ttl_seconds: int = 3600
    content_ttl_seconds: int = 86400
    manifest_ttl_seconds: int = 43200
    ttl_jitter_seconds: int = 300
    request_coalescing_timeout_ms: int = 500
    redis_timeout_seconds: float = 5.0


class LimitsConfig(BaseModel):
    max_component_content_length: int = 50000
    max_components_per_skill: int = 100
    max_templates_per_operation: int = 30
    max_examples_per_operation: int = 20
    max_rubric_criteria_per_operation: int = 15


class MemoryConfig(BaseModel):
    long_term_max_chars: int = 2200
    user_max_chars: int = 1375
    soul_max_chars: int = 4000
    cache_ttl_seconds: int = 86400
    cache_enabled: bool = True
    write_behind_enabled: bool = True
    compaction_enabled: bool = True
    llm_compaction_enabled: bool = True
    persistence_policy: str = "balanced"  # "balanced" | "strict"
    stream_consumer_group: str = "memory_persistence_workers"
    stream_batch_size: int = 50
    stream_retry_limit: int = 5
    stream_key: str = "memory:stream:persistence"
    dlq_key: str = "memory:stream:dead_letter"
    min_idle_recovery_ms: int = 60000
    allow_mongo_fallback: bool = True


class SkillSystemSettings(BaseSettings):
    """
    Application settings combining global.yaml and environment variable overrides.
    """
    system: SystemConfig = Field(default_factory=SystemConfig)
    selection: SelectionConfig = Field(default_factory=SelectionConfig)
    dependency: DependencyConfig = Field(default_factory=DependencyConfig)
    context: ContextConfig = Field(default_factory=ContextConfig)
    cache: CacheConfig = Field(default_factory=CacheConfig)
    limits: LimitsConfig = Field(default_factory=LimitsConfig)
    memory: MemoryConfig = Field(default_factory=MemoryConfig)

    # Runtime database connection strings (from env)
    mongo_uri: str = Field(default="", alias="MONGO_URI")
    mongodb_uri_alt: Optional[str] = Field(default=None, alias="MONGODB_URI")
    mongodb_db: str = Field(default="tinyerp_ai", alias="MONGODB_DB")
    mongodb_database_alt: Optional[str] = Field(default=None, alias="MONGODB_DATABASE")
    redis_uri: str = Field(default="", alias="REDIS_URI")
    redis_url_alt: Optional[str] = Field(default=None, alias="REDIS_URL")

    # odoo-Auth RS256 JWT + JWKS config
    auth_service_url: str = Field(default="http://localhost:8081", alias="AUTH_SERVICE_URL")
    auth_jwks_url: str = Field(
        default="http://localhost:8081/.well-known/jwks.json",
        alias="AUTH_JWKS_URL",
    )
    auth_jwk_set_uri_alt: Optional[str] = Field(default=None, alias="AUTH_JWK_SET_URI")
    auth_issuer: str = Field(default="http://localhost:8081", alias="AUTH_ISSUER")

    # A2A and demo ERP configuration
    a2a_public_url: str = Field(default="http://localhost:8000", alias="A2A_PUBLIC_URL")
    erp_demo_seed: bool = Field(default=True, alias="ERP_DEMO_SEED")

    # Explicit memory env variable overrides
    memory_long_term_max_chars: Optional[int] = Field(default=None, alias="MEMORY_LONG_TERM_MAX_CHARS")
    memory_user_max_chars: Optional[int] = Field(default=None, alias="MEMORY_USER_MAX_CHARS")
    memory_cache_ttl_seconds: Optional[int] = Field(default=None, alias="MEMORY_CACHE_TTL_SECONDS")
    memory_write_behind_enabled: Optional[bool] = Field(default=None, alias="MEMORY_WRITE_BEHIND_ENABLED")
    memory_compaction_enabled: Optional[bool] = Field(default=None, alias="MEMORY_COMPACTION_ENABLED")
    memory_llm_compaction_enabled: Optional[bool] = Field(default=None, alias="MEMORY_LLM_COMPACTION_ENABLED")
    memory_persistence_policy: Optional[str] = Field(default=None, alias="MEMORY_PERSISTENCE_POLICY")
    memory_stream_consumer_group: Optional[str] = Field(default=None, alias="MEMORY_STREAM_CONSUMER_GROUP")
    memory_stream_batch_size: Optional[int] = Field(default=None, alias="MEMORY_STREAM_BATCH_SIZE")
    memory_stream_retry_limit: Optional[int] = Field(default=None, alias="MEMORY_STREAM_RETRY_LIMIT")

    def model_post_init(self, __context: Any) -> None:
        """Apply environment overrides to sub-configs."""
        # Unify mongo URI
        if not self.mongo_uri and self.mongodb_uri_alt:
            self.mongo_uri = self.mongodb_uri_alt
        if self.mongodb_database_alt and self.mongodb_db == "tinyerp_ai":
            self.mongodb_db = self.mongodb_database_alt
        if not self.redis_uri and self.redis_url_alt:
            self.redis_uri = self.redis_url_alt
        if self.auth_jwk_set_uri_alt and self.auth_jwks_url == "http://localhost:8081/.well-known/jwks.json":
            self.auth_jwks_url = self.auth_jwk_set_uri_alt

        # Apply memory overrides
        if self.memory_long_term_max_chars is not None:
            self.memory.long_term_max_chars = self.memory_long_term_max_chars
        if self.memory_user_max_chars is not None:
            self.memory.user_max_chars = self.memory_user_max_chars
        if self.memory_cache_ttl_seconds is not None:
            self.memory.cache_ttl_seconds = self.memory_cache_ttl_seconds
        if self.memory_write_behind_enabled is not None:
            self.memory.write_behind_enabled = self.memory_write_behind_enabled
        if self.memory_compaction_enabled is not None:
            self.memory.compaction_enabled = self.memory_compaction_enabled
        if self.memory_llm_compaction_enabled is not None:
            self.memory.llm_compaction_enabled = self.memory_llm_compaction_enabled
        if self.memory_persistence_policy is not None:
            self.memory.persistence_policy = self.memory_persistence_policy
        if self.memory_stream_consumer_group is not None:
            self.memory.stream_consumer_group = self.memory_stream_consumer_group
        if self.memory_stream_batch_size is not None:
            self.memory.stream_batch_size = self.memory_stream_batch_size
        if self.memory_stream_retry_limit is not None:
            self.memory.stream_retry_limit = self.memory_stream_retry_limit

    model_config = {
        "extra": "ignore",
        "env_file": ".env",
        "env_file_encoding": "utf-8",
    }


def _load_yaml_config() -> Dict[str, Any]:
    yaml_path = Path(__file__).parent / "global.yaml"
    if not yaml_path.exists():
        return {}
    try:
        with open(yaml_path, "r", encoding="utf-8") as f:
            data = yaml.safe_load(f)
            return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def get_skill_settings() -> SkillSystemSettings:
    """Returns singleton configured SkillSystemSettings instance."""
    yaml_data = _load_yaml_config()
    return SkillSystemSettings(**yaml_data)


# Global singleton instance
settings = get_skill_settings()
