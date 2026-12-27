"""Skills bundled in `skills_md/`, used when the MongoDB skill registry is not configured."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, Optional

import yaml

SKILLS_DIR = Path(__file__).resolve().parents[2] / "skills_md"
# Loaded by the generate_svg tool itself, never by the chat agent.
INTERNAL_SKILLS = frozenset({"generate-svg"})


@lru_cache(maxsize=1)
def bundled_skills() -> Dict[str, Dict[str, Any]]:
    """Map skill id to its front matter plus `instructions`."""
    skills: Dict[str, Dict[str, Any]] = {}
    for path in sorted(SKILLS_DIR.glob("*/SKILL.md")):
        _, header, body = path.read_text(encoding="utf-8").split("---", 2)
        meta = yaml.safe_load(header) or {}
        skill_id = path.parent.name
        skills[skill_id] = {
            "skill_id": skill_id,
            "name": meta.get("name") or skill_id,
            "description": meta.get("description") or "",
            "triggers": meta.get("triggers") or [],
            "tags": meta.get("tags") or [],
            "instructions": body.strip(),
        }
    return skills


def chat_skills() -> list[Dict[str, Any]]:
    return [skill for skill_id, skill in bundled_skills().items() if skill_id not in INTERNAL_SKILLS]


def chat_skill_instructions(skill_id: str) -> Optional[str]:
    # Dictionary lookup only: a model-supplied id is never used as a file path.
    if skill_id in INTERNAL_SKILLS:
        return None
    skill = bundled_skills().get(skill_id)
    return skill["instructions"] if skill else None
