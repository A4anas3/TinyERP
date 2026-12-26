"""
Universal LLM Gateway Client
=============================
Native LiteLLM routing with automatic key pooling, cascade failover:
1. openai/glm5.3 (Sarvam AI v2 — GLM 5.3 Flash)
2. gemini/gemini-3.5-flash-lite (Google AI Studio)
3. gemini/gemini-3.1-flash-lite (Google AI Studio)
4. openai/google/gemma-4-31b-it (NVIDIA NIM)
5. openai/google/diffusiongemma-26b-a4b-it (NVIDIA NIM)
6. openai/nvidia/nemotron-3-ultra-550b-a55b (NVIDIA NIM Ultra Reasoning)
All requests route strictly through the LiteLLM Proxy (no local fallback).
"""

import logging
from typing import Any, Dict, List, Optional, AsyncGenerator

from gateway.litellm_gateway import litellm_gateway

logger = logging.getLogger(__name__)


class LLMClient:
    """Universal LLM Client backed natively by LiteLLM."""

    def __init__(self):
        self.gateway = litellm_gateway

    async def generate_response(
        self,
        messages: List[Dict[str, str]],
        model: str = "main-agent",
        temperature: float = 0.2,
        max_tokens: int = 30000,
        system_instruction: Optional[str] = None,
        tools: Optional[List[Dict[str, Any]]] = None,
        user: Optional[str] = None,
        user_email: Optional[str] = None,
        agent_name: Optional[str] = None,
        agent_role: Optional[str] = None,
        tags: Optional[List[str]] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Generates completion exclusively via LiteLLM Proxy for key pooling,
        cascade failover, and per-user token tracking.
        """
        return await self.gateway.generate_response(
            messages=messages,
            model=model,
            temperature=temperature,
            max_tokens=max_tokens,
            system_instruction=system_instruction,
            tools=tools,
            user=user,
            user_email=user_email,
            agent_name=agent_name,
            agent_role=agent_role,
            tags=tags,
            metadata=metadata,
        )

    async def stream_response(
        self,
        messages: List[Dict[str, str]],
        model: str = "main-agent",
        temperature: float = 0.2,
        max_tokens: int = 30000,
        system_instruction: Optional[str] = None,
        user: Optional[str] = None,
        user_email: Optional[str] = None,
        agent_name: Optional[str] = None,
        agent_role: Optional[str] = None,
        tags: Optional[List[str]] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> AsyncGenerator[str, None]:
        """Streams tokens in real time directly from LiteLLM."""
        async for chunk in self.gateway.stream_response(
            messages=messages,
            model=model,
            temperature=temperature,
            max_tokens=max_tokens,
            system_instruction=system_instruction,
            user=user,
            user_email=user_email,
            agent_name=agent_name,
            agent_role=agent_role,
            tags=tags,
            metadata=metadata,
        ):
            yield chunk

    async def decide(
        self,
        *,
        state: str,
        questions: Dict[str, Any],
        model: Optional[str] = None,
        timeout: float = 4.0,
        images: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Evaluates structured closed-set questions with zero output tokens via Gemini Decision 1."""
        return await self.gateway.decide(
            state=state,
            questions=questions,
            model=model,
            timeout=timeout,
            images=images,
        )


# Standard singleton
llm_client = LLMClient()

# Backward compatibility aliases
OmniRouteClient = LLMClient
omniroute_client = llm_client
