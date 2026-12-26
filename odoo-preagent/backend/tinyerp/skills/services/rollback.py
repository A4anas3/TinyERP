"""
Rollback Service for tinyerp Skill System.
Safely reactivates a previously published immutable version snapshot without rewriting history.
"""

import logging
from typing import Dict, Any
from tinyerp.skills.repository import skill_repo
from tinyerp.skills.cache import skill_cache
from tinyerp.skills.exceptions import (
    SkillNotFoundException,
    SkillVersionNotFoundException,
    InvalidPublicationStateException,
)
from tinyerp.skills.metrics import skill_metrics

logger = logging.getLogger(__name__)


class RollbackService:
    def __init__(self, repo=skill_repo, cache=skill_cache, metrics=skill_metrics):
        self.repo = repo
        self.cache = cache
        self.metrics = metrics

    async def rollback_skill(
        self,
        skill_id: str,
        target_version: int,
        actor_id: str = "admin",
        reason: str = "Administrative rollback",
    ) -> Dict[str, Any]:
        """
        Rollback active version pointer to a previously published version.
        """
        skill = await self.repo.get_skill_or_none(skill_id)
        if not skill:
            raise SkillNotFoundException(skill_id)

        # 1. Verify target version exists and is published
        version_doc = await self.repo.get_version(skill_id, target_version)
        if version_doc.status != "published":
            raise InvalidPublicationStateException(
                f"Cannot rollback to version {target_version}: status is '{version_doc.status}', expected 'published'."
            )

        previous_version = skill.active_version

        # 2. Update active version pointer in MongoDB
        skill.active_version = target_version
        skill.status = "published"
        await self.repo.update_skill(skill)

        # 3. Invalidate Redis cache across distributed instances
        try:
            await self.cache.invalidate_skill(skill_id)
        except Exception as e:
            logger.warning(f"[RollbackService] Cache invalidation warning for {skill_id}: {e}")

        # 4. Audit trail
        await self.repo.record_audit(
            skill_id=skill_id,
            version=target_version,
            action="rollback",
            actor_id=actor_id,
            details={
                "previous_version": previous_version,
                "target_version": target_version,
                "reason": reason,
            },
        )

        self.metrics.rollback_total += 1
        logger.info(
            f"[RollbackService] Successfully rolled back skill '{skill_id}' from v{previous_version} to v{target_version}."
        )

        return {
            "skill_id": skill_id,
            "active_version": target_version,
            "previous_version": previous_version,
            "status": "published",
            "message": f"Skill '{skill_id}' rolled back to version {target_version}.",
        }


# Global singleton instance
rollback_service = RollbackService()
