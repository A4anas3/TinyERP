"""
LiteLLM Resilient Unified Gateway
==================================
Native Python gateway with automatic model failover, multi-key rotation, 
and real-time token streaming.

Priority Model Cascade:
1. gemini/gemini-3.5-flash-lite      (Google AI Studio)
2. gemini/gemini-3.1-flash-lite      (Google AI Studio)
3. openai/google/gemma-4-31b-it      (NVIDIA NIM)
4. openai/google/diffusiongemma-26b-a4b-it (NVIDIA NIM)
5. openai/nvidia/nemotron-3-ultra-550b-a55b (NVIDIA NIM Ultra Reasoning)
"""

import os
import time
import socket
import logging
from typing import List, Dict, Any, Optional, AsyncGenerator
import httpx
from dotenv import load_dotenv
import warnings
warnings.filterwarnings("ignore", category=FutureWarning)

# Ensure IPv4 preference for remote hostnames on Windows to prevent IPv6 silent timeout
orig_getaddrinfo = socket.getaddrinfo
def getaddrinfo_v4(host, port, family=0, type=0, proto=0, flags=0):
    if host and isinstance(host, str) and host not in ("localhost", "127.0.0.1", "::1"):
        if family == 0 or family == socket.AF_UNSPEC:
            family = socket.AF_INET
    return orig_getaddrinfo(host, port, family, type, proto, flags)
socket.getaddrinfo = getaddrinfo_v4

# Load environment
_env_path = os.path.join(os.path.dirname(__file__), "..", ".env")
load_dotenv(dotenv_path=_env_path)

os.environ["LITELLM_TELEMETRY"] = "False"
import litellm
from gateway.token_budget import TokenBudgetExceeded, completion_attempt, current_budget, decision_attempt
# Drop unsupported parameters automatically for strict models (Gemini 3, NIM, etc.)
litellm.drop_params = True

# Explicitly register vision & 30k output budget for Sarvam AI models
litellm.register_model({
    "glm5.3-flash": {
        "max_tokens": 30000,
        "max_output_tokens": 30000,
        "input_cost_per_token": 0.0,
        "output_cost_per_token": 0.0,
        "cache_creation_input_token_cost": 0.0,
        "cache_read_input_token_cost": 0.0,
        "litellm_provider": "openai",
        "mode": "chat",
        "supports_vision": True,
    },
    "openai/glm5.3-flash": {
        "max_tokens": 30000,
        "max_output_tokens": 30000,
        "input_cost_per_token": 0.0,
        "output_cost_per_token": 0.0,
        "cache_creation_input_token_cost": 0.0,
        "cache_read_input_token_cost": 0.0,
        "litellm_provider": "openai",
        "mode": "chat",
        "supports_vision": True,
    },
    "glm-5.3-flash": {
        "max_tokens": 30000,
        "max_output_tokens": 30000,
        "input_cost_per_token": 0.0,
        "output_cost_per_token": 0.0,
        "cache_creation_input_token_cost": 0.0,
        "cache_read_input_token_cost": 0.0,
        "litellm_provider": "openai",
        "mode": "chat",
        "supports_vision": True,
    },
    "glm5.3": {
        "max_tokens": 30000,
        "max_output_tokens": 30000,
        "input_cost_per_token": 0.0,
        "output_cost_per_token": 0.0,
        "cache_creation_input_token_cost": 0.0,
        "cache_read_input_token_cost": 0.0,
        "litellm_provider": "openai",
        "mode": "chat",
        "supports_vision": False,
    },
    "sarvam-gemma4": {
        "max_tokens": 30000,
        "max_output_tokens": 30000,
        "input_cost_per_token": 0.0,
        "output_cost_per_token": 0.0,
        "cache_creation_input_token_cost": 0.0,
        "cache_read_input_token_cost": 0.0,
        "litellm_provider": "openai",
        "mode": "chat",
        "supports_vision": True,
    },
    "main-agent": {
        "max_tokens": 30000,
        "max_output_tokens": 30000,
        "input_cost_per_token": 0.0,
        "output_cost_per_token": 0.0,
        "cache_creation_input_token_cost": 0.0,
        "cache_read_input_token_cost": 0.0,
        "litellm_provider": "openai",
        "mode": "chat",
        "supports_vision": True,
    },
    "openai/main-agent": {
        "max_tokens": 30000,
        "max_output_tokens": 30000,
        "input_cost_per_token": 0.0,
        "output_cost_per_token": 0.0,
        "cache_creation_input_token_cost": 0.0,
        "cache_read_input_token_cost": 0.0,
        "litellm_provider": "openai",
        "mode": "chat",
        "supports_vision": True,
    },
})

