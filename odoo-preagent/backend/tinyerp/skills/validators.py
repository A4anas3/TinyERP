"""
Validation rules and graph cycle detection for tinyerp Skill System.
"""

import re
import logging
from typing import Dict, List, Set, Tuple
from tinyerp.core.config.settings import settings
from tinyerp.skills.exceptions import (
    SkillValidationException,
    CircularDependencyException,
    MaxDependencyDepthExceededException,
)
from tinyerp.skills.schemas import VALID_COMPONENT_TYPES, VALID_RELATIONSHIP_TYPES

logger = logging.getLogger(__name__)

SKILL_ID_REGEX = re.compile(r"^[a-zA-Z0-9_\.\-]+$")


def validate_skill_identifier(skill_id: str) -> None:
    """Validate skill ID naming convention."""
    if not skill_id or len(skill_id) < 2 or len(skill_id) > 100:
        raise SkillValidationException(f"Skill ID '{skill_id}' length must be between 2 and 100 characters.")
    if not SKILL_ID_REGEX.match(skill_id):
        raise SkillValidationException(
            f"Skill ID '{skill_id}' contains invalid characters. Must be alphanumeric with '.', '_', or '-'."
        )


def validate_component_content_length(content: str) -> None:
    """Ensure component content does not exceed MongoDB/system ceiling."""
    max_len = settings.limits.max_component_content_length
    if len(content) > max_len:
        raise SkillValidationException(
            f"Component content length {len(content)} exceeds maximum limit of {max_len} characters."
        )


def detect_cycles_in_dependencies(
    root_id: str,
    dependency_graph: Dict[str, List[str]],
    max_depth: int = 5,
) -> None:
    """
    Traverses dependency graph using DFS to detect circular dependencies and verify depth limits.
    Raises CircularDependencyException if a cycle is found.
    Raises MaxDependencyDepthExceededException if max_depth is exceeded.
    """
    visited: Set[str] = set()
    recursion_stack: List[str] = []

    def dfs(current_id: str, depth: int):
        if depth > max_depth:
            raise MaxDependencyDepthExceededException(depth, max_depth)

        if current_id in recursion_stack:
            cycle_path = recursion_stack[recursion_stack.index(current_id):] + [current_id]
            raise CircularDependencyException(cycle_path)

        if current_id in visited:
            return

        visited.add(current_id)
        recursion_stack.append(current_id)

        for neighbor in dependency_graph.get(current_id, []):
            dfs(neighbor, depth + 1)

        recursion_stack.pop()

    dfs(root_id, depth=1)


def detect_cycles_in_components(
    component_graph: Dict[str, List[str]],
    max_depth: int = 8,
) -> None:
    """
    Verifies that hierarchical component containment and references are acyclic.
    """
    visited: Set[str] = set()
    rec_stack: List[str] = []

    def dfs(node: str, depth: int):
        if depth > max_depth:
            raise SkillValidationException(f"Component hierarchy depth {depth} exceeds allowed limit {max_depth}.")
        if node in rec_stack:
            cycle = rec_stack[rec_stack.index(node):] + [node]
            raise SkillValidationException(f"Component relationship cycle detected: {' -> '.join(cycle)}")
        if node in visited:
            return

        visited.add(node)
        rec_stack.append(node)
        for child in component_graph.get(node, []):
            dfs(child, depth + 1)
        rec_stack.pop()

    for comp_id in list(component_graph.keys()):
        if comp_id not in visited:
            dfs(comp_id, depth=1)


def estimate_token_count(text: str) -> int:
    """
    Conservative token count estimation.
    Uses configurable characters-per-token ratio from settings (default 4.0).
    """
    if not text:
        return 0
    ratio = settings.context.chars_per_token_estimate or 4.0
    return max(1, int(len(text) / ratio))
