"""
Asynchronous Redis Cache Service for tinyerp Skill System.
Implements:
- Layer 1: Catalogue Cache (lightweight published metadata)
- Layer 2: Immutable Content Cache (pinned component versions)
- Layer 3: Resolved Dependency & Manifest Cache
- Generation-based cross-instance cache invalidation
- Configurable TTLs with jitter to prevent cache stampedes
- In-flight request coalescing
- Graceful degradation: falls back to MongoDB if Redis is unavailable.
"""

import json
import random
import asyncio
import logging
import time
from typing import Any, Dict, List, Optional, Tuple
from tinyerp.core.config.settings import settings
from tinyerp.core.database.redis import get_redis_client

logger = logging.getLogger(__name__)

# Cache Key Conventions
KEY_GENERATION = "skills:publication-generation"
KEY_CATALOGUE = "skills:catalogue:gen:{generation}"
KEY_COMPONENT = "skills:content:{component_id}:v{version}"
KEY_ACTIVE_COMPONENTS = "skills:active_components:{skill_id}"
KEY_MANIFEST = "skills:manifest:{skill_id}:v{version}"
KEY_DEPENDENCIES = "skills:resolved_deps:{skill_id}:v{version}"


class SkillCacheService:
    def __init__(self):
        self._in_flight_locks: Dict[str, asyncio.Lock] = {}
        self._meta_lock = asyncio.Lock()
        # Short in-process L0 cache keyed by skill_id -> (generation, expires_at, payload_dict)
        self._l0_active_components: Dict[str, Tuple[int, float, Dict[str, Any]]] = {}

    def _apply_jitter(self, base_ttl: int) -> int:
        """Applies random jitter to avoid thundering herd / synchronized expiry."""
        jitter = settings.cache.ttl_jitter_seconds
        if jitter <= 0 or base_ttl <= jitter:
            return base_ttl
        return base_ttl + random.randint(-jitter, jitter)

    async def get_coalesce_lock(self, key: str) -> asyncio.Lock:
        """Returns or creates a lock for coalescing simultaneous reads for the same key."""
        async with self._meta_lock:
            if key not in self._in_flight_locks:
                self._in_flight_locks[key] = asyncio.Lock()
            return self._in_flight_locks[key]

    # ── Generation Management ──────────────────────────────────────────────────

    async def get_current_generation(self) -> int:
        """Fetches the current publication generation integer."""
        if not settings.cache.enabled:
            return 1
        try:
            r = get_redis_client()
            gen_val = await r.get(KEY_GENERATION)
            return int(gen_val) if gen_val else 1
        except Exception as e:
            logger.warning(f"[SkillCache] Failed to get publication generation: {e}")
            return 1

    async def bump_publication_generation(self) -> int:
        """
        Increments publication generation.
        Instantly and safely invalidates catalogue cache across ALL distributed FastAPI workers.
        """
        if not settings.cache.enabled:
            return 1
        try:
            r = get_redis_client()
            new_gen = await r.incr(KEY_GENERATION)
            logger.info(f"[SkillCache] Bumped publication generation to {new_gen}.")
            return new_gen
        except Exception as e:
            logger.warning(f"[SkillCache] Failed to bump generation in Redis: {e}")
            return 1

    # ── Layer 1: Catalogue Cache ──────────────────────────────────────────────

    async def get_catalogue(self) -> Optional[List[Dict[str, Any]]]:
        """Reads published skill catalogue from Redis."""
        if not settings.cache.enabled:
            return None
        try:
            gen = await self.get_current_generation()
            key = KEY_CATALOGUE.format(generation=gen)
            r = get_redis_client()
            data = await r.get(key)
            if data:
                return json.loads(data)
            return None
        except Exception as e:
            logger.warning(f"[SkillCache] Catalogue cache read failed: {e}")
            return None

    async def set_catalogue(self, catalogue_data: List[Dict[str, Any]]) -> None:
        """Stores published skill catalogue in Redis with TTL and jitter."""
        if not settings.cache.enabled:
            return
        try:
            gen = await self.get_current_generation()
            key = KEY_CATALOGUE.format(generation=gen)
            ttl = self._apply_jitter(settings.cache.catalogue_ttl_seconds)
            r = get_redis_client()
            await r.set(key, json.dumps(catalogue_data), ex=ttl)
        except Exception as e:
            logger.warning(f"[SkillCache] Catalogue cache write failed: {e}")

    # ── Layer 2: Component Content Cache ──────────────────────────────────────

    async def get_component_content(self, component_id: str, version: int) -> Optional[Dict[str, Any]]:
        """Reads immutable component content from Redis."""
        if not settings.cache.enabled:
            return None
        try:
            key = KEY_COMPONENT.format(component_id=component_id, version=version)
            r = get_redis_client()
            data = await r.get(key)
            if data:
                parsed = json.loads(data)
                if isinstance(parsed, dict) and "component_id" in parsed:
                    return parsed
            return None
        except Exception as e:
            logger.warning(f"[SkillCache] Component cache read failed ({component_id}:v{version}): {e}")
            return None

    async def batch_get_component_contents(
        self,
        specs: List[Tuple[str, int]],
    ) -> Tuple[Dict[str, Dict[str, Any]], List[Tuple[str, int]]]:
        """
        Pipelined batch read for multiple components.
        Returns: (found_map: {composite_id: dict}, missing_specs: [(cid, ver)])
        """
        if not specs:
            return {}, []
        if not settings.cache.enabled:
            return {}, list(specs)

        found_map: Dict[str, Dict[str, Any]] = {}
        missing_specs: List[Tuple[str, int]] = []

        try:
            r = get_redis_client()
            pipe = r.pipeline(transaction=False)
            keys = [KEY_COMPONENT.format(component_id=cid, version=ver) for cid, ver in specs]
            for k in keys:
                pipe.get(k)
            raw_results = await pipe.execute()

            for (cid, ver), raw_data in zip(specs, raw_results):
                composite_id = f"{cid}:v{ver}"
                if not raw_data:
                    missing_specs.append((cid, ver))
                    continue
                try:
                    parsed = json.loads(raw_data)
                    if isinstance(parsed, dict) and "component_id" in parsed:
                        found_map[composite_id] = parsed
                    else:
                        logger.warning(f"[SkillCache] Malformed cached component for {composite_id}; treating as miss.")
                        missing_specs.append((cid, ver))
                except Exception as parse_err:
                    logger.warning(f"[SkillCache] Corrupt JSON in cache for {composite_id}: {parse_err}")
                    missing_specs.append((cid, ver))

            return found_map, missing_specs
        except Exception as e:
            logger.warning(f"[SkillCache] Redis pipeline batch_get_component_contents failed: {e}; falling back to DB.")
            return {}, list(specs)

    async def batch_set_component_contents(
        self,
        items: List[Tuple[str, int, Dict[str, Any]]],
    ) -> None:
        """
        Pipelined batch write to populate Redis Layer 2 for multiple immutable components.
        """
        if not items or not settings.cache.enabled:
            return
        try:
            r = get_redis_client()
            pipe = r.pipeline(transaction=False)
            ttl = self._apply_jitter(settings.cache.content_ttl_seconds)
            for cid, ver, data in items:
                key = KEY_COMPONENT.format(component_id=cid, version=ver)
                pipe.set(key, json.dumps(data), ex=ttl)
            await pipe.execute()
        except Exception as e:
            logger.warning(f"[SkillCache] Redis pipeline batch_set_component_contents failed: {e}")

    async def set_component_content(self, component_id: str, version: int, data: Dict[str, Any]) -> None:
        """Caches immutable component content in Redis."""
        if not settings.cache.enabled:
            return
        try:
            key = KEY_COMPONENT.format(component_id=component_id, version=version)
            ttl = self._apply_jitter(settings.cache.content_ttl_seconds)
            r = get_redis_client()
            await r.set(key, json.dumps(data), ex=ttl)
        except Exception as e:
            logger.warning(f"[SkillCache] Component cache write failed ({component_id}:v{version}): {e}")

    # ── Layer 3: Manifest & Resolved Dependencies ─────────────────────────────

    async def get_manifest(self, skill_id: str, version: int) -> Optional[Dict[str, Any]]:
        if not settings.cache.enabled:
            return None
        try:
            key = KEY_MANIFEST.format(skill_id=skill_id, version=version)
            r = get_redis_client()
            data = await r.get(key)
            if data:
                parsed = json.loads(data)
                if isinstance(parsed, dict):
                    return parsed
            return None
        except Exception as e:
            logger.warning(f"[SkillCache] Manifest cache read failed: {e}")
            return None

    async def batch_get_manifests(
        self,
        specs: List[Tuple[str, int]],
    ) -> Tuple[Dict[str, Dict[str, Any]], List[Tuple[str, int]]]:
        """
        Pipelined batch read for manifests.
        Returns: (found_manifests: {"{sid}:v{ver}": dict}, missing_specs: [(sid, ver)])
        """
        if not specs:
            return {}, []
        if not settings.cache.enabled:
            return {}, list(specs)

        found: Dict[str, Dict[str, Any]] = {}
        missing: List[Tuple[str, int]] = []

        try:
            r = get_redis_client()
            pipe = r.pipeline(transaction=False)
            for sid, ver in specs:
                pipe.get(KEY_MANIFEST.format(skill_id=sid, version=ver))
            results = await pipe.execute()

            for (sid, ver), raw in zip(specs, results):
                k = f"{sid}:v{ver}"
                if not raw:
                    missing.append((sid, ver))
                    continue
                try:
                    parsed = json.loads(raw)
                    if isinstance(parsed, dict):
                        found[k] = parsed
                    else:
                        missing.append((sid, ver))
                except Exception:
                    missing.append((sid, ver))
            return found, missing
        except Exception as e:
            logger.warning(f"[SkillCache] batch_get_manifests failed: {e}")
            return {}, list(specs)

    async def batch_set_manifests(
        self,
        items: List[Tuple[str, int, Dict[str, Any]]],
    ) -> None:
        """Pipelined batch write for manifests."""
        if not items or not settings.cache.enabled:
            return
        try:
            r = get_redis_client()
            pipe = r.pipeline(transaction=False)
            ttl = self._apply_jitter(settings.cache.manifest_ttl_seconds)
            for sid, ver, manifest in items:
                key = KEY_MANIFEST.format(skill_id=sid, version=ver)
                pipe.set(key, json.dumps(manifest), ex=ttl)
            await pipe.execute()
        except Exception as e:
            logger.warning(f"[SkillCache] batch_set_manifests failed: {e}")

    async def set_manifest(self, skill_id: str, version: int, manifest: Dict[str, Any]) -> None:
        if not settings.cache.enabled:
            return
        try:
            key = KEY_MANIFEST.format(skill_id=skill_id, version=version)
            ttl = self._apply_jitter(settings.cache.manifest_ttl_seconds)
            r = get_redis_client()
            await r.set(key, json.dumps(manifest), ex=ttl)
        except Exception as e:
            logger.warning(f"[SkillCache] Manifest cache write failed: {e}")

    # ── Active-Version Markdown Cache (Only Active Version Cached) ────────────

    async def get_active_components(
        self,
        skill_id: str,
        expected_version: Optional[int] = None,
    ) -> Optional[List[Dict[str, Any]]]:
        """
        Reads ONLY the active published version's component Markdown bundle from L0/Redis.
        If Redis contains a stale version (`version != expected_version`), evicts it immediately.
        """
        if not settings.cache.enabled or not skill_id:
            return None

        gen = await self.get_current_generation()
        now = time.monotonic()
        l0_entry = self._l0_active_components.get(skill_id)
        if l0_entry is not None:
            cached_gen, expires_at, payload = l0_entry
            if cached_gen == gen and now < expires_at:
                cached_ver = int(payload.get("version") or 0)
                if expected_version is None or cached_ver == int(expected_version):
                    comps = payload.get("components")
                    if isinstance(comps, list):
                        return comps
            self._l0_active_components.pop(skill_id, None)

        try:
            key = KEY_ACTIVE_COMPONENTS.format(skill_id=skill_id)
            r = get_redis_client()
            raw = await r.get(key)
            if not raw:
                return None
            parsed = json.loads(raw)
            if not isinstance(parsed, dict) or not isinstance(parsed.get("components"), list):
                await r.delete(key)
                return None

            cached_ver = int(parsed.get("version") or 0)
            if expected_version is not None and cached_ver != int(expected_version):
                # Stale active version found — evict cleanly so only current active version stays cached
                await r.delete(key)
                return None

            self._l0_active_components[skill_id] = (gen, time.monotonic() + 3.0, parsed)
            return parsed["components"]
        except Exception as e:
            logger.warning(f"[SkillCache] Active components cache read failed ({skill_id}): {e}")
            return None

    async def set_active_components(
        self,
        skill_id: str,
        version: int,
        components: List[Dict[str, Any]],
    ) -> None:
        """Caches ONLY the active version's Markdown component bundle for `skill_id`."""
        if not settings.cache.enabled or not skill_id or not isinstance(version, int) or version <= 0:
            return
        payload = {"version": int(version), "components": list(components)}
        gen = await self.get_current_generation()
        self._l0_active_components[skill_id] = (gen, time.monotonic() + 3.0, payload)
        try:
            key = KEY_ACTIVE_COMPONENTS.format(skill_id=skill_id)
            ttl = self._apply_jitter(settings.cache.content_ttl_seconds)
            r = get_redis_client()
            await r.set(key, json.dumps(payload), ex=ttl)
        except Exception as e:
            logger.warning(f"[SkillCache] Active components cache write failed ({skill_id}:v{version}): {e}")

    # ── Invalidation ──────────────────────────────────────────────────────────

    async def invalidate_skill(self, skill_id: str) -> None:
        """
        Evicts cached active-version Markdown for `skill_id` and bumps publication generation
        so all workers invalidate L0 memory + catalogue caches on publish, rollback, edit, or archive.
        """
        if skill_id:
            self._l0_active_components.pop(skill_id, None)
            try:
                r = get_redis_client()
                await r.delete(KEY_ACTIVE_COMPONENTS.format(skill_id=skill_id))
            except Exception as e:
                logger.warning(f"[SkillCache] Failed deleting active component cache for {skill_id}: {e}")
        await self.bump_publication_generation()


# Global singleton instance
skill_cache = SkillCacheService()
