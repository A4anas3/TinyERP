"""
Context Builder for tinyerp Skill System.
Assembles version-pinned, hierarchical components into a structured LLM-ready context.
Enforces token budgeting, component ordering, deduplication, and Layer 2 Redis caching.
"""

import time
import logging
from typing import Any, Dict, List, Optional, Tuple
from tinyerp.core.config.settings import settings
from tinyerp.skills.repository import skill_repo
from tinyerp.skills.cache import skill_cache
from tinyerp.skills.template_engine import template_engine
from tinyerp.skills.validators import estimate_token_count
from tinyerp.skills.models import SkillComponentDocument
from tinyerp.skills.exceptions import (
    ContextBudgetExceededException,
    SkillValidationException,
    SkillNotFoundException,
    SkillVersionNotFoundException,
    SkillComponentNotFoundException,
)
from tinyerp.skills.schemas import SkillContextResponse
from tinyerp.skills.metrics import skill_metrics

logger = logging.getLogger(__name__)


class ContextBuilder:
    def __init__(
        self,
        repo=skill_repo,
        cache=skill_cache,
        tmpl_engine=template_engine,
        metrics=skill_metrics,
    ):
        self.repo = repo
        self.cache = cache
        self.template_engine = tmpl_engine
        self.metrics = metrics

    async def build_context(
        self,
        selected_skill_ids: List[str],
        pinned_versions: Dict[str, int],
        task_mode: Optional[str] = None,
        topic: Optional[str] = None,
        user_request: Optional[str] = None,
        token_budget: Optional[int] = None,
        strategy_used: str = "deterministic",
    ) -> SkillContextResponse:
        """
        Hardened Context Assembly Pipeline.
        1. Validates token budget (rejects <= 0 and < min_token_budget).
        2. Validates pinned versions (rejects missing, invalid, or non-positive).
        3. Pipelined batch fetch of manifests (Redis Layer 3 -> MongoDB).
        4. Pipelined batch fetch of component contents (Redis Layer 2 -> MongoDB).
        5. Version-aware component deduplication (rejects conflicting versions).
        6. Deterministic component classification and strict operation ID matching.
        7. Deterministic template selection (rejects arbitrary first-item fallbacks).
        8. Token budget estimation and progressive trimming of optional components.
        9. Structured response assembly with comprehensive version metadata.
        """
        start_time = time.perf_counter()

        # ── 1. Budget & Input Validation ──────────────────────────────────────
        min_budget = settings.context.min_token_budget
        if token_budget is not None:
            if token_budget <= 0:
                raise SkillValidationException(f"Token budget must be greater than 0, got {token_budget}.")
            if token_budget < min_budget:
                raise SkillValidationException(
                    f"Token budget {token_budget} is below minimum allowed ({min_budget} tokens)."
                )
            budget = token_budget
        else:
            budget = settings.context.default_token_budget

        if not pinned_versions:
            raise SkillValidationException("Pinned versions map cannot be empty.")

        for sid, ver in pinned_versions.items():
            if not isinstance(ver, int) or ver <= 0:
                raise SkillValidationException(
                    f"Invalid pinned version '{ver}' for skill '{sid}'. Positive integer required."
                )

        global_rules = settings.context.global_system_rules

        # ── 2. Batched Manifest Loading (Redis Layer 3 -> MongoDB) ───────────
        manifest_specs = [(sid, ver) for sid, ver in pinned_versions.items()]
        skill_manifests, missing_manifest_specs = await self.cache.batch_get_manifests(manifest_specs)

        if missing_manifest_specs:
            db_versions = await self.repo.batch_get_versions(missing_manifest_specs)
            manifests_to_cache: List[Tuple[str, int, Dict[str, Any]]] = []
            for sid, ver in missing_manifest_specs:
                vid = f"{sid}:v{ver}"
                v_doc = db_versions.get(vid)
                if not v_doc:
                    raise SkillVersionNotFoundException(sid, ver)
                skill_manifests[vid] = v_doc.manifest
                manifests_to_cache.append((sid, ver, v_doc.manifest))

            if manifests_to_cache:
                await self.cache.batch_set_manifests(manifests_to_cache)

        # ── 3. Gather Component Specs to Fetch ────────────────────────────────
        component_specs_to_fetch: List[Tuple[str, int]] = []
        for sid, ver in pinned_versions.items():
            vid = f"{sid}:v{ver}"
            manifest = skill_manifests.get(vid, {})
            if not manifest:
                raise SkillValidationException(f"Empty or missing manifest for skill '{sid}' v{ver}.")
            for comp_id, comp_ver in manifest.items():
                component_specs_to_fetch.append((comp_id, int(comp_ver)))

        # ── 4. Batched Component Content Loading (Redis Layer 2 -> MongoDB) ───
        components_map, missing_comp_specs = await self.cache.batch_get_component_contents(
            component_specs_to_fetch
        )
        self.metrics.record_content_hit()

        if missing_comp_specs:
            self.metrics.record_content_miss()
            db_components = await self.repo.batch_get_components(missing_comp_specs)
            components_to_cache: List[Tuple[str, int, Dict[str, Any]]] = []

            for cid, cver in missing_comp_specs:
                comp_key = f"{cid}:v{cver}"
                doc = db_components.get(comp_key)
                if not doc:
                    raise SkillComponentNotFoundException(cid, cver)

                comp_dict = {
                    "component_id": doc.component_id,
                    "version": doc.version,
                    "skill_id": doc.skill_id,
                    "component_type": doc.component_type,
                    "name": doc.name,
                    "description": doc.description,
                    "content": doc.content,
                    "structured_data": doc.structured_data,
                    "relationships": doc.relationships,
                    "order": doc.order,
                }
                components_map[comp_key] = comp_dict
                components_to_cache.append((doc.component_id, doc.version, comp_dict))

            if components_to_cache:
                await self.cache.batch_set_component_contents(components_to_cache)

        # ── 5. Version-Aware Deduplication & Component Classification ─────────
        resolved_component_versions: Dict[str, int] = {}
        core_instructions: List[Dict[str, Any]] = []
        operation_instructions: List[Dict[str, Any]] = []
        shared_modules: List[Dict[str, Any]] = []
        candidate_templates: List[Dict[str, Any]] = []
        examples: List[Dict[str, Any]] = []
        rubrics: List[Dict[str, Any]] = []

        # Sort components deterministically by order then composite_id
        sorted_components = sorted(
            components_map.values(),
            key=lambda x: (x.get("order", 0), x.get("component_id", "")),
        )

        for c in sorted_components:
            cid = c["component_id"]
            cver = c["version"]

            # Check version-aware deduplication
            if cid in resolved_component_versions:
                if resolved_component_versions[cid] != cver:
                    raise SkillValidationException(
                        f"Conflicting version pins for component '{cid}': "
                        f"already pinned to v{resolved_component_versions[cid]}, requested v{cver}."
                    )
                continue  # Identical component version already included

            resolved_component_versions[cid] = cver
            ctype = c.get("component_type", "")
            sid = c.get("skill_id", "")

            # Strict operation matching
            if ctype == "operation":
                if task_mode:
                    op_id = c.get("structured_data", {}).get("operation_id") or cid.split(".")[-1]
                    name_clean = c.get("name", "").lower()
                    tm = task_mode.lower()
                    if op_id.lower() != tm and tm not in cid.lower() and tm != name_clean:
                        continue  # Not the requested operation
                operation_instructions.append(c)
            elif ctype in ("core", "instruction", "workflow"):
                if sid.startswith("shared."):
                    shared_modules.append(c)
                else:
                    core_instructions.append(c)
            elif ctype == "shared_module":
                shared_modules.append(c)
            elif ctype == "template":
                candidate_templates.append(c)
            elif ctype == "example":
                examples.append(c)
            elif ctype in ("rubric", "rubric_criterion"):
                rubrics.append(c)

        # ── 6. Deterministic Template Selection ───────────────────────────────
        selected_templates: List[Dict[str, Any]] = []
        if candidate_templates:
            tmpl_docs = [
                SkillComponentDocument(
                    composite_id=f"{t['component_id']}:v{t['version']}",
                    component_id=t["component_id"],
                    version=t["version"],
                    skill_id=t["skill_id"],
                    component_type="template",
                    name=t["name"],
                    description=t.get("description", ""),
                    content=t.get("content", ""),
                    structured_data=t.get("structured_data", {}),
                    order=t.get("order", 0),
                )
                for t in candidate_templates
            ]
            search_query = topic or user_request or task_mode
            chosen = self.template_engine.select_template(tmpl_docs, topic=topic, request_text=search_query)
            if chosen:
                selected_templates = [t for t in candidate_templates if t["component_id"] == chosen.component_id]
            else:
                # Select explicitly configured default or leave empty (NO arbitrary first item fallback!)
                default_tmpl = next(
                    (t for t in candidate_templates if t.get("structured_data", {}).get("is_default")),
                    None,
                )
                if default_tmpl:
                    selected_templates = [default_tmpl]

        # ── 7. Token Budget Enforcement & Progressive Trimming ────────────────
        mandatory_components = core_instructions + operation_instructions + shared_modules
        mandatory_text = global_rules + "\n\n" + "\n\n".join([c.get("content", "") for c in mandatory_components])
        mandatory_tokens = estimate_token_count(mandatory_text)

        if mandatory_tokens > budget:
            raise ContextBudgetExceededException(estimated_tokens=mandatory_tokens, budget=budget)

        remaining_budget = budget - mandatory_tokens

        included_templates = []
        for t in selected_templates:
            tokens = estimate_token_count(t.get("content", ""))
            if tokens <= remaining_budget:
                included_templates.append(t)
                remaining_budget -= tokens

        included_rubrics = []
        for r in rubrics:
            tokens = estimate_token_count(r.get("content", ""))
            if tokens <= remaining_budget:
                included_rubrics.append(r)
                remaining_budget -= tokens

        included_examples = []
        for e in examples:
            tokens = estimate_token_count(e.get("content", ""))
            if tokens <= remaining_budget:
                included_examples.append(e)
                remaining_budget -= tokens

        total_tokens = (
            mandatory_tokens
            + sum(estimate_token_count(x.get("content", "")) for x in included_templates)
            + sum(estimate_token_count(x.get("content", "")) for x in included_rubrics)
            + sum(estimate_token_count(x.get("content", "")) for x in included_examples)
        )

        duration = time.perf_counter() - start_time
        self.metrics.record_context_build(duration, total_tokens)

        # ── 8. Assemble Selected Skills & Response ────────────────────────────
        selected_skills_list = []
        for sid in selected_skill_ids:
            s_comps = [
                c for c in (core_instructions + operation_instructions)
                if c.get("skill_id") == sid
            ]
            selected_skills_list.append({
                "skill_id": sid,
                "version": pinned_versions.get(sid, 1),
                "components": s_comps,
                "instructions": "\n\n".join([c.get("content", "") for c in s_comps]),
            })

        return SkillContextResponse(
            global_rules=global_rules,
            selected_skills=selected_skills_list,
            shared_modules=shared_modules,
            templates=included_templates,
            examples=included_examples,
            rubrics=included_rubrics,
            metadata={
                "estimated_tokens": total_tokens,
                "token_budget": budget,
                "selection_strategy": strategy_used,
                "version_pinned": True,
                "pinned_versions": pinned_versions,
                "resolved_components": list(resolved_component_versions.keys()),
                "duration_ms": round(duration * 1000, 2),
            },
        )


# Global singleton instance
context_builder = ContextBuilder()
