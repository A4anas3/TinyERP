"""Shared Pydantic schemas for TinyERP backend helpers."""
from __future__ import annotations
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class WebSearchResult(BaseModel):
    title: str = ""
    url: str = ""
    snippet: str = ""
    metadata: Dict[str, Any] = Field(default_factory=dict)
