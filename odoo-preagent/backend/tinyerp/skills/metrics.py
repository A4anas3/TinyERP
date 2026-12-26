"""
Observability and Metrics Collector for tinyerp Skill System.
Tracks cache hit rates, latencies, selection durations, token budgets, and error counts.
"""

import time
import logging
from typing import Dict, Any

logger = logging.getLogger(__name__)


class SkillMetricsCollector:
    def __init__(self):
        # Counters
        self.catalogue_cache_hits: int = 0
        self.catalogue_cache_misses: int = 0
        self.content_cache_hits: int = 0
        self.content_cache_misses: int = 0
        self.selection_fallback_total: int = 0
        self.classifier_call_total: int = 0
        self.dependency_resolution_errors: int = 0
        self.publication_total: int = 0
        self.rollback_total: int = 0

        # Latencies & Gauges (last recorded & totals)
        self.total_selection_time_sec: float = 0.0
        self.selection_count: int = 0
        self.total_context_build_time_sec: float = 0.0
        self.context_build_count: int = 0
        self.last_context_tokens: int = 0

    def record_catalogue_hit(self):
        self.catalogue_cache_hits += 1

    def record_catalogue_miss(self):
        self.catalogue_cache_misses += 1

    def record_content_hit(self):
        self.content_cache_hits += 1

    def record_content_miss(self):
        self.content_cache_misses += 1

    def record_fallback(self):
        self.selection_fallback_total += 1

    def record_classifier_call(self):
        self.classifier_call_total += 1

    def record_dependency_error(self):
        self.dependency_resolution_errors += 1

    def record_selection_duration(self, duration_sec: float):
        self.total_selection_time_sec += duration_sec
        self.selection_count += 1

    def record_context_build(self, duration_sec: float, tokens: int):
        self.total_context_build_time_sec += duration_sec
        self.context_build_count += 1
        self.last_context_tokens = tokens

    def get_summary(self) -> Dict[str, Any]:
        """Returns low-cardinality aggregated metrics snapshot."""
        cat_total = self.catalogue_cache_hits + self.catalogue_cache_misses
        cat_hit_rate = (self.catalogue_cache_hits / cat_total) if cat_total > 0 else 0.0

        cnt_total = self.content_cache_hits + self.content_cache_misses
        cnt_hit_rate = (self.content_cache_hits / cnt_total) if cnt_total > 0 else 0.0

        avg_sel_time = (self.total_selection_time_sec / self.selection_count) if self.selection_count > 0 else 0.0
        avg_ctx_time = (self.total_context_build_time_sec / self.context_build_count) if self.context_build_count > 0 else 0.0

        return {
            "skill_catalogue_cache_hit_rate": round(cat_hit_rate, 4),
            "skill_content_cache_hit_rate": round(cnt_hit_rate, 4),
            "skill_catalogue_requests_total": cat_total,
            "skill_content_requests_total": cnt_total,
            "avg_selection_duration_seconds": round(avg_sel_time, 4),
            "avg_context_build_duration_seconds": round(avg_ctx_time, 4),
            "skill_selection_fallback_total": self.selection_fallback_total,
            "skill_classifier_call_total": self.classifier_call_total,
            "skill_dependency_resolution_errors": self.dependency_resolution_errors,
            "skill_publication_total": self.publication_total,
            "skill_rollback_total": self.rollback_total,
            "last_context_estimated_tokens": self.last_context_tokens,
        }


# Global singleton instance
skill_metrics = SkillMetricsCollector()
