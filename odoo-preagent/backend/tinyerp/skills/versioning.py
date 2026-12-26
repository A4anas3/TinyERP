"""
Versioning and content integrity service for tinyerp Skill System.
Computes deterministic SHA-256 hashes of components and enforces version immutability.
"""

import hashlib
import json
import logging
from typing import Any, Dict, List
from tinyerp.skills.models import SkillComponentDocument

logger = logging.getLogger(__name__)


def compute_components_content_hash(
    components: List[SkillComponentDocument],
    resolved_dependencies: Dict[str, int],
) -> str:
    """
    Computes a canonical SHA-256 hash of all components and dependency version pins.
    Used to detect unchanged content and guarantee immutable version integrity.
    """
    sorted_comps = sorted(components, key=lambda c: (c.component_type, c.order, c.component_id))
    canonical_list = []

    for c in sorted_comps:
        canonical_list.append({
            "component_id": c.component_id,
            "version": c.version,
            "component_type": c.component_type,
            "content": c.content,
            "structured_data": c.structured_data,
            "relationships": c.relationships,
            "order": c.order,
        })

    serialized = json.dumps(
        {
            "components": canonical_list,
            "dependencies": sorted(resolved_dependencies.items()),
        },
        sort_keys=True,
    )

    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()
