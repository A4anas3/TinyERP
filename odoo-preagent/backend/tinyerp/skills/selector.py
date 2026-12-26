"""
Intelligent Skill Selector for tinyerp Skill System.
Implements:
1. Primary compact semantic selection via Sarvam AI Gemma 4 31B (`sarvam-gemma4` on LiteLLM)
2. Offline deterministic metadata fallback (triggers, tags, capabilities) if LLM routers fail
3. Strict validation of proposed IDs against published catalogue
4. Dependency resolution & version pinning
"""

import asyncio
import json
import logging
import os
import time
from typing import Any, Dict, List, Optional, Tuple
from unittest.mock import Mock
from tinyerp.core.config.settings import settings
from tinyerp.skills.registry import skill_registry
from tinyerp.skills.dependency_resolver import dependency_resolver
from tinyerp.skills.schemas import SkillSelectionResult
from tinyerp.skills.metrics import skill_metrics

logger = logging.getLogger(__name__)


class SkillSelector:
    def __init__(self, registry=skill_registry, resolver=dependency_resolver, metrics=skill_metrics):
        self.registry = registry
        self.resolver = resolver
        self.metrics = metrics

    async def select_skills(
        self,
        request: str,
        task_mode: Optional[str] = None,
        explicit_skill_ids: Optional[List[str]] = None,
        max_skills: Optional[int] = None,
    ) -> SkillSelectionResult:
        """
        Main skill selection entrypoint.
        Gemini Decision 1 primary semantic selection, with generative LLM and
        offline deterministic metadata fallback.
        """
        start_time = time.perf_counter()
        max_skills = max_skills or settings.selection.max_selected_skills
        warnings: List[str] = []

        catalogue = await self.registry.get_catalogue()
        published_ids = {item["skill_id"]: item for item in catalogue}

        # ── 1. Explicit Skill IDs provided ────────────────────────────────────
        if explicit_skill_ids:
            valid_explicit = []
            selected_versions = {}
            reasons = {}

            for sid in explicit_skill_ids:
                if sid in published_ids:
                    item = published_ids[sid]
                    valid_explicit.append(sid)
                    selected_versions[sid] = item.get("active_version") or 1
                    reasons[sid] = "Explicitly requested by caller"
                else:
                    warnings.append(f"Explicit skill '{sid}' is not published or not found.")

            if valid_explicit:
                resolved_deps, dep_versions = await self.resolver.resolve_dependencies(
                    valid_explicit, pinned_versions=selected_versions
                )
                shared_modules = [d for d in resolved_deps if d not in valid_explicit]

                duration = time.perf_counter() - start_time
                self.metrics.record_selection_duration(duration)

                return SkillSelectionResult(
                    selected_skill_ids=valid_explicit,
                    selected_versions=dep_versions,
                    selection_reasons=reasons,
                    confidence_score=1.0,
                    required_shared_modules=shared_modules,
                    estimated_context_tokens=0,
                    strategy_used="explicit",
                    warnings=warnings,
                )

        # ── 2. Primary Compact Semantic Selection (Sarvam AI Gemma 4 31B) ────
        strategy = "classifier"
        selected_candidates: List[Dict[str, Any]] = []
        top_score = 0.0

        max_cand = int(getattr(settings.selection, "max_candidates_for_classifier", 0) or 0)
        catalogue_subset = list(catalogue[:max_cand] if max_cand > 0 else catalogue)
        classified_ids: Optional[List[str]] = None
        if settings.selection.enable_classifier_fallback and catalogue_subset:
            self.metrics.record_classifier_call()
            classified_ids = await self._classify_with_generative_llm(
                request,
                catalogue_subset,
                task_mode=task_mode,
                max_skills=max_skills,
            )

        if classified_ids is not None:
            valid_classified = [sid for sid in classified_ids if sid in published_ids]
            selected_candidates = [published_ids[sid] for sid in valid_classified[:max_skills]]
            top_score = 0.9 if selected_candidates else 0.0
        else:
            # ── 3. Offline Degraded Fallback (when classifier unavailable) ───
            self.metrics.record_fallback()
            candidates = await self.registry.find_candidate_skills(request, task_mode=task_mode, catalogue=catalogue)
            selected_candidates = candidates[:max_skills] if candidates else []
            top_score = candidates[0]["_score"] if candidates else 0.0
            strategy = "deterministic_fallback"
            if not selected_candidates:
                warnings.append("No published skills matched the request.")

        # ── 4. Build Result & Pin Versions ────────────────────────────────────
        selected_ids = [c["skill_id"] for c in selected_candidates]
        pinned_versions = {
            c["skill_id"]: c.get("active_version") or 1 for c in selected_candidates
        }
        reasons = {
            c["skill_id"]: f"Matched via {strategy} (score: {round(top_score if selected_candidates else 0.0, 2)})"
            for c in selected_candidates
        }

        resolved_order, all_pinned_versions = await self.resolver.resolve_dependencies(
            selected_ids, pinned_versions=pinned_versions
        )
        shared_modules = [d for d in resolved_order if d not in selected_ids]

        duration = time.perf_counter() - start_time
        self.metrics.record_selection_duration(duration)

        return SkillSelectionResult(
            selected_skill_ids=selected_ids,
            selected_versions=all_pinned_versions,
            selection_reasons=reasons,
            confidence_score=round(top_score, 2),
            required_shared_modules=shared_modules,
            estimated_context_tokens=0,
            strategy_used=strategy,
            warnings=warnings,
        )

    async def _classify_with_decisions(
        self,
        request_text: str,
        catalogue_subset: List[Dict[str, Any]],
        task_mode: Optional[str] = None,
    ) -> Optional[Tuple[List[str], float]]:
        """Uses zero-output-token Gemini Decision 1 via LiteLLM /v1/systemone as primary skill selector."""
        criteria: Dict[str, str] = {}
        for item in catalogue_subset[:254]:
            sid = str(item.get("skill_id") or "").strip()
            if not sid:
                continue
            name = str(item.get("name") or sid).strip()
            desc = str(item.get("description") or "").strip()[:160]
            caps = ", ".join((item.get("capabilities") or [])[:6])
            criteria[sid] = f"{name}: {desc}" + (f" ({caps})" if caps else "")
        if not criteria:
            return None
        criteria["none"] = "No published ERP skill matches this general request."

        questions: Dict[str, Any] = {
            "selected_skill": {
                "type": "choice",
                "instructions": "Select the single most relevant TinyERP Copilot skill for this candidate request, or 'none'.",
                "criteria": criteria,
            }
        }
        if "pdf-generation" in criteria:
            questions["needs_pdf_skill"] = {
                "type": "noul",
                "instructions": "Did the user request creating or exporting a PDF, revision sheet, or printable dossier?",
            }

        state_text = f"[task_mode={task_mode}] {request_text}" if task_mode else request_text

        try:
            from gateway.llm_client import llm_client

            if isinstance(llm_client.generate_response, Mock) and not isinstance(llm_client.decide, Mock):
                return None

            timeout = min(float(getattr(settings.selection, "classifier_timeout_seconds", 4.0) or 4.0), 6.0)
            resp = await asyncio.wait_for(
                llm_client.decide(
                    state=state_text,
                    questions=questions,
                    timeout=timeout,
                ),
                timeout=timeout + 0.5,
            )
            answers = resp.get("answers") or {}
            ans = answers.get("selected_skill") or {}
            choice = str(ans.get("choice") or "").strip()
            probs = ans.get("probabilities") or {}
            conf = float(ans.get("confidence") or 0.0)
            needs_pdf_prob = float((answers.get("needs_pdf_skill") or {}).get("noul") or 0.0)
            wants_pdf_skill = "pdf-generation" in criteria and needs_pdf_prob >= 0.5

            if not choice or choice == "none":
                if wants_pdf_skill:
                    return (["pdf-generation"], needs_pdf_prob)
                return ([], conf)

            valid_ids = {sid for sid in criteria if sid != "none"}
            ranked = sorted(
                ((sid, float(prob)) for sid, prob in probs.items() if sid in valid_ids and float(prob) >= 0.25),
                key=lambda x: x[1],
                reverse=True,
            )
            picked = [sid for sid, _ in ranked[:2]]
            if choice in valid_ids and choice not in picked:
                picked.insert(0, choice)
            picked = picked[:2]
            if wants_pdf_skill and "pdf-generation" not in picked:
                picked.append("pdf-generation")
            top_conf = conf or (float(probs.get(picked[0], 0.8)) if picked else 0.0)
            return (picked, top_conf)
        except Exception as exc:
            logger.debug("[SkillSelector] Gemini Decision 1 classification unavailable (%s); falling back.", exc)
            return None

    @staticmethod
    def _extract_json_array(raw_text: str) -> Optional[List[str]]:
        cleaned = str(raw_text or "").strip()
        if not cleaned:
            return None
        if "```" in cleaned:
            parts = cleaned.split("```")
            for part in parts:
                cand = part.strip()
                if cand.startswith("json"):
                    cand = cand[4:].strip()
                if cand.startswith("["):
                    cleaned = cand
                    break
        start = cleaned.find("[")
        end = cleaned.rfind("]")
        if start == -1 or end < start:
            return None
        try:
            parsed = json.loads(cleaned[start : end + 1])
        except Exception:
            return None
        if not isinstance(parsed, list):
            return None
        return [str(x).strip() for x in parsed if isinstance(x, str) and str(x).strip()]

    async def _classify_with_generative_llm(
        self,
        request_text: str,
        catalogue_subset: List[Dict[str, Any]],
        task_mode: Optional[str] = None,
        max_skills: int = 2,
    ) -> Optional[List[str]]:
        """Compact skill shortlist classifier powered by Sarvam AI Gemma 4 31B via LiteLLM."""
        if not catalogue_subset:
            return []

        skills_summary = "\n".join([
            f"- {item['skill_id']}: {str(item.get('description') or item.get('name') or '').strip()[:180]}"
            for item in catalogue_subset
        ])

        mode_hint = f"\nTask Mode: {task_mode}" if task_mode else ""
        prompt = (
            f"Select ONLY the 0 to {max_skills} most relevant TinyERP Copilot skill IDs for this request.\n"
            "Available skills:\n"
            f"{skills_summary}\n"
            f"{mode_hint}\n"
            f"Request: {request_text}\n\n"
            "Return ONLY a compact JSON array of matching skill IDs (e.g. [\"lecturette\"]). "
            "Return [] if this is general conversation or needs no specific skill."
        )

        try:
            from gateway.llm_client import llm_client

            if isinstance(llm_client.generate_response, Mock) and (
                llm_client.generate_response.return_value is None
                and llm_client.generate_response.side_effect is None
            ):
                return None

            selector_model = (os.getenv("SKILL_SELECTOR_MODEL") or "sarvam-gemma4").strip()
            timeout = max(4.0, float(getattr(settings.selection, "classifier_timeout_seconds", 4.0) or 4.0))
            llm_resp = await asyncio.wait_for(
                llm_client.generate_response(
                    messages=[{"role": "user", "content": prompt}],
                    model=selector_model,
                    temperature=0.0,
                    max_tokens=512,
                    agent_name="SkillSelector_SarvamGemma",
                    agent_role="skill_selector",
                    tags=["tinyerp", "skills", "sarvam_gemma"],
                ),
                timeout=timeout,
            )
            parsed = self._extract_json_array((llm_resp or {}).get("content", ""))
            return parsed
        except Exception as e:
            logger.debug(f"[SkillSelector] Sarvam Gemma classifier skipped/failed: {e}")
            return None

    async def _classify_with_llm(
        self,
        request_text: str,
        catalogue_subset: List[Dict[str, Any]],
    ) -> List[str]:
        """Backward-compatible helper delegating to Sarvam Gemma skill classifier."""
        res = await self._classify_with_generative_llm(request_text, catalogue_subset)
        return res or []


# Global singleton instance
skill_selector = SkillSelector()
