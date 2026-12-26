"""
Skill Registry for tinyerp Skill Management System.
Maintains the metadata catalogue, coordinates Layer 1 Redis cache, and performs fast candidate lookups.
"""

import logging
import time
from typing import Any, Dict, List, Optional
from tinyerp.skills.repository import skill_repo
from tinyerp.skills.cache import skill_cache
from tinyerp.skills.metrics import skill_metrics

logger = logging.getLogger(__name__)


class SkillRegistry:
    """
    High-performance skill catalogue registry with Redis Layer 1 caching.
    """

    def __init__(self, repo=skill_repo, cache=skill_cache, metrics=skill_metrics):
        self.repo = repo
        self.cache = cache
        self.metrics = metrics
        self._l0_catalogue: Optional[List[Dict[str, Any]]] = None
        self._l0_expires_at: float = 0.0

    def invalidate_local_cache(self) -> None:
        """Clears the local in-process L0 catalogue cache immediately."""
        self._l0_catalogue = None
        self._l0_expires_at = 0.0

    async def get_catalogue(self, force_refresh: bool = False) -> List[Dict[str, Any]]:
        """
        Retrieves published skill catalogue.
        Uses a short 3s in-process L0 cache to avoid thundering-herd Redis fetches under load,
        falling back to Redis Layer 1 cache and MongoDB.
        """
        now = time.monotonic()
        if not force_refresh and self._l0_catalogue is not None and now < self._l0_expires_at:
            self.metrics.record_catalogue_hit()
            return self._l0_catalogue

        if not force_refresh:
            cached = await self.cache.get_catalogue()
            if cached is not None:
                self.metrics.record_catalogue_hit()
                self._l0_catalogue = cached
                self._l0_expires_at = time.monotonic() + 3.0
                return cached

        # Cache miss or forced refresh
        self.metrics.record_catalogue_miss()
        lock = await self.cache.get_coalesce_lock("catalogue_refresh")
        async with lock:
            # Double check after acquiring lock
            if not force_refresh:
                cached = await self.cache.get_catalogue()
                if cached is not None:
                    self._l0_catalogue = cached
                    self._l0_expires_at = time.monotonic() + 3.0
                    return cached

            catalogue = await self.repo.get_published_catalogue()
            await self.cache.set_catalogue(catalogue)
            self._l0_catalogue = catalogue
            self._l0_expires_at = time.monotonic() + 3.0
            return catalogue

    async def get_skill_metadata(self, skill_id: str) -> Optional[Dict[str, Any]]:
        """Finds published skill metadata from catalogue by skill_id."""
        catalogue = await self.get_catalogue()
        for item in catalogue:
            if item.get("skill_id") == skill_id:
                return item
        return None

    async def find_candidate_skills(
        self,
        request_text: str,
        task_mode: Optional[str] = None,
        catalogue: Optional[List[Dict[str, Any]]] = None,
    ) -> List[Dict[str, Any]]:
        """
        Scans published metadata catalogue (triggers, tags, capabilities, name) for candidate matches.
        """
        catalogue = catalogue if catalogue is not None else await self.get_catalogue()
        req_lower = request_text.lower()
        candidates = []

        for item in catalogue:
            score = 0.0
            skill_id = item.get("skill_id", "").lower()
            name = item.get("name", "").lower()
            desc = item.get("description", "").lower()
            triggers = [t.lower() for t in item.get("triggers", [])]
            tags = [t.lower() for t in item.get("tags", [])]
            capabilities = [c.lower() for c in item.get("capabilities", [])]
            allowed_modes = [m.lower() for m in item.get("allowed_modes", [])]

            # 1. Exact trigger match
            for t in triggers:
                if t in req_lower:
                    score += 0.5
                    break

            # 2. Skill ID or name match
            if skill_id in req_lower or name in req_lower:
                score += 0.4

            # 3. Task mode match
            if task_mode:
                mode_lower = task_mode.lower()
                if mode_lower in allowed_modes or mode_lower in capabilities:
                    score += 0.3
                elif mode_lower in triggers or mode_lower in tags:
                    score += 0.2

            # 4. Tags & capabilities overlap
            for tag in tags:
                if tag in req_lower:
                    score += 0.15
                    break
            for cap in capabilities:
                if cap in req_lower:
                    score += 0.15
                    break

            if score > 0.0:
                candidates.append({**item, "_score": min(score, 1.0)})

        # Sort deterministically by score descending, then priority descending, then skill_id ascending
        candidates.sort(key=lambda x: (-x["_score"], -x.get("priority", 100), x["skill_id"]))
        return candidates

    async def get_active_components(
        self,
        skill_id: str,
        version: Optional[int] = None,
        repo: Any = None,
    ) -> List[Dict[str, Any]]:
        """
        Loads ONLY the active published version's component Markdown records for `skill_id`,
        serving from L0/Redis (`skills:active_components:{skill_id}`) when using the live repository.
        """
        target_repo = repo or self.repo
        is_default_repo = target_repo is self.repo or type(target_repo).__name__ == "SkillRepository"

        active_ver = version if (isinstance(version, int) and version > 0) else None
        if active_ver is None:
            if is_default_repo:
                meta = await self.get_skill_metadata(skill_id)
                active_ver = meta.get("active_version") if meta else None
            if active_ver is None:
                try:
                    active_ver = await target_repo.get_active_version(skill_id)
                except Exception:
                    skill = await target_repo.get_skill_or_none(skill_id) if hasattr(target_repo, "get_skill_or_none") else None
                    active_ver = skill.active_version if skill else None

        if not isinstance(active_ver, int) or active_ver <= 0:
            return []

        if is_default_repo:
            cached = await self.cache.get_active_components(skill_id, expected_version=active_ver)
            if cached is not None:
                return cached

        raw_comps = await target_repo.list_components_for_skill(
            skill_id,
            version=active_ver,
            status="published",
        )
        if not raw_comps:
            raw_comps = await target_repo.list_components_for_skill(
                skill_id,
                version=active_ver,
            )

        serialized: List[Dict[str, Any]] = []
        for comp in raw_comps or []:
            if isinstance(comp, dict):
                serialized.append(dict(comp))
            else:
                content = getattr(comp, "content", None)
                if not content:
                    continue
                serialized.append(
                    {
                        "component_id": getattr(comp, "component_id", ""),
                        "component_type": getattr(comp, "component_type", "core"),
                        "order": getattr(comp, "order", 0) or 0,
                        "version": getattr(comp, "version", active_ver) or active_ver,
                        "status": getattr(comp, "status", "published"),
                        "content": content,
                    }
                )

        serialized.sort(key=lambda c: (int(c.get("order") or 0), str(c.get("component_id") or "")))
        if is_default_repo and serialized:
            await self.cache.set_active_components(skill_id, active_ver, serialized)
        return serialized

    async def get_skill_instructions(self, skill_id: str) -> Optional[str]:
        """Retrieves flattened published instructions for a skill using active-version cache."""
        comps = await self.get_active_components(skill_id)
        if not comps:
            return None
        meta = await self.get_skill_metadata(skill_id)
        root_ids = list(meta.get("root_component_ids") or []) if meta else []
        if root_ids:
            by_id = {str(c.get("component_id") or ""): c for c in comps}
            ordered = [by_id[cid] for cid in root_ids if cid in by_id]
            parts = [str(c.get("content") or "").strip() for c in (ordered or comps) if str(c.get("content") or "").strip()]
        else:
            parts = [str(c.get("content") or "").strip() for c in comps if str(c.get("content") or "").strip()]

        combined = "\n\n".join(parts).strip()
        return combined or None


# Global singleton instance
skill_registry = SkillRegistry()
