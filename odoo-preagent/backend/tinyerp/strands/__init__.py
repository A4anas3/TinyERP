"""
AWS Strands Execution Engine for TinyERP Copilot.
Standalone sibling engine under `AiAnalysis/tinyerp_Strands` configured via YAML
and powered by LiteLLM Proxy + Strands Agents (Agents-as-Tools, Swarm, Graph).
"""

from tinyerp.strands.config.settings import StrandsEngineSettings, get_strands_settings, strands_settings

__all__ = [
    "StrandsEngineSettings",
    "get_strands_settings",
    "strands_settings",
]
