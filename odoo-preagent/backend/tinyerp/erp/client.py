"""Read-only HTTP client for the TinyERP (`driving-school`) REST API.

Every call forwards the signed-in user's own JWT, so the ERP enforces its normal role rules and
this service never needs an ERP service account. Only GET is exposed: the agent cannot write.
"""

from __future__ import annotations

import logging
import os
import re
from datetime import datetime
from typing import Any, Dict, Optional
from uuid import UUID
from zoneinfo import ZoneInfo

import httpx

from tinyerp.core.auth_context import get_caller_jwt

logger = logging.getLogger(__name__)

IST = ZoneInfo("Asia/Kolkata")
DEFAULT_ERP_API_BASE_URL = "http://localhost:8082"
MAX_LIST_ITEMS = 50

_INSTANT = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$")

# Never needed to answer a question, so never sent to the model provider.
_PRIVATE_KEYS = frozenset({
    "dateOfBirth", "address", "pickupAddress", "pickupLat", "pickupLng",
    "parentName", "parentPhone", "parentEmail",
    "llNumber", "dlNumber", "llApplicationNo", "bookingRef", "referenceNo",
    "photoDownloadUrl", "photoUrl", "photoUrlExpiresAt", "fileUrl", "fileUrlExpiresAt",
    "formPdfDownloadUrl", "downloadUrlExpiresAt", "receiptUrl", "receiptUrlExpiresAt", "billUrl", "billUrlExpiresAt",
    "billPath", "pdfPath", "learnerAddress", "idLastFour", "otherContactName", "otherContactPhone",
    "chassisNo", "engineNo", "paymentRef",
    "downloadUrl", "filePath", "objectKey", "fileKey", "signatureUrl", "token",
})
_NOISE_KEYS = frozenset({"version", "createdAt", "updatedAt", "requestKey"})


class ErpApiError(Exception):
    """An ERP call failed. `message` is safe to show to the user and the model."""

    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def erp_base_url() -> str:
    return (os.getenv("ERP_API_BASE_URL") or DEFAULT_ERP_API_BASE_URL).strip().rstrip("/")


def _timeout_seconds() -> float:
    return float(os.getenv("ERP_API_TIMEOUT_SECONDS") or 15)


def clean_uuid(value: str, field: str) -> str:
    """Model-supplied IDs become URL path segments, so accept nothing except a real UUID."""
    try:
        return str(UUID(str(value).strip()))
    except (ValueError, AttributeError) as exc:
        raise ErpApiError(400, f"{field} must be the record's UUID from an earlier lookup, not a name or number.") from exc


def compact(value: Any) -> Any:
    """Drop private/empty fields, cap long lists, and show times in IST."""
    if isinstance(value, dict):
        return {
            key: compact(item)
            for key, item in value.items()
            if key not in _PRIVATE_KEYS and key not in _NOISE_KEYS and item is not None
        }
    if isinstance(value, list):
        items = [compact(item) for item in value[:MAX_LIST_ITEMS]]
        if len(value) > MAX_LIST_ITEMS:
            items.append({"truncated": True, "shown": MAX_LIST_ITEMS, "total": len(value)})
        return items
    if isinstance(value, str) and _INSTANT.match(value):
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(IST).strftime("%Y-%m-%d %H:%M IST")
    return value


_STATUS_MESSAGES = {
    401: "Your session has expired. Please sign in again.",
    403: "Your role does not have access to this information in TinyERP.",
    404: "TinyERP has no such record.",
    429: "TinyERP is receiving too many requests. Please try again shortly.",
}


async def erp_get(path: str, params: Optional[Dict[str, Any]] = None) -> Any:
    """GET an ERP endpoint as the current caller and return compacted JSON."""
    return compact(await erp_get_full(path, params))


async def erp_get_full(path: str, params: Optional[Dict[str, Any]] = None) -> Any:
    """GET without compacting, for checks inside a tool. Never return this to the model."""
    token = get_caller_jwt()
    if not token:
        raise ErpApiError(401, _STATUS_MESSAGES[401])
    query = {
        key: str(value).lower() if isinstance(value, bool) else value
        for key, value in (params or {}).items()
        if value is not None and value != ""
    }
    try:
        async with httpx.AsyncClient(base_url=erp_base_url(), timeout=_timeout_seconds()) as client:
            response = await client.get(
                path, params=query, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"}
            )
    except httpx.HTTPError as exc:
        logger.warning("[ErpClient] GET %s failed (%s)", path, type(exc).__name__)
        raise ErpApiError(503, "TinyERP could not be reached, so there is no live data for this question.") from exc

    if response.is_success:
        try:
            return response.json()
        except ValueError as exc:
            raise ErpApiError(502, "TinyERP returned an unreadable response.") from exc

    logger.info("[ErpClient] GET %s -> %s", path, response.status_code)
    message = _STATUS_MESSAGES.get(response.status_code)
    if message is None and response.status_code < 500:
        try:
            message = str(response.json().get("message") or "")[:300]
        except (ValueError, AttributeError):
            message = ""
    raise ErpApiError(response.status_code, message or "TinyERP could not complete this lookup.")


async def erp_reachable() -> bool:
    """Unauthenticated liveness probe used by /health."""
    try:
        async with httpx.AsyncClient(base_url=erp_base_url(), timeout=3) as client:
            # Any HTTP answer proves the ERP is up; its aggregate status also covers mail, disk, etc.
            await client.get("/actuator/health")
        return True
    except httpx.HTTPError:
        return False
