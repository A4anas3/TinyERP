"""
Service layer for admin-managed shared PDFs stored under OCI `public-pdfs/`.

Admins upload/delete via `require_admin_role`; logged-in users list and download
via opaque `/runs/files/{file_id}` URLs without exposing OCI bucket or key prefixes.
"""

import asyncio
from datetime import datetime, timezone
import io
import logging
import os
import re
import uuid
from typing import Any, Dict, Optional, Tuple
from zoneinfo import ZoneInfo

from tinyerp.memory.models import PlatformPdfDocument
from tinyerp.core.storage.private_object_store import (
    PrivateObjectStore,
    build_public_pdf_key,
    private_object_store,
)

logger = logging.getLogger(__name__)

KOLKATA_TZ = ZoneInfo("Asia/Kolkata")
MAX_PUBLIC_PDF_BYTES = int(os.getenv("PUBLIC_PDF_MAX_BYTES", str(25 * 1024 * 1024)))
_SAFE_FILE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{4,64}$")


def sanitize_public_pdf_filename(raw_name: Optional[str], file_id: str) -> str:
    """Produces a safe `.pdf` filename without path separators or header injection characters."""
    base_name = os.path.basename((raw_name or "").strip())
    clean = re.sub(r"[^A-Za-z0-9._-]+", "_", base_name).strip("._")
    if not clean:
        return f"TinyERP Copilot_{file_id}.pdf"
    if not clean.lower().endswith(".pdf"):
        clean += ".pdf"
    return clean[:100]


def validate_public_pdf_bytes(pdf_bytes: bytes) -> Optional[int]:
    """Validates non-empty PDF payload, size ceiling, `%PDF-` signature, and extracts page count."""
    if not pdf_bytes:
        raise ValueError("Uploaded PDF file is empty.")
    if len(pdf_bytes) > MAX_PUBLIC_PDF_BYTES:
        max_mb = MAX_PUBLIC_PDF_BYTES // (1024 * 1024)
        raise ValueError(f"PDF exceeds maximum allowed size of {max_mb} MB.")
    if b"%PDF-" not in pdf_bytes[:1024]:
        raise ValueError("Uploaded file is not a valid PDF document.")

    try:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(pdf_bytes))
        return len(reader.pages)
    except Exception:
        return None


def serialize_public_pdf(doc: PlatformPdfDocument) -> Dict[str, Any]:
    """Serializes a shared PDF record with an opaque URL (never exposes OCI bucket/object_key)."""
    c_at = doc.created_at
    if c_at:
        c_at = (
            c_at.replace(tzinfo=timezone.utc).astimezone(KOLKATA_TZ)
            if c_at.tzinfo is None
            else c_at.astimezone(KOLKATA_TZ)
        )
    return {
        "file_id": doc.file_id,
        "title": doc.title,
        "filename": doc.filename,
        "category": doc.category,
        "description": doc.description,
        "mime_type": doc.mime_type,
        "size_bytes": int(doc.size_bytes or 0),
        "pages": doc.pages,
        "url": f"/runs/files/{doc.file_id}",
        "created_at": c_at.isoformat() if c_at else datetime.now(KOLKATA_TZ).isoformat(),
    }


