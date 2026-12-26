"""Lightweight request context passed into skill loader helpers."""
from __future__ import annotations
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class ExecutionContext:
    tenant_id: str = "default"
    user_id: str = "anonymous"
    conversation_id: str = "default"
    run_id: str = ""
    roles: List[str] = field(default_factory=lambda: ["user"])
    task_mode: Optional[str] = None
    metadata: Dict[str, Any] = field(default_factory=dict)
