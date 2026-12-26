"""Strands Model Factory routing exclusively through the TinyERP Copilot LiteLLM Proxy."""

from __future__ import annotations

import os
from typing import Optional

import httpx
from openai import APIConnectionError, AuthenticationError, NotFoundError
from strands.models.openai import OpenAIModel

from tinyerp.strands.config.settings import StrandsEngineSettings, get_strands_settings


def resolve_litellm_proxy_key() -> str:
    """Resolves the LiteLLM Proxy bearer key from environment variables."""
    return (
        os.getenv("LITELLM_VIRTUAL_KEY")
        or os.getenv("LITELLM_API_KEY")
        or os.getenv("LITELLM_MASTER_KEY")
        or "sk-litellm-master-key"
    ).strip()


async def model_proxy_reachable() -> bool:
    """True if the LiteLLM proxy answers HTTP at all. Does not prove the provider key works."""
    base = (os.getenv("LITELLM_PROXY_URL") or get_strands_settings().model.base_url).strip().rstrip("/")
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            await client.get(f"{base}/models")
        return True
    except httpx.HTTPError:
        return False


def is_model_unavailable(exc: Optional[BaseException]) -> bool:
    """True when the LiteLLM proxy or its model/key is the cause, i.e. an operator must fix setup."""
    seen = set()
    while exc is not None and id(exc) not in seen:
        if isinstance(exc, (APIConnectionError, AuthenticationError, NotFoundError)):
            return True
        seen.add(id(exc))
        exc = exc.__cause__ or exc.__context__
    return False


def build_strands_litellm_model(
    *,
    model_id: Optional[str] = None,
    temperature: Optional[float] = None,
    max_tokens: Optional[int] = None,
    timeout_seconds: Optional[float] = None,
    stream: Optional[bool] = None,
    settings: Optional[StrandsEngineSettings] = None,
) -> OpenAIModel:
    """
    Creates an OpenAI-compatible Strands `OpenAIModel` bound strictly to
    the LiteLLM Proxy (`http://127.0.0.1:4001/v1` by default).
    """
    cfg = settings or get_strands_settings()
    resolved_model = (model_id or cfg.model.model_id or "main-agent").strip()
    resolved_base = (os.getenv("LITELLM_PROXY_URL") or cfg.model.base_url or "http://127.0.0.1:4001/v1").strip().rstrip("/")
    resolved_temp = cfg.model.temperature if temperature is None else float(temperature)
    resolved_max_tokens = cfg.model.max_tokens if max_tokens is None else int(max_tokens)
    resolved_stream = cfg.model.stream if stream is None else bool(stream)
    resolved_timeout = float(cfg.model.timeout_seconds or 300.0) if timeout_seconds is None else float(timeout_seconds)

    return OpenAIModel(
        client_args={
            "base_url": resolved_base,
            "api_key": resolve_litellm_proxy_key(),
            "timeout": resolved_timeout,
        },
        model_id=resolved_model,
        params={
            "temperature": resolved_temp,
            "max_tokens": resolved_max_tokens,
        },
        stream=resolved_stream,
    )
