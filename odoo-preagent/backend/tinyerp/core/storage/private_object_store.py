"""
Centralized Private Cloud Object Storage Library for tinyerp.

Supports switching storage providers dynamically via environment variables:
  OBJECT_STORAGE_PROVIDER = "oracle" | "gcp" | "local" | "auto"

- Oracle Cloud Infrastructure (OCI): Private Object Storage via S3-compatible API (boto3 s3v4).
- Google Cloud Platform (GCP): Private GCS bucket via google-cloud-storage.
- Local fallback (dev / auto): Sandboxed local cache directory with strict path-traversal guards.

Note: Keeps gcs_pdf_store.py (AES-256-GCM encrypted PDF storage) untouched.
"""

import base64
import hashlib
import io
import logging
import os
import re
from pathlib import Path
from threading import Lock
from typing import Any, Dict, Optional, Protocol, Tuple

from PIL import Image, ImageOps

logger = logging.getLogger(__name__)

_SAFE_ID_RE = re.compile(r"^[A-Za-z0-9_.:-]{1,128}$")
_SAFE_KEY_RE = re.compile(r"^[A-Za-z0-9/_.-]{1,512}$")
_REPO_ROOT = Path(__file__).resolve().parents[3]
_DEFAULT_LOCAL_CACHE = _REPO_ROOT / "AiAnalysis" / ".private_media_cache"
_DEFAULT_GCS_SA_PATH = _REPO_ROOT / "config" / "gcs-credentials.json"


def _validate_object_key(object_key: str) -> str:
    clean = str(object_key or "").strip().lstrip("/")
    if not clean or ".." in clean or not _SAFE_KEY_RE.match(clean):
        raise ValueError(f"Unsafe or invalid object key: '{object_key}'")
    return clean


def _decode_raw_image(raw_input: Any) -> bytes:
    if isinstance(raw_input, (bytes, bytearray)):
        return bytes(raw_input)
    if not isinstance(raw_input, str):
        raise ValueError("Image payload must be bytes or a base64 data URI string.")
    text = raw_input.strip()
    if text.startswith("data:") and "," in text:
        _, b64_part = text.split(",", 1)
    else:
        b64_part = text
    return base64.b64decode(b64_part, validate=True)


def compress_image_to_webp(
    raw_input: Any,
    *,
    max_dimension: int = 1600,
    quality: int = 82,
) -> Dict[str, Any]:
    """
    Normalizes EXIF orientation, resizes large images, and compresses to private WebP bytes.
    """
    raw_bytes = _decode_raw_image(raw_input)
    if not raw_bytes:
        raise ValueError("Empty image payload.")

    with Image.open(io.BytesIO(raw_bytes)) as img:
        oriented = ImageOps.exif_transpose(img)
        if oriented.mode not in ("RGB", "RGBA"):
            has_alpha = "A" in oriented.getbands() or "transparency" in (oriented.info or {})
            oriented = oriented.convert("RGBA" if has_alpha else "RGB")

        if max(oriented.size) > max_dimension:
            oriented.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)

        width, height = oriented.size
        buf = io.BytesIO()
        oriented.save(buf, format="WEBP", quality=quality, method=4)
        webp_bytes = buf.getvalue()

    return {
        "bytes": webp_bytes,
        "mime_type": "image/webp",
        "width": width,
        "height": height,
        "size_bytes": len(webp_bytes),
    }


def build_chat_image_key(owner_id: str, session_id: str, image_id: str, ext: str = "webp") -> str:
    """Builds an opaque user- and chat-scoped key without exposing raw user identifiers."""
    clean_owner = str(owner_id or "").strip()
    clean_session = str(session_id or "").strip()
    clean_image = str(image_id or "").strip()
    if not clean_owner or not _SAFE_ID_RE.match(clean_session) or not _SAFE_ID_RE.match(clean_image):
        raise ValueError("Invalid owner_id, session_id, or image_id for private image storage.")
    owner_hash = hashlib.sha256(clean_owner.encode("utf-8")).hexdigest()[:24]
    session_hash = hashlib.sha256(clean_session.encode("utf-8")).hexdigest()[:24]
    clean_ext = re.sub(r"[^a-z0-9]", "", ext.lower()) or "webp"
    return f"chat-images/{owner_hash}/{session_hash}/{clean_image}.{clean_ext}"


def build_public_pdf_key(file_id: str) -> str:
    """Builds a hidden `public-pdfs/{file_id}.pdf` object key for admin-managed shared PDFs."""
    clean_id = str(file_id or "").strip()
    if not _SAFE_ID_RE.match(clean_id):
        raise ValueError("Invalid file_id for public PDF storage.")
    return f"public-pdfs/{clean_id}.pdf"


