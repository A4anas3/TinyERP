"""Client for the WhatsApp bridge (whatsapp-server). Never logs phone numbers, message text or the key."""

from __future__ import annotations

import logging
import os
import re
from typing import Any, Dict, Optional

import httpx

logger = logging.getLogger(__name__)

SEND_TIMEOUT_SECONDS = 40
STATUS_TIMEOUT_SECONDS = 5


def _client(timeout: float) -> Optional[httpx.AsyncClient]:
    # Not WHATSAPP_BRIDGE_URL: that one also switches on the ERP's automatic WhatsApp reminders.
    base_url = (os.getenv("TINYAI_WHATSAPP_BRIDGE_URL") or "").strip().rstrip("/")
    if not base_url:
        return None
    key = (os.getenv("WHATSAPP_BRIDGE_API_KEY") or "").strip()
    return httpx.AsyncClient(base_url=base_url, timeout=timeout, headers={"X-API-Key": key} if key else {})


def whatsapp_number(phone: Any) -> Optional[str]:
    """Digits with a country code. Bare 10-digit numbers are Indian."""
    text = str(phone or "").strip()
    digits = re.sub(r"\D", "", text).lstrip("0")
    if len(digits) == 10 and not text.startswith("+"):
        return f"91{digits}"
    return digits if 8 <= len(digits) <= 15 else None


async def bridge_online() -> bool:
    """True only when the bridge is reachable, accepts our key and is paired and connected."""
    client = _client(STATUS_TIMEOUT_SECONDS)
    if client is None:
        return False
    try:
        async with client:
            response = await client.get("/api/auth/status")
        if not response.is_success:
            logger.warning("[WhatsApp] Bridge status -> %s", response.status_code)
            return False
        state = response.json()
        return bool(state.get("connected") and state.get("logged_in"))
    except (httpx.HTTPError, ValueError, AttributeError) as exc:
        logger.warning("[WhatsApp] Bridge status failed (%s)", type(exc).__name__)
        return False


async def send_text(number: str, message: str) -> Dict[str, Any]:
    """Send once. `offline` and `failed` mean nothing was sent; `unknown` means it may have been."""
    if not await bridge_online():
        return {"status": "offline", "detail": "The WhatsApp bridge is offline or not paired."}
    unknown = {
        "status": "unknown",
        "detail": "WhatsApp did not confirm this message. Check the chat on the phone before sending again.",
    }
    try:
        async with _client(SEND_TIMEOUT_SECONDS) as client:
            response = await client.post(
                "/api/send", json={"recipient": number, "message": message, "verify_recipient": True}
            )
        body = response.json()
    except httpx.ConnectError:
        return {"status": "offline", "detail": "The WhatsApp bridge is offline or not paired."}
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("[WhatsApp] Send not confirmed (%s)", type(exc).__name__)
        return unknown
    if response.is_success and body.get("success"):
        return {"status": "sent", "message_id": body.get("message_id")}
    logger.warning("[WhatsApp] Send -> %s", response.status_code)
    if response.status_code == 422:
        return {"status": "failed", "detail": "This number is not on WhatsApp."}
    return {"status": "failed", "detail": "WhatsApp did not accept the message."}


async def message_status(message_id: str) -> str:
    """sent, delivered, read, or unknown when the bridge cannot tell."""
    client = _client(STATUS_TIMEOUT_SECONDS)
    if client is None:
        return "unknown"
    try:
        async with client:
            response = await client.get("/api/message/status", params={"id": message_id})
        status = response.json().get("status") if response.is_success else None
    except (httpx.HTTPError, ValueError, AttributeError):
        return "unknown"
    return status if status in {"sent", "delivered", "read"} else "unknown"