async def upload_public_pdf(
    *,
    pdf_bytes: bytes,
    raw_filename: Optional[str],
    title: Optional[str],
    category: Optional[str],
    description: Optional[str],
    admin_user_id: str,
    store: Optional[PrivateObjectStore] = None,
) -> Dict[str, Any]:
    """Validates and uploads an admin-provided PDF under OCI `public-pdfs/{file_id}.pdf`."""
    pages = validate_public_pdf_bytes(pdf_bytes)
    active_store = store or private_object_store

    file_id = f"pub_{uuid.uuid4().hex[:16]}"
    safe_filename = sanitize_public_pdf_filename(raw_filename, file_id)
    clean_title = (
        str(title or "").strip()[:160]
        or os.path.splitext(safe_filename)[0].replace("_", " ").strip()[:160]
        or file_id
    )
    clean_category = re.sub(r"[^A-Za-z0-9_-]+", "_", str(category or "general").strip().lower()).strip("_")[:48] or "general"
    clean_description = str(description or "").strip()[:500]
    object_key = build_public_pdf_key(file_id)

    stored = await asyncio.to_thread(
        active_store.put_private_bytes,
        object_key=object_key,
        data=pdf_bytes,
        content_type="application/pdf",
        metadata={
            "scope": "public",
            "file_id": file_id,
            "filename": safe_filename[:120],
        },
    )

    now = datetime.utcnow()
    doc = PlatformPdfDocument(
        file_id=file_id,
        title=clean_title,
        filename=safe_filename,
        category=clean_category,
        description=clean_description,
        mime_type="application/pdf",
        size_bytes=len(pdf_bytes),
        pages=pages,
        provider=str(stored.get("provider") or active_store.resolve_provider()),
        bucket=stored.get("bucket"),
        object_key=str(stored.get("object_key") or object_key),
        uploaded_by=str(admin_user_id or "admin"),
        created_at=now,
        updated_at=now,
    )
    try:
        await doc.insert()
    except Exception:
        try:
            await asyncio.to_thread(
                active_store.delete_private_bytes,
                doc.object_key,
                provider=doc.provider,
                bucket=doc.bucket,
            )
        except Exception as cleanup_err:
            logger.warning("[PublicPdfStore] Failed OCI rollback for %s: %s", file_id, cleanup_err)
        raise

    return serialize_public_pdf(doc)


async def list_public_pdfs(
    *,
    category: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 40,
    page: int = 1,
) -> Dict[str, Any]:
    """Lists admin-shared PDFs with pagination and optional category/text filtering."""
    query: Dict[str, Any] = {}
    if category and str(category).strip():
        clean_cat = re.sub(r"[^A-Za-z0-9_-]+", "_", str(category).strip().lower()).strip("_")
        if clean_cat:
            query["category"] = clean_cat
    if search and str(search).strip():
        escaped = re.escape(str(search).strip()[:80])
        query["$or"] = [
            {"title": {"$regex": escaped, "$options": "i"}},
            {"filename": {"$regex": escaped, "$options": "i"}},
            {"description": {"$regex": escaped, "$options": "i"}},
        ]

    safe_limit = max(1, min(int(limit or 40), 100))
    safe_page = max(1, int(page or 1))
    skip = (safe_page - 1) * safe_limit

    total = await PlatformPdfDocument.find(query).count()
    docs = (
        await PlatformPdfDocument.find(query)
        .sort("-created_at")
        .skip(skip)
        .limit(safe_limit)
        .to_list()
    )

    return {
        "items": [serialize_public_pdf(d) for d in docs],
        "total": total,
        "page": safe_page,
        "limit": safe_limit,
    }


async def get_public_pdf_bytes(
    *,
    file_id: str,
    store: Optional[PrivateObjectStore] = None,
) -> Optional[Tuple[PlatformPdfDocument, bytes]]:
    """Fetches shared PDF bytes from OCI strictly from the `public-pdfs/` namespace."""
    if not _SAFE_FILE_ID_RE.match(file_id or ""):
        raise ValueError("Invalid file_id.")

    doc = await PlatformPdfDocument.find_one({"file_id": file_id})
    if doc is None:
        return None
    if not str(doc.object_key or "").startswith("public-pdfs/"):
        raise PermissionError("Stored object key is outside the allowed public-pdfs namespace.")

    active_store = store or private_object_store
    fetched = await asyncio.to_thread(
        active_store.get_private_bytes,
        doc.object_key,
        provider=doc.provider,
        bucket=doc.bucket,
    )
    if not fetched or not fetched[0]:
        return None
    return doc, fetched[0]


async def delete_public_pdf(
    *,
    file_id: str,
    store: Optional[PrivateObjectStore] = None,
) -> bool:
    """Deletes an admin-shared PDF from both OCI `public-pdfs/` and MongoDB."""
    if not _SAFE_FILE_ID_RE.match(file_id or ""):
        raise ValueError("Invalid file_id.")

    doc = await PlatformPdfDocument.find_one({"file_id": file_id})
    if doc is None:
        return False

    active_store = store or private_object_store
    if str(doc.object_key or "").startswith("public-pdfs/"):
        await asyncio.to_thread(
            active_store.delete_private_bytes,
            doc.object_key,
            provider=doc.provider,
            bucket=doc.bucket,
        )
    await doc.delete()
    return True