class _StorageBackend(Protocol):
    provider_name: str
    bucket_name: str

    def is_configured(self) -> bool: ...
    def put_bytes(
        self,
        object_key: str,
        data: bytes,
        content_type: str,
        metadata: Optional[Dict[str, str]] = None,
        bucket: Optional[str] = None,
    ) -> Dict[str, Any]: ...
    def get_bytes(self, object_key: str, bucket: Optional[str] = None) -> Optional[Tuple[bytes, str]]: ...
    def delete(self, object_key: str, bucket: Optional[str] = None) -> bool: ...


class _OracleS3Backend:
    """Oracle Cloud Infrastructure (OCI) Object Storage via native S3-compatible endpoint."""

    provider_name = "oracle"

    def __init__(self) -> None:
        self._client = None
        self._lock = Lock()

    @property
    def namespace(self) -> str:
        return (os.getenv("OCI_NAMESPACE") or "").strip()

    @property
    def region(self) -> str:
        return (os.getenv("OCI_REGION") or "ap-mumbai-1").strip()

    @property
    def bucket_name(self) -> str:
        return (os.getenv("OCI_PRIVATE_BUCKET") or os.getenv("OCI_BUCKET_NAME") or "").strip()

    @property
    def endpoint_url(self) -> str:
        explicit = (os.getenv("OCI_S3_ENDPOINT") or "").strip()
        if explicit:
            return explicit
        if not self.namespace:
            return ""
        return f"https://{self.namespace}.compat.objectstorage.{self.region}.oraclecloud.com"

    def is_configured(self) -> bool:
        return bool(
            self.bucket_name
            and self.endpoint_url
            and (os.getenv("OCI_ACCESS_KEY_ID") or "").strip()
            and (os.getenv("OCI_SECRET_ACCESS_KEY") or "").strip()
        )

    def _get_client(self):
        if self._client is not None:
            return self._client
        if not self.is_configured():
            return None
        with self._lock:
            if self._client is not None:
                return self._client
            import boto3
            from botocore.config import Config

            self._client = boto3.client(
                "s3",
                endpoint_url=self.endpoint_url,
                aws_access_key_id=(os.getenv("OCI_ACCESS_KEY_ID") or "").strip(),
                aws_secret_access_key=(os.getenv("OCI_SECRET_ACCESS_KEY") or "").strip(),
                region_name=self.region,
                config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
            )
            return self._client

    def put_bytes(
        self,
        object_key: str,
        data: bytes,
        content_type: str,
        metadata: Optional[Dict[str, str]] = None,
        bucket: Optional[str] = None,
    ) -> Dict[str, Any]:
        client = self._get_client()
        if client is None:
            raise RuntimeError("Oracle Object Storage is not configured.")
        clean_key = _validate_object_key(object_key)
        target_bucket = (bucket or self.bucket_name).strip()
        client.put_object(
            Bucket=target_bucket,
            Key=clean_key,
            Body=data,
            ContentType=content_type,
            CacheControl="private, no-store",
            Metadata={str(k): str(v)[:200] for k, v in (metadata or {}).items()},
        )
        return {
            "provider": self.provider_name,
            "bucket": target_bucket,
            "object_key": clean_key,
            "size_bytes": len(data),
        }

    def get_bytes(self, object_key: str, bucket: Optional[str] = None) -> Optional[Tuple[bytes, str]]:
        client = self._get_client()
        if client is None:
            return None
        clean_key = _validate_object_key(object_key)
        target_bucket = (bucket or self.bucket_name).strip()
        try:
            resp = client.get_object(Bucket=target_bucket, Key=clean_key)
            body = resp["Body"].read()
            ctype = str(resp.get("ContentType") or "application/octet-stream")
            return body, ctype
        except Exception as exc:
            err_code = str(getattr(exc, "response", {}).get("Error", {}).get("Code") or "")
            if err_code in ("NoSuchKey", "404", "NotFound"):
                return None
            raise

    def delete(self, object_key: str, bucket: Optional[str] = None) -> bool:
        client = self._get_client()
        if client is None:
            return False
        clean_key = _validate_object_key(object_key)
        target_bucket = (bucket or self.bucket_name).strip()
        client.delete_object(Bucket=target_bucket, Key=clean_key)
        return True


