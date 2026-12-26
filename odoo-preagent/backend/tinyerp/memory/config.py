"""
Configuration loader for tinyerp Memory Management System.
Binds to tinyerp global settings with environment variable fallbacks.
"""

from typing import Optional
from tinyerp.core.config.settings import settings, MemoryConfig


def get_memory_settings() -> MemoryConfig:
    """Return configured MemoryConfig instance."""
    return settings.memory


memory_settings: MemoryConfig = get_memory_settings()

__all__ = ["MemoryConfig", "get_memory_settings", "memory_settings"]
