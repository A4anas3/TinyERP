"""Lightweight runtime limits replacing the old low-engine settings module."""
from __future__ import annotations
from dataclasses import dataclass, field


@dataclass
class _Runtime:
    request_dedup_ttl_seconds: int = 900
    run_timeout_seconds: int = 1800
    recent_conversation_ttl_seconds: int = 86400
    recent_conversation_max_messages: int = 40
    recent_conversation_max_turns: int = 40
    max_input_images: int = 5
    max_photos_per_request: int = 5
    max_image_bytes: int = 8 * 1024 * 1024
    max_photo_size_bytes: int = 8 * 1024 * 1024
    max_total_image_bytes: int = 20 * 1024 * 1024
    run_token_budget: int = 1_000_000
    delegated_token_budget: int = 1_000_000
    document_token_budget: int = 500_000
    final_token_reserve: int = 12_000


@dataclass
class _AgentSettings:
    runtime: _Runtime = field(default_factory=_Runtime)


agent_settings = _AgentSettings()