class _GCPPrivateBackend:
    """Google Cloud Storage private object backend (separate from GCSPdfStore)."""

    provider_name = "gcp"

    def __init__(self) -> None:
        self._client = None
        self._lock = Lock()

    @property
    def bucket_name(self) -> str:
        return (
            os.getenv("GCS_PRIVATE_BUCKET")
            or os.getenv("GCS_MEDIA_BUCKET")
            or os.getenv("GCS_BUCKET_NAME")
            or ""
        ).strip()

    @staticmethod
    def _resolve_credentials_path() -> Optional[Path]:
        for env_key in ("GCS_CREDENTIALS_PATH", "GOOGLE_APPLICATION_CREDENTIALS"):
            raw = (os.getenv(env_key) or "").strip()
            if raw:
                p = Path(raw)
                if p.exists() and p.is_file():
                    return p
        for candidate in (_DEFAULT_GCS_SA_PATH, Path("/app/gcs-credentials.json")):
            if candidate.exists() and candidate.is_file():
                return candidate
        return None

    def is_configured(self) -> bool:
        if not self.bucket_name:
            return False
        return bool(self._resolve_credentials_path() or (os.getenv("GOOGLE_CLOUD_PROJECT") or "").strip())

    def _get_client(self):
        if self._client is not None:
            return self._client
        if not self.bucket_name:
            return None
        with self._lock:
            if self._client is not None:
                return self._client
            from google.cloud import storage

            creds_path = self._resolve_credentials_path()
            if creds_path is not None:
                self._client = storage.Client.from_service_account_json(str(creds_path))
            else:
                self._client = storage.Client(project=(os.getenv("GOOGLE_CLOUD_PROJECT") or None))
            return self._client

    def put_bytes(
        self,
        object_key: str,
        data: bytes,
        content_type: str,
        metadata: Optional[Dict[str, str]] = None,
        bucket: Optional[str] = None,
    ) -> Dict[str, Any]:
        client = self._get_client()
        if client is None:
            raise RuntimeError("GCP Private Storage is not configured.")
        clean_key = _validate_object_key(object_key)
        target_bucket = (bucket or self.bucket_name).strip()
        blob = client.bucket(target_bucket).blob(clean_key)
        blob.cache_control = "private, no-store, max-age=0"
        if metadata:
            blob.metadata = {str(k): str(v)[:200] for k, v in metadata.items()}
        blob.upload_from_string(data, content_type=content_type)
        return {
            "provider": self.provider_name,
            "bucket": target_bucket,
            "object_key": clean_key,
            "size_bytes": len(data),
        }

    def get_bytes(self, object_key: str, bucket: Optional[str] = None) -> Optional[Tuple[bytes, str]]:
        client = self._get_client()
        if client is None:
            return None
        clean_key = _validate_object_key(object_key)
        target_bucket = (bucket or self.bucket_name).strip()
        blob = client.bucket(target_bucket).blob(clean_key)
        if not blob.exists():
            return None
        return blob.download_as_bytes(), str(blob.content_type or "application/octet-stream")

    def delete(self, object_key: str, bucket: Optional[str] = None) -> bool:
        client = self._get_client()
        if client is None:
            return False
        clean_key = _validate_object_key(object_key)
        target_bucket = (bucket or self.bucket_name).strip()
        blob = client.bucket(target_bucket).blob(clean_key)
        if not blob.exists():
            return False
        blob.delete()
        return True


