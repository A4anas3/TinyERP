"""
Input media validation, secret scrubbing, and PDF title/fallback helpers
for MainAgentOrchestrator.
"""

import base64
import re
from typing import Any, Dict, List, Optional

from tinyerp.core.user_messages import CAPACITY_NOTICE
from tinyerp.core.runtime_settings import agent_settings


def detect_image_mime_type(data: bytes) -> str:
    """Sniffs image MIME type from raw magic bytes (defaults to image/jpeg)."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"GIF87a") or data.startswith(b"GIF89a"):
        return "image/gif"
    if data.startswith(b"RIFF") and b"WEBP" in data[8:16]:
        return "image/webp"
    return "image/jpeg"


def extract_pdf_title(markdown_text: str, plan: Dict[str, Any]) -> str:
    """Derives a clean PDF document title from plan metadata or leading markdown H1."""
    explicit = str(plan.get("document_title") or "").strip()
    if explicit:
        return explicit
    for line in (markdown_text or "").splitlines():
        stripped = line.strip()
        if stripped.startswith("#"):
            heading = re.sub(r"^#+\s*", "", stripped).strip()
            heading = re.sub(r"^[^\w\s]+\s*", "", heading).strip()
            if heading and len(heading) <= 100 and heading.lower() not in {"your pdf is ready", "table of contents"}:
                return heading
    return f"TinyERP Copilot {plan.get('domain', 'ERP')} Report"


def scrub_secrets(text: str) -> str:
    """Scrubs internal tokens, API keys, JWTs, and database URIs from outgoing responses."""
    if not text:
        return ""
    text = re.sub(r"\bBearer\s+[A-Za-z0-9._\-]{16,}", "Bearer [REDACTED_TOKEN]", text, flags=re.I)
    text = re.sub(r"\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\b", "[REDACTED_JWT]", text)
    text = re.sub(
        r"(?:sk-[a-zA-Z0-9_\-]{20,}|AIza[a-zA-Z0-9_\-]{30,}|tvly-[a-zA-Z0-9_\-]{16,}"
        r"|nvapi-[a-zA-Z0-9_\-]{16,}|gh[pousr]_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9_]{20,}"
        r"|AKIA[0-9A-Z]{16})",
        "[REDACTED_API_KEY]",
        text,
    )
    text = re.sub(r"(?:mongodb(?:\+srv)?|postgres(?:ql)?|redis):\/\/[^\s]+", "[REDACTED_CONNECTION_URI]", text)
    return text


def build_sanitized_fallback_response() -> str:
    """Return a retry notice without exposing internal execution details."""
    return CAPACITY_NOTICE


def _validate_single_photo(photo: Any, idx: int, max_bytes: int) -> str:
    # 1. Raw binary bytes / bytearray
    if isinstance(photo, (bytes, bytearray)):
        byte_len = len(photo)
        if byte_len == 0:
            raise ValueError(f"Photo #{idx + 1} is empty (0 bytes).")
        if byte_len > max_bytes:
            raise ValueError(
                f"Photo #{idx + 1} exceeds the 5MB size limit "
                f"({byte_len} bytes; limit is {max_bytes} bytes)."
            )
        mime = detect_image_mime_type(bytes(photo))
        b64 = base64.b64encode(photo).decode("utf-8")
        return f"data:{mime};base64,{b64}"

    # 2. String (Data URI, URL, or raw base64)
    if isinstance(photo, str):
        s = photo.strip()
        if not s:
            raise ValueError(f"Photo #{idx + 1} cannot be an empty string.")

        if s.startswith("http://") or s.startswith("https://"):
            if len(s) > 2048:
                raise ValueError(f"Photo #{idx + 1} URL exceeds maximum allowable length (2048 chars).")
            return s

        if s.startswith("data:image/") or s.startswith("data:;base64,"):
            if "," not in s:
                raise ValueError(f"Photo #{idx + 1} has malformed data URI.")
            header, data_part = s.split(",", 1)
            if ";base64" in header:
                clean_b64 = re.sub(r"\s+", "", data_part)
                try:
                    decoded = base64.b64decode(clean_b64, validate=True)
                except Exception:
                    try:
                        decoded = base64.b64decode(clean_b64)
                    except Exception as b64_err:
                        raise ValueError(f"Photo #{idx + 1} contains invalid base64 data: {b64_err}")
                byte_len = len(decoded)
                if byte_len == 0:
                    raise ValueError(f"Photo #{idx + 1} is empty (0 bytes).")
                if byte_len > max_bytes:
                    raise ValueError(
                        f"Photo #{idx + 1} exceeds the 5MB size limit "
                        f"({byte_len} bytes; limit is {max_bytes} bytes)."
                    )
                return f"{header},{clean_b64}"
            raw = data_part.encode("utf-8")
            if len(raw) > max_bytes:
                raise ValueError(
                    f"Photo #{idx + 1} exceeds the 5MB size limit "
                    f"({len(raw)} bytes; limit is {max_bytes} bytes)."
                )
            return s

        clean_b64 = re.sub(r"\s+", "", s)
        try:
            decoded = base64.b64decode(clean_b64, validate=True)
        except Exception:
            try:
                decoded = base64.b64decode(clean_b64)
            except Exception:
                raise ValueError(f"Photo #{idx + 1} is not a valid URL or base64 image string.")
        byte_len = len(decoded)
        if byte_len == 0:
            raise ValueError(f"Photo #{idx + 1} is empty (0 bytes).")
        if byte_len > max_bytes:
            raise ValueError(
                f"Photo #{idx + 1} exceeds the 5MB size limit "
                f"({byte_len} bytes; limit is {max_bytes} bytes)."
            )
        mime = detect_image_mime_type(decoded)
        return f"data:{mime};base64,{clean_b64}"

    # 3. Dictionary
    if isinstance(photo, dict):
        if "url" in photo:
            return _validate_single_photo(photo["url"], idx, max_bytes)
        if "image_url" in photo:
            val = photo["image_url"]
            if isinstance(val, dict) and "url" in val:
                return _validate_single_photo(val["url"], idx, max_bytes)
            if isinstance(val, str):
                return _validate_single_photo(val, idx, max_bytes)
        if "bytes" in photo:
            raw_b = photo["bytes"]
            if not isinstance(raw_b, (bytes, bytearray)):
                raise ValueError(f"Photo #{idx + 1} 'bytes' field must be bytes or bytearray.")
            byte_len = len(raw_b)
            if byte_len == 0:
                raise ValueError(f"Photo #{idx + 1} is empty (0 bytes).")
            if byte_len > max_bytes:
                raise ValueError(
                    f"Photo #{idx + 1} exceeds the 5MB size limit "
                    f"({byte_len} bytes; limit is {max_bytes} bytes)."
                )
            mime = photo.get("mime_type") or detect_image_mime_type(bytes(raw_b))
            b64 = base64.b64encode(raw_b).decode("utf-8")
            return f"data:{mime};base64,{b64}"
        raise ValueError(f"Photo #{idx + 1} dict does not contain recognized keys ('url', 'image_url', or 'bytes').")

    raise ValueError(f"Photo #{idx + 1} has unsupported type: {type(photo).__name__}")


def validate_and_sanitize_photos(raw_photos: Optional[Any]) -> List[str]:
    """
    Validates and sanitizes up to max_photos_per_request input photos (max 5MB each)
    into standardized image URLs or data URIs.
    """
    if raw_photos is None:
        return []

    if isinstance(raw_photos, (str, bytes, bytearray, dict)):
        photos_list = [raw_photos]
    elif isinstance(raw_photos, (list, tuple)):
        photos_list = list(raw_photos)
    else:
        raise ValueError(f"Invalid photos input: expected list or image, got {type(raw_photos).__name__}")

    max_photos = agent_settings.runtime.max_photos_per_request
    max_bytes = agent_settings.runtime.max_photo_size_bytes

    if len(photos_list) > max_photos:
        raise ValueError(
            f"Maximum of {max_photos} photos allowed at a time. Received {len(photos_list)}."
        )

    return [_validate_single_photo(p, i, max_bytes) for i, p in enumerate(photos_list)]
