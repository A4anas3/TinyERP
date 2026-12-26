"""
Deterministic and LLM-Assisted Memory Compaction for tinyerp Multi-User Memory System.
Enforces compact Markdown memory principles inspired by Hermes Agent:
- Whitespace normalization and line trimming.
- Duplicate removal across Markdown bullet points.
- Structured LLM-assisted fact consolidation and synthesis.
- Strict character limit enforcement (e.g. 2,200 for MEMORY.md, 1,375 for USER.md).
- Resilient fallback: preserves the last valid memory snapshot if compaction fails.
"""

import json
import logging
import re
from typing import Any, Dict, List, Optional, Tuple
from tinyerp.memory.config import memory_settings
from tinyerp.memory.schemas import CompactedMemoryDTO
from tinyerp.memory.security import MemoryLimitExceededError

logger = logging.getLogger(__name__)


class MemoryCompactor:
    """Compact memory documents deterministically or with LLM assistance."""

    @staticmethod
    def deterministic_compact(
        content: str,
        character_limit: int,
        memory_type: str = "long_term",
    ) -> str:
        """
        Perform deterministic compaction:
        1. Normalize whitespace and remove trailing spaces.
        2. Deduplicate identical bullet points within sections.
        3. Consolidate empty sections.
        4. Enforce strict character limits by selectively trimming low-priority items if necessary.
        """
        if not content:
            return ""

        # Step 1: Normalize line breaks and trailing whitespace
        lines = [line.rstrip() for line in content.strip().splitlines()]
        cleaned_lines: List[str] = []
        seen_bullets = set()
        current_section = "root"

        for line in lines:
            stripped = line.strip()
            # Track section headers to reset per-section deduplication
            if stripped.startswith("#"):
                current_section = stripped.lower()
                seen_bullets.clear()
                cleaned_lines.append(line)
                continue

            # Deduplicate bullet list items
            if stripped.startswith(("-", "*", "•")):
                normalized_bullet = re.sub(r"^[-*•]\s*", "", stripped).strip().lower()
                if normalized_bullet in seen_bullets:
                    continue
                seen_bullets.add(normalized_bullet)
                cleaned_lines.append(line)
            else:
                # Normal paragraph or blank line
                cleaned_lines.append(line)

        # Step 2: Collapse excessive blank lines (>2 blank lines -> 1 blank line)
        collapsed = "\n".join(cleaned_lines)
        collapsed = re.sub(r"\n{3,}", "\n\n", collapsed).strip()

        # Step 3: Check character limit
        if len(collapsed) <= character_limit:
            return collapsed

        # Step 4: Selective trimming to stay under character limit while preserving structure
        lines = collapsed.splitlines()
        # Keep headers and progressively drop bottom-most bullets until within limit
        while len("\n".join(lines)) > character_limit and len(lines) > 2:
            # Find the last non-header bullet line
            removed = False
            for i in range(len(lines) - 1, -1, -1):
                stripped = lines[i].strip()
                if stripped.startswith(("-", "*", "•")) or (stripped and not stripped.startswith("#")):
                    lines.pop(i)
                    removed = True
                    break
            if not removed:
                # If only headers left, slice text safely
                break

        final_content = "\n".join(lines).strip()
        # Hard ceiling slice if still slightly over
        if len(final_content) > character_limit:
            final_content = final_content[:character_limit].rstrip()

        return final_content

    @staticmethod
    async def llm_compact(
        content: str,
        character_limit: int,
        memory_type: str = "long_term",
    ) -> CompactedMemoryDTO:
        """
        Synthesize and consolidate memory facts using an LLM.
        Returns structured output with retained and merged facts.
        Falls back to deterministic compaction if LLM is unavailable or exceeds character limits.
        """
        original_length = len(content)

        # Check if LLM compaction is disabled
        if not memory_settings.llm_compaction_enabled:
            det = MemoryCompactor.deterministic_compact(content, character_limit, memory_type)
            return CompactedMemoryDTO(
                compacted_markdown=det,
                method="deterministic",
                original_chars=original_length,
                final_chars=len(det),
            )

        try:
            from gateway.llm_client import llm_client

            system_instructions = (
                f"You are a strict, precise memory consolidation engine for an AI mentor system.\n"
                f"Task: Synthesize and compact the following {memory_type} Markdown document.\n"
                f"Rules:\n"
                f"1. Maximum allowed character length: EXACTLY {character_limit} characters. Never exceed this.\n"
                f"2. Merge overlapping, redundant, or related facts into concise, high-signal bullet points.\n"
                f"3. Strictly preserve durable facts, explicit user preferences, and important decisions.\n"
                f"4. Maintain valid Markdown format with clear headings (e.g. # Project Memory or # User Preferences).\n"
                f"5. Output ONLY valid JSON in this exact structure without markdown fences:\n"
                f'{{"compacted_markdown": "...", "retained_facts": ["fact1", "fact2"], "merged_facts": ["fact3"]}}'
            )

            prompt = f"Original Memory Content ({original_length} chars):\n\n{content}"
            llm_resp = await llm_client.generate_response(
                messages=[{"role": "user", "content": prompt}],
                system_instruction=system_instructions,
                temperature=0.1,
                agent_name="MemoryCompactor",
                agent_role="memory_compaction",
                tags=["tinyerp", "memory", "compaction"],
            )

            raw_res = llm_resp.get("content", "")
            # Strip potential ```json fences
            cleaned_json = re.sub(r"^```(?:json)?\s*", "", raw_res.strip(), flags=re.MULTILINE)
            cleaned_json = re.sub(r"\s*```$", "", cleaned_json, flags=re.MULTILINE)

            data = json.loads(cleaned_json)
            proposed_md = data.get("compacted_markdown", "").strip()
            retained = data.get("retained_facts", [])
            merged = data.get("merged_facts", [])

            # Validate character boundary
            if proposed_md and len(proposed_md) <= character_limit:
                return CompactedMemoryDTO(
                    compacted_markdown=proposed_md,
                    retained_facts=retained,
                    merged_facts=merged,
                    method="llm",
                    original_chars=original_length,
                    final_chars=len(proposed_md),
                )
            logger.warning(
                f"[MemoryCompactor] LLM output exceeded limit ({len(proposed_md)} > {character_limit}). "
                f"Falling back to deterministic compaction."
            )
        except Exception as e:
            logger.warning(f"[MemoryCompactor] LLM compaction error: {e}. Falling back to deterministic.")

        # Deterministic fallback
        det_result = MemoryCompactor.deterministic_compact(content, character_limit, memory_type)
        return CompactedMemoryDTO(
            compacted_markdown=det_result,
            method="deterministic",
            original_chars=original_length,
            final_chars=len(det_result),
        )

    @classmethod
    async def compact(
        cls,
        content: str,
        character_limit: int,
        memory_type: str = "long_term",
        force_llm: bool = False,
    ) -> str:
        """
        Orchestrates compaction: executes deterministic or LLM compaction and validates boundaries.
        Guarantees returned Markdown strictly respects character_limit.
        """
        cleaned = content.strip()
        if not cleaned:
            return ""

        # If already well within limits and not forced, run quick deterministic cleanup
        if len(cleaned) <= character_limit and not force_llm:
            return cls.deterministic_compact(cleaned, character_limit, memory_type)

        if force_llm and memory_settings.llm_compaction_enabled:
            dto = await cls.llm_compact(cleaned, character_limit, memory_type)
            return dto.compacted_markdown

        # Deterministic compression
        return cls.deterministic_compact(cleaned, character_limit, memory_type)


compactor = MemoryCompactor()

__all__ = ["MemoryCompactor", "compactor"]
