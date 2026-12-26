"""
Candidate Memory Extraction and Classification Engine for tinyerp Multi-User Memory System.
Classifies candidate facts into:
- 'long_term': Durable facts, achievements, lessons, and stable operational context.
- 'user': Explicit user preferences, communication styles, and durable working constraints.
- 'temporary': Ephemeral task context, screen state, greetings (discarded).
- 'sensitive': Passwords, secrets, sensitive credentials (strictly rejected).
"""

import json
import logging
import re
from typing import Any, Dict, List, Optional, Tuple, Union
from tinyerp.memory.schemas import CandidateFact, ExtractionResultDTO

logger = logging.getLogger(__name__)

# Keyword heuristics for fast, zero-latency classification
PREFERENCE_KEYWORDS = [
    "prefer", "like", "want", "style", "format", "tone", "concise",
    "call me", "my name is", "speak", "language", "brief", "bullet"
]

TEMPORARY_KEYWORDS = [
    "hello", "hi", "hey", "good morning", "good evening", "bye", "okay",
    "current slide", "page 2", "next question", "step 1", "test run",
    "testing", "just checking", "today's weather", "what time is it"
]

SENSITIVE_PATTERNS = [
    re.compile(r"\bpassword\b", re.IGNORECASE),
    re.compile(r"\bsecret\b", re.IGNORECASE),
    re.compile(r"\bapi[_-]?key\b", re.IGNORECASE),
    re.compile(r"\bauth[_-]?token\b", re.IGNORECASE),
    re.compile(r"\btoken\s*[:=]\s*\S+", re.IGNORECASE),
    re.compile(r"\b[A-Za-z0-9+/]{32,}={0,2}\b"),  # Base64 tokens / keys
]


class MemoryExtractor:
    """Classifies, filters, and formats candidate facts for memory retention."""

    @staticmethod
    def is_sensitive(fact: str) -> bool:
        """Check if candidate fact contains sensitive credentials or secrets."""
        for pattern in SENSITIVE_PATTERNS:
            if pattern.search(fact):
                return True
        return False

    @staticmethod
    def classify_fact(fact: str) -> CandidateFact:
        """Heuristic rule-based fact classification."""
        cleaned = fact.strip()
        if not cleaned:
            return CandidateFact(fact=fact, classification="skip", reason="Empty input")

        if MemoryExtractor.is_sensitive(cleaned):
            return CandidateFact(
                fact=cleaned,
                classification="skip",
                confidence=1.0,
                reason="Sensitive credential or private token rejected.",
            )

        lower = cleaned.lower()

        # Temporary check
        for temp_kw in TEMPORARY_KEYWORDS:
            if temp_kw in lower:
                return CandidateFact(
                    fact=cleaned,
                    classification="temporary",
                    confidence=0.9,
                    reason="Transient conversational context or greeting.",
                )

        # User preference check
        for pref_kw in PREFERENCE_KEYWORDS:
            if pref_kw in lower:
                return CandidateFact(
                    fact=cleaned,
                    classification="user",
                    confidence=0.85,
                    reason="Identified user communication preference or self-identification.",
                )

        # Default durable operational / candidate fact
        return CandidateFact(
            fact=cleaned,
            classification="long_term",
            confidence=0.8,
            reason="Durable project, performance, or operational fact.",
        )

    @classmethod
    def filter_and_classify(
        cls,
        candidate_facts: Union[List[str], str],
        existing_long_term: str = "",
        existing_user: str = "",
    ) -> Tuple[List[str], List[str], List[Dict[str, Any]]]:
        """
        Processes candidate facts, deduplicating against existing Markdown content.
        Returns:
            (new_long_term_facts, new_user_facts, rejected_items)
        """
        if isinstance(candidate_facts, str):
            # Split lines or sentences
            raw_items = [line.strip("- *• \t") for line in candidate_facts.splitlines() if line.strip()]
        else:
            raw_items = [str(f).strip("- *• \t") for f in candidate_facts if str(f).strip()]

        existing_lt_lower = existing_long_term.lower()
        existing_usr_lower = existing_user.lower()

        new_lt: List[str] = []
        new_usr: List[str] = []
        rejected: List[Dict[str, Any]] = []

        for item in raw_items:
            classified = cls.classify_fact(item)

            if classified.classification in ("skip", "temporary"):
                rejected.append({
                    "fact": item,
                    "reason": classified.reason,
                    "type": classified.classification,
                })
                continue

            # Deduplication check
            item_lower = item.lower()
            if classified.classification == "user":
                if item_lower in existing_usr_lower or item in new_usr:
                    rejected.append({"fact": item, "reason": "Duplicate user preference already stored."})
                    continue
                new_usr.append(item)

            elif classified.classification == "long_term":
                if item_lower in existing_lt_lower or item in new_lt:
                    rejected.append({"fact": item, "reason": "Duplicate long-term fact already stored."})
                    continue
                new_lt.append(item)

        return new_lt, new_usr, rejected


extractor = MemoryExtractor()

__all__ = ["MemoryExtractor", "extractor"]
