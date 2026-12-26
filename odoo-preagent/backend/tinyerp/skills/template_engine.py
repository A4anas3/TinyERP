"""
Template Selection Engine for tinyerp Skill System.
Performs deterministic metadata-based template resolution for domain tasks.
"""

import logging
from typing import Any, Dict, List, Optional
from tinyerp.skills.models import SkillComponentDocument

logger = logging.getLogger(__name__)


class TemplateEngine:
    """
    Evaluates topic and intent against MongoDB-stored template components.
    Selects the most suitable template deterministically without hardcoded Python rules.
    """

    def select_template(
        self,
        templates: List[SkillComponentDocument],
        topic: Optional[str] = None,
        request_text: Optional[str] = None,
    ) -> Optional[SkillComponentDocument]:
        """
        Scores candidate template components based on tags, categories, triggers, and priority.
        Returns the top matching template or default template if available.
        """
        if not templates:
            return None

        search_corpus = f"{topic or ''} {request_text or ''}".lower()
        scored: List[tuple[float, int, SkillComponentDocument]] = []

        default_template: Optional[SkillComponentDocument] = None

        for tmpl in templates:
            data = tmpl.structured_data or {}
            tags = [t.lower() for t in data.get("tags", [])]
            categories = [c.lower() for c in data.get("categories", [])]
            triggers = [tr.lower() for tr in data.get("triggers", [])]
            priority = data.get("priority", tmpl.order or 100)
            is_default = data.get("is_default", False)

            if is_default and not default_template:
                default_template = tmpl

            score = 0.0

            # Match triggers (highest weight)
            for tr in triggers:
                if tr in search_corpus:
                    score += 0.5
                    break

            # Match categories
            for cat in categories:
                if cat in search_corpus:
                    score += 0.4
                    break

            # Match tags
            for tg in tags:
                if tg in search_corpus:
                    score += 0.25

            # Name or description match
            if tmpl.name.lower() in search_corpus:
                score += 0.3

            if score > 0.0:
                scored.append((score, priority, tmpl))

        if scored:
            # Sort deterministically: highest score first, then highest priority, then component_id
            scored.sort(key=lambda x: (-x[0], -x[1], x[2].component_id))
            return scored[0][2]

        return default_template


# Global singleton instance
template_engine = TemplateEngine()
