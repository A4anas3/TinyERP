"""
tinyerp Memory Summarizer
===========================
Self-contained conversation memory distillation for tinyerp.
Uses the universal LiteLLM client for rolling memory compression.
"""

import logging
from typing import List, Dict, Any, Optional

logger = logging.getLogger(__name__)

_CONVERSATION_SUMMARIZE_PROMPT = """\
You are an expert TinyERP Operations Memory Manager.
I will give you:
1. An existing conversation summary (may be empty).
2. A batch of older conversation messages that need to be compressed.

Your task is to merge the existing summary with the new messages into a single, cohesive summary under 200 words.

Focus strictly on:
1. Key ERP topics discussed and decisions reached (orders, POs, invoices, inventory, KPIs, approvals, etc.).
2. User's context (department, preferences, recurring vendors/SKUs, reporting format).
3. Verified figures/findings and flagged action items.
4. Any pending requests, follow-ups, or approval proposals.

Keep the summary crisp, factual, and strictly under 200 words.
"""

_RESPONSE_SUMMARIZE_PROMPT = """\
You are an expert TinyERP Memory Distiller.
Summarize this long ERP report or analysis into 3-5 high-impact bullet points under 150 words.
Preserve key verified figures, order/PO/invoice references, and recommended actions.
"""


async def distill_conversation(existing_summary: str, messages: List[Dict[str, str]]) -> str:
    """
    Summarize a batch of older conversation messages, merging with any
    existing rolling summary to produce a new consolidated summary.

    Args:
        existing_summary: The current rolling summary (may be empty).
        messages:         Older messages to compress (list of role/content dicts).

    Returns:
        New consolidated rolling summary string.
    """
    if not messages:
        return existing_summary

    transcript_parts = []
    if existing_summary:
        transcript_parts.append(f"[Existing Summary]:\n{existing_summary}\n")

    transcript_parts.append("[Messages to Summarize]:")
    for m in messages:
        role_label = "User" if m.get("role") in ["user", "human"] else "TinyERP Copilot"
        transcript_parts.append(f"{role_label}: {m.get('content', '')}")

    transcript = "\n".join(transcript_parts)

    try:
        from gateway.llm_client import llm_client
        response = await llm_client.generate_response(
            messages=[{"role": "user", "content": transcript}],
            system_instruction=_CONVERSATION_SUMMARIZE_PROMPT,
            temperature=0.2,
            max_tokens=400,
            agent_name="tinyerp_MemorySummarizer",
            tags=["tinyerp", "memory", "summarizer"],
        )
        summary = response.get("content", "").strip()
        if summary:
            logger.info(f"[tinyerp/Summarizer] Conversation summarized: {len(transcript)} chars -> {len(summary)} chars")
            return summary
    except Exception as e:
        logger.warning(f"[tinyerp/Summarizer] LLM conversation summarization failed ({e}); using heuristic fallback.")

    # Resilient fallback if LLM call fails
    if existing_summary:
        return existing_summary

    # Emergency crude summary
    return "\n".join([
        f"{'User' if m.get('role') in ['user', 'human'] else 'Copilot'}: {m.get('content', '')[:120]}"
        for m in messages[:6]
    ])


async def distill_response(query: str, full_response: str) -> str:
    """
    Summarize a long response into a compact version for memory.
    If the response is already short (< 200 words), returns it as-is.
    """
    if len(full_response.split()) < 200:
        return full_response

    try:
        from gateway.llm_client import llm_client
        user_prompt = f"USER QUERY: {query}\n\nFULL RESPONSE:\n{full_response}"
        response = await llm_client.generate_response(
            messages=[{"role": "user", "content": user_prompt}],
            system_instruction=_RESPONSE_SUMMARIZE_PROMPT,
            temperature=0.2,
            max_tokens=250,
            agent_name="tinyerp_ResponseDistiller",
            tags=["tinyerp", "memory", "distiller"],
        )
        summary = response.get("content", "").strip()
        if summary:
            return summary
    except Exception as e:
        logger.warning(f"[tinyerp/Summarizer] Response distillation failed ({e}); using safe truncation.")

    return full_response[:500] + "... [Truncated for memory]"
