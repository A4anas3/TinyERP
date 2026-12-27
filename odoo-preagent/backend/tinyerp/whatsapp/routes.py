"""WhatsApp messages a signed-in office user confirmed in the chat. The language model cannot call these."""

from __future__ import annotations

from typing import Any, Dict, Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, Request
from pydantic import BaseModel, Field, field_validator

from security.jwt_auth import require_school_role
from tinyerp.core.auth_context import caller_auth_context, normalize_jwt
from tinyerp.erp.client import ErpApiError, erp_get_full
from tinyerp.whatsapp.bridge import message_status, send_text, whatsapp_number

whatsapp_router = APIRouter(prefix="/tinyerp/whatsapp", tags=["WhatsApp"])


class SendWhatsAppRequest(BaseModel):
    message: str = Field(..., max_length=1000)

    @field_validator("message")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Write a message first.")
        return value.strip()


class WhatsAppResult(BaseModel):
    status: Literal["sent", "failed", "offline", "unknown"]
    message_id: Optional[str] = None
    detail: Optional[str] = None


@whatsapp_router.post("/enquiries/{enquiry_id}/messages", response_model=WhatsAppResult)
async def send_to_enquiry(
    enquiry_id: UUID,
    body: SendWhatsAppRequest,
    request: Request,
    claims: dict = Depends(require_school_role),
) -> Dict[str, Any]:
    """The phone comes from the ERP, read as this user, so the browser cannot choose the recipient."""
    with caller_auth_context(claims=claims, token=normalize_jwt(request.headers.get("authorization"))):
        try:
            enquiry = await erp_get_full(f"/api/v1/enquiries/{enquiry_id}")
        except ErpApiError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    number = whatsapp_number(enquiry.get("phone"))
    if not number:
        return {"status": "failed", "detail": "This enquiry has no valid phone number."}
    return await send_text(number, body.message)


@whatsapp_router.get("/messages/{message_id}", dependencies=[Depends(require_school_role)])
async def get_message_status(message_id: str = Path(pattern=r"^[A-Za-z0-9]{8,64}$")) -> Dict[str, str]:
    return {"status": await message_status(message_id)}