logger = logging.getLogger(__name__)

# Model definitions (configured in litellm/config.yaml on the LiteLLM Proxy)
CASCADE_MODELS = [
    {
        "id": "openai/glm5.3-flash",
        "provider": "sarvam",
        "api_base": "https://api.sarvam.ai/v2",
        "name": "GLM 5.3 Flash (Sarvam v2 Vision)",
    },
    {
        "id": "gemini/gemini-3.5-flash-lite",
        "provider": "gemini",
        "name": "Gemini 3.5 Flash Lite",
    },
    {
        "id": "gemini/gemini-3.1-flash-lite",
        "provider": "gemini",
        "name": "Gemini 3.1 Flash Lite",
    },
    {
        "id": "openai/google/gemma-4-31b-it",
        "provider": "nvidia",
        "api_base": "https://integrate.api.nvidia.com/v1",
        "name": "Gemma 4 31B",
    },
    {
        "id": "openai/google/diffusiongemma-26b-a4b-it",
        "provider": "nvidia",
        "api_base": "https://integrate.api.nvidia.com/v1",
        "name": "Diffusion Gemma 26B",
    },
    {
        "id": "openai/nvidia/nemotron-3-ultra-550b-a55b",
        "provider": "nvidia",
        "api_base": "https://integrate.api.nvidia.com/v1",
        "name": "Nemotron 3 Ultra 550B",
    },
]


