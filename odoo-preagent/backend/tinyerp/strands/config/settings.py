"""YAML Configuration Loader for `tinyerp_Strands`."""

from __future__ import annotations

import os
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Literal, Optional
from zoneinfo import ZoneInfo

import yaml
from pydantic import BaseModel, Field

_DEFAULT_YAML_PATH = Path(__file__).with_name("strands_config.yaml")


class StrandsModelConfig(BaseModel):
    provider: str = "litellm_proxy"
    base_url: str = "http://127.0.0.1:4001/v1"
    model_id: str = "main-agent"
    fallback_model_id: str = "gemini-3.5-flash-lite"
    temperature: float = 0.2
    max_tokens: int = 150000
    svg_model_id: Optional[str] = "svg-diagram"
    svg_complex_model_id: Optional[str] = "svg-diagram-complex"
    svg_max_tokens: int = 50000
    svg_timeout_seconds: float = 600.0
    timeout_seconds: float = 300.0
    stream: bool = True


class StrandsRuntimeConfig(BaseModel):
    default_mode: Literal["agents_as_tools", "swarm", "graph", "single"] = "agents_as_tools"
    allow_all_tools: bool = True
    enable_skill_catalog_prompt: bool = True
    conversation_window_size: int = 100
    max_iterations: int = Field(default=100, ge=1)
    truncate_tool_results: bool = False
    swarm_max_handoffs: int = 12
    swarm_max_iterations: int = 16
    swarm_execution_timeout_seconds: float = 1800.0
    swarm_node_timeout_seconds: float = 300.0
    graph_execution_timeout_seconds: float = 1800.0
    graph_node_timeout_seconds: float = 300.0
    max_run_history: int = Field(default=200, ge=1)
    completed_run_ttl_seconds: int = Field(default=1800, gt=0)
    run_timeout_seconds: float = Field(default=1800, gt=0)
    max_concurrent_runs: int = Field(default=20, ge=1)
    max_concurrent_runs_per_user: int = Field(default=2, ge=1)
    max_parallel_specialists: int = Field(default=5, ge=1)


class StrandsMemoryConfig(BaseModel):
    enable_session_memory: bool = True
    session_backend: Literal["mongo", "file"] = "mongo"
    session_collection: str = "strands_session_snapshots"
    session_cache_ttl_seconds: int = 86400
    session_storage_dir: str = ""
    conversation_manager_type: Literal["summarizing", "sliding_window"] = "summarizing"
    summary_ratio: float = 0.35
    preserve_recent_messages: int = 10
    enable_soul_memory: bool = True
    enable_long_term_memory: bool = True
    enable_post_run_extraction: bool = True
    memory_max_search_results: int = 5
    inject_memory_prompt: bool = True
    max_injected_memory_chars: int = 20000


class StrandsOrchestratorConfig(BaseModel):
    agent_id: str = "strands_master_orchestrator"
    name: str = "TinyERP Multi-Agent Orchestrator"
    description: str = ""
    model_id: str = "main-agent"
    tools: List[str] = Field(default_factory=list)
    system_prompt: str = ""
    # Replaces system_prompt for callers with this role.
    role_prompts: Dict[str, str] = Field(default_factory=dict)


class StrandsSpecialistConfig(BaseModel):
    name: str
    tool_name: str
    description: str = ""
    model_id: Optional[str] = None
    tools: List[str] = Field(default_factory=list)
    system_prompt: str = ""


class StrandsEngineSettings(BaseModel):
    model: StrandsModelConfig = Field(default_factory=StrandsModelConfig)
    runtime: StrandsRuntimeConfig = Field(default_factory=StrandsRuntimeConfig)
    memory: StrandsMemoryConfig = Field(default_factory=StrandsMemoryConfig)
    react_prompt_block: str = ""
    orchestrator: StrandsOrchestratorConfig = Field(default_factory=StrandsOrchestratorConfig)
    specialists: Dict[str, StrandsSpecialistConfig] = Field(default_factory=dict)

    def render_prompt(self, template: str) -> str:
        """Substitutes `{react_prompt_block}` and `{now_ist}` into an agent system prompt template."""
        block = (self.react_prompt_block or "").strip()
        now = datetime.now(ZoneInfo("Asia/Kolkata")).strftime("%A, %d %B %Y, %H:%M IST")
        return (template or "").replace("{react_prompt_block}", block).replace("{now_ist}", now).strip()


@lru_cache(maxsize=4)
def get_strands_settings(config_path: Optional[str] = None) -> StrandsEngineSettings:
    """Loads Strands YAML settings and applies LiteLLM Proxy environment overrides."""
    target = Path(config_path) if config_path else Path(os.getenv("STRANDS_CONFIG_PATH") or _DEFAULT_YAML_PATH)
    raw = yaml.safe_load(target.read_text(encoding="utf-8")) or {}
    settings = StrandsEngineSettings.model_validate(raw)

    env_base = (os.getenv("LITELLM_PROXY_URL") or "").strip()
    if env_base:
        settings.model.base_url = env_base.rstrip("/")

    env_model = (os.getenv("STRANDS_PRIMARY_MODEL") or os.getenv("LITELLM_PRIMARY_MODEL") or "").strip()
    if env_model:
        settings.model.model_id = env_model
        settings.orchestrator.model_id = env_model

    return settings


strands_settings = get_strands_settings()