class _LocalPrivateBackend:
    """Sandboxed local filesystem fallback when cloud credentials are absent in dev."""

    provider_name = "local"
    bucket_name = "local-private-cache"

    def __init__(self, root_dir: Optional[Path] = None) -> None:
        env_dir = (os.getenv("LOCAL_PRIVATE_MEDIA_DIR") or "").strip()
        self._root = Path(root_dir or env_dir or _DEFAULT_LOCAL_CACHE).resolve()

    def is_configured(self) -> bool:
        return True

    def _safe_path(self, object_key: str) -> Path:
        clean_key = _validate_object_key(object_key)
        candidate = (self._root / clean_key).resolve()
        if candidate != self._root and self._root not in candidate.parents:
            raise ValueError("Object path escapes private local sandbox.")
        return candidate

    def put_bytes(
        self,
        object_key: str,
        data: bytes,
        content_type: str,
        metadata: Optional[Dict[str, str]] = None,
        bucket: Optional[str] = None,
    ) -> Dict[str, Any]:
        target = self._safe_path(object_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return {
            "provider": self.provider_name,
            "bucket": self.bucket_name,
            "object_key": _validate_object_key(object_key),
            "size_bytes": len(data),
        }

    def get_bytes(self, object_key: str, bucket: Optional[str] = None) -> Optional[Tuple[bytes, str]]:
        target = self._safe_path(object_key)
        if not target.exists() or not target.is_file():
            return None
        ctype = "image/webp" if target.suffix.lower() == ".webp" else "application/octet-stream"
        return target.read_bytes(), ctype

    def delete(self, object_key: str, bucket: Optional[str] = None) -> bool:
        target = self._safe_path(object_key)
        if target.exists() and target.is_file():
            target.unlink()
            return True
        return False


class PrivateObjectStore:
    """
    Centralized environment-switchable cloud object storage facade.
    Controlled by `OBJECT_STORAGE_PROVIDER` (`oracle` | `gcp` | `local` | `auto`).
    """

    def __init__(self, local_root: Optional[Path] = None) -> None:
        self._backends: Dict[str, Any] = {
            "oracle": _OracleS3Backend(),
            "gcp": _GCPPrivateBackend(),
            "local": _LocalPrivateBackend(root_dir=local_root),
        }

    def resolve_provider(self, explicit_provider: Optional[str] = None) -> str:
        raw = (explicit_provider or os.getenv("OBJECT_STORAGE_PROVIDER") or "auto").strip().lower()
        if raw in ("oci", "oracle"):
            return "oracle"
        if raw in ("gcs", "gcp"):
            return "gcp"
        if raw == "local":
            return "local"

        if self._backends["oracle"].is_configured():
            return "oracle"
        if (os.getenv("GCS_PRIVATE_BUCKET") or "").strip() and self._backends["gcp"].is_configured():
            return "gcp"
        return "local"

    def get_backend(self, provider: Optional[str] = None):
        key = self.resolve_provider(provider)
        return self._backends[key]

    def put_private_bytes(
        self,
        object_key: str,
        data: bytes,
        content_type: str = "application/octet-stream",
        metadata: Optional[Dict[str, str]] = None,
        provider: Optional[str] = None,
        bucket: Optional[str] = None,
    ) -> Dict[str, Any]:
        selected = self.resolve_provider(provider)
        backend = self._backends[selected]
        if not backend.is_configured():
            raise RuntimeError(f"Configured storage provider '{selected}' is missing required credentials or bucket env vars.")
        return backend.put_bytes(
            object_key=object_key,
            data=data,
            content_type=content_type,
            metadata=metadata,
            bucket=bucket,
        )

    def get_private_bytes(
        self,
        object_key: str,
        provider: Optional[str] = None,
        bucket: Optional[str] = None,
    ) -> Optional[Tuple[bytes, str]]:
        selected = self.resolve_provider(provider)
        backend = self._backends[selected]
        if not backend.is_configured():
            return None
        return backend.get_bytes(object_key=object_key, bucket=bucket)

    def delete_private_bytes(
        self,
        object_key: str,
        provider: Optional[str] = None,
        bucket: Optional[str] = None,
    ) -> bool:
        selected = self.resolve_provider(provider)
        backend = self._backends[selected]
        if not backend.is_configured():
            return False
        return backend.delete(object_key=object_key, bucket=bucket)

    def save_compressed_chat_image(
        self,
        raw_input: Any,
        *,
        owner_id: str,
        session_id: str,
        image_id: str,
        filename: Optional[str] = None,
        provider: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Compresses a user chat image to WebP and saves it to the private provider bucket."""
        compressed = compress_image_to_webp(raw_input)
        object_key = build_chat_image_key(owner_id, session_id, image_id, ext="webp")
        stored = self.put_private_bytes(
            object_key=object_key,
            data=compressed["bytes"],
            content_type=compressed["mime_type"],
            metadata={
                "session_id": session_id,
                "image_id": image_id,
            },
            provider=provider,
        )
        safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", str(filename or f"{image_id}.webp").strip())[:80] or f"{image_id}.webp"
        return {
            "image_id": image_id,
            "filename": safe_name,
            "mime_type": compressed["mime_type"],
            "width": compressed["width"],
            "height": compressed["height"],
            "size_bytes": compressed["size_bytes"],
            "provider": stored["provider"],
            "bucket": stored["bucket"],
            "object_key": stored["object_key"],
            "url": f"/runs/history/sessions/{session_id}/images/{image_id}",
        }

    def fetch_chat_image_bytes(
        self,
        *,
        owner_id: str,
        session_id: str,
        image_id: str,
        object_key: Optional[str] = None,
        provider: Optional[str] = None,
        bucket: Optional[str] = None,
    ) -> Optional[Tuple[bytes, str]]:
        """Fetches stored bytes strictly scoped to `(owner_id, session_id, image_id)`."""
        expected_key = build_chat_image_key(owner_id, session_id, image_id, ext="webp")
        target_key = object_key or expected_key
        if target_key != expected_key:
            # Never permit serving an object outside this owner + session namespace
            raise PermissionError("Image key does not match authenticated user and chat session.")
        return self.get_private_bytes(target_key, provider=provider, bucket=bucket)


private_object_store = PrivateObjectStore()