class LiteLLMGateway:
    """Enterprise LiteLLM Gateway routing all completions exclusively through the LiteLLM Proxy."""

    @property
    def models(self) -> List[Dict[str, Any]]:
        return CASCADE_MODELS

    def _build_tracking_kwargs(
        self,
        user: Optional[str] = None,
        user_email: Optional[str] = None,
        agent_name: Optional[str] = None,
        agent_role: Optional[str] = None,
        tags: Optional[List[str]] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Injects user, email, and agent tags for LiteLLM budget & token tracking."""
        extra: Dict[str, Any] = {}
        if user:
            extra["user"] = user

        meta = dict(metadata or {})
        if user:
            meta["user_id"] = user
        if user_email:
            meta["email"] = user_email
            meta["user_email"] = user_email
        if agent_name:
            meta["agent_name"] = agent_name
        if agent_role:
            meta["agent_role"] = agent_role
        if meta:
            extra["metadata"] = meta

        req_tags = ["tinyerp"]
        if agent_role:
            req_tags.append(agent_role.lower())
        if agent_name:
            req_tags.append(agent_name.lower().replace(" ", "_"))
        if tags:
            req_tags.extend(tags)
        extra["tags"] = req_tags
        return extra

    @staticmethod
    def _has_multimodal_content(messages: List[Dict[str, Any]]) -> bool:
        """Detects if any message contains image/multimodal payloads."""
        for m in messages:
            content = m.get("content")
            if isinstance(content, list):
                for part in content:
                    if isinstance(part, dict) and part.get("type") in ("image_url", "image"):
                        return True
        return False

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
        """Executes completion via LiteLLM Proxy with native server-side fallback cascade and spend tracking."""
        start_time = time.time()

        # Format messages
        formatted = []
        if system_instruction:
            formatted.append({"role": "system", "content": system_instruction})
        formatted.extend(messages)

        tracking_kwargs = self._build_tracking_kwargs(
            user=user,
            user_email=user_email,
            agent_name=agent_name,
            agent_role=agent_role,
            tags=tags,
            metadata=metadata,
        )

        proxy_url = os.getenv("LITELLM_PROXY_URL", "http://127.0.0.1:4001/v1")
        proxy_key = (
            os.getenv("LITELLM_VIRTUAL_KEY")
            or os.getenv("LITELLM_API_KEY")
            or os.getenv("LITELLM_MASTER_KEY", "sk-litellm-master-key")
        )

        # Route exclusively via LiteLLM Proxy (handles key rotation, fallback cascades, and spend tracking)
        logger.info(f"[LiteLLMGateway] Invoking model '{model}' via LiteLLM Proxy at {proxy_url}...")
        proxy_model = f"openai/{model}" if not model.startswith("openai/") else model
        kwargs = {
            "model": proxy_model,
            "messages": formatted,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "api_base": proxy_url,
            "api_key": proxy_key,
            **tracking_kwargs,
        }
        if tools:
            kwargs["tools"] = tools

        final = agent_name in ("TinyERP Copilot_Orchestrator", "TinyERP Copilot_DocumentStitcher")
        response = await completion_attempt(litellm.acompletion, kwargs, final=final)
        choice = response.choices[0]
        content = choice.message.content or ""
        raw_tcs = getattr(choice.message, "tool_calls", None)
        finish_reason = getattr(choice, "finish_reason", None)
        reasoning_content = getattr(choice.message, "reasoning_content", None) or ""

        # Reasoning models (e.g. glm5.3-flash) can exhaust max_tokens inside reasoning_content,
        # returning content=None and tool_calls=None. Retry once on a non-reasoning cascade model.
        if (
            not content.strip()
            and not raw_tcs
            and (finish_reason == "length" or bool(reasoning_content))
            and proxy_model != "openai/gemini-3.5-flash-lite"
        ):
            logger.warning(
                "[LiteLLMGateway] Model '%s' returned empty content (finish_reason=%s, max_tokens=%s); "
                "retrying on openai/gemini-3.5-flash-lite.",
                proxy_model,
                finish_reason,
                max_tokens,
            )
            fallback_kwargs = dict(kwargs)
            fallback_kwargs["model"] = "openai/gemini-3.5-flash-lite"
            response = await completion_attempt(litellm.acompletion, fallback_kwargs, final=final)
            choice = response.choices[0]
            content = choice.message.content or ""
            raw_tcs = getattr(choice.message, "tool_calls", None)

        tool_calls = []
        if raw_tcs:
            for tc in raw_tcs:
                fn = getattr(tc, "function", None)
                fn_name = getattr(fn, "name", "") if fn else getattr(tc, "name", "")
                fn_args = getattr(fn, "arguments", "{}") if fn else getattr(tc, "arguments", "{}")
                tool_calls.append({
                    "id": getattr(tc, "id", None) or f"tc_{int(time.time()*1000)}",
                    "type": "function",
                    "function": {
                        "name": fn_name,
                        "arguments": fn_args,
                    }
                })

        usage = getattr(response, "usage", None)
        input_tokens = getattr(usage, "prompt_tokens", 0) if usage else 0
        output_tokens = getattr(usage, "completion_tokens", 0) if usage else 0
        latency_ms = (time.time() - start_time) * 1000
        model_used = getattr(response, "model", model)

        logger.info(f"[LiteLLMGateway] LiteLLM Proxy success with {model_used} in {latency_ms:.1f}ms")
        return {
            "content": content,
            "tool_calls": tool_calls,
            "model_used": model_used,
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "latency_ms": latency_ms,
            **({"finish_reason": getattr(choice, "finish_reason", None)} if current_budget.get() else {}),
        }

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
        """Real-time token streaming exclusively via LiteLLM Proxy."""
        formatted = []
        if system_instruction:
            formatted.append({"role": "system", "content": system_instruction})
        formatted.extend(messages)

        tracking_kwargs = self._build_tracking_kwargs(
            user=user,
            user_email=user_email,
            agent_name=agent_name,
            agent_role=agent_role,
            tags=tags,
            metadata=metadata,
        )

        proxy_url = os.getenv("LITELLM_PROXY_URL", "http://127.0.0.1:4001/v1")
        proxy_key = (
            os.getenv("LITELLM_VIRTUAL_KEY")
            or os.getenv("LITELLM_API_KEY")
            or os.getenv("LITELLM_MASTER_KEY", "sk-litellm-master-key")
        )

        proxy_model = f"openai/{model}" if not model.startswith("openai/") else model
        kwargs = {
            "model": proxy_model,
            "messages": formatted,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "api_base": proxy_url,
            "api_key": proxy_key,
            "stream": True,
            **tracking_kwargs,
        }
        response = await litellm.acompletion(**kwargs)
        async for chunk in response:
            content = chunk.choices[0].delta.content or ""
            if content:
                yield content

    async def decide(
        self,
        *,
        state: str,
        questions: Dict[str, Any],
        model: Optional[str] = None,
        timeout: float = 4.0,
        images: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Try decision models in order, using only authenticated LiteLLM routes."""
        start_time = time.time()
        primary_model = model or os.getenv("LITELLM_DECISION_MODEL", "gemini-decision-1")
        raw_fallbacks = os.getenv("LITELLM_DECISION_FALLBACKS", "sarvam-prism,clef")
        candidates = dict.fromkeys(
            name.strip().removeprefix("sarvam/")
            for name in [primary_model, *raw_fallbacks.split(",")]
            if name.strip()
        )

        proxy_url = os.getenv("LITELLM_PROXY_URL", "http://127.0.0.1:4001/v1").rstrip("/")
        proxy_root = proxy_url[:-3] if proxy_url.endswith("/v1") else proxy_url
        proxy_key = (
            os.getenv("LITELLM_VIRTUAL_KEY")
            or os.getenv("LITELLM_API_KEY")
            or os.getenv("LITELLM_MASTER_KEY", "sk-litellm-master-key")
        )

        headers = {
            "Authorization": f"Bearer {proxy_key}",
            "Content-Type": "application/json",
        }
        last_error: Optional[Exception] = None
        async with httpx.AsyncClient(timeout=timeout) as client:
            for candidate in candidates:
                if images and candidate == "sarvam-prism":
                    continue  # Prism only accepts text.

                # LiteLLM handles Gemini natively and injects Sarvam credentials on its pass-through route.
                route = "/sarvam/v2/systemone" if candidate in ("sarvam-prism", "clef") else "/v1/systemone"
                endpoint = f"{proxy_root}{route}"
                payload: Dict[str, Any] = {"model": candidate, "state": state, "questions": questions}
                if images:
                    payload["images"] = images

                try:
                    data = await decision_attempt(client, endpoint, headers, payload)
                    latency_ms = (time.time() - start_time) * 1000
                    resolved_model = data.get("model", candidate)
                    logger.info(
                        f"[LiteLLMGateway] Decision '{resolved_model}' completed in {latency_ms:.1f}ms"
                    )
                    return {
                        "model": resolved_model,
                        "answers": data.get("answers") or {},
                        "usage": data.get("usage") or {},
                        "latency_ms": latency_ms,
                    }
                except TokenBudgetExceeded:
                    raise
                except Exception as exc:
                    last_error = exc
                    logger.warning(
                        f"[LiteLLMGateway] Decision model '{candidate}' failed ({type(exc).__name__}); trying fallback if available."
                    )

        raise last_error or RuntimeError("All decision models failed.")


# Global instance
litellm_gateway = LiteLLMGateway()

