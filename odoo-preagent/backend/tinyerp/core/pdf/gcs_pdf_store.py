"""
Secure Per-User Google Cloud Storage PDF Store for tinyerp.

Uploads generated PDFs as AEAD-encrypted blobs (AES-256-GCM) keyed per authenticated
owner_id + run_id so even if the backing bucket serves public media, direct GCS URLs
reveal only opaque ciphertext and only the verified JWT owner can decrypt via /runs/{id}/pdf.
"""

import hashlib
import hmac
import json
import logging
import os
import re
from pathlib import Path
from threading import Lock
from typing import Any, Dict, Optional

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

logger = logging.getLogger(__name__)

_SAFE_RUN_ID_RE = re.compile(r"^[A-Za-z0-9_-]{4,64}$")
_MAGIC_HEADER = b"ERPPDF1\x00"
_NONCE_LEN = 12
_REPO_ROOT = Path(__file__).resolve().parents[4]
_DEFAULT_SA_PATH = _REPO_ROOT / "config" / "gcs-credentials.json"


class GCSPdfStore:
    """Encrypts, uploads, downloads, and decrypts run PDFs in GCP Cloud Storage."""

    def __init__(
        self,
        bucket_name: Optional[str] = None,
        credentials_path: Optional[Path] = None,
        prefix: Optional[str] = None,
    ):
        self._explicit_bucket = bucket_name
        self._explicit_creds_path = credentials_path
        self._prefix = (prefix or os.getenv("GCS_PDF_PREFIX", "private_pdfs")).strip("/") or "private_pdfs"
        self._client = None
        self._sa_info: Optional[Dict[str, Any]] = None
        self._init_lock = Lock()

    @property
    def bucket_name(self) -> str:
        if self._explicit_bucket:
            return self._explicit_bucket
        return (
            os.getenv("GCS_PDF_BUCKET")
            or os.getenv("GCS_BUCKET_NAME")
            or "media.tinyerp.local"
        ).strip()

    def _resolve_credentials_path(self) -> Optional[Path]:
        if self._explicit_creds_path:
            p = Path(self._explicit_creds_path)
            return p if p.exists() and p.is_file() else None

        for env_key in ("GCS_CREDENTIALS_PATH", "GOOGLE_APPLICATION_CREDENTIALS"):
            raw = (os.getenv(env_key) or "").strip()
            if raw:
                p = Path(raw)
                if p.exists() and p.is_file():
                    return p

        for candidate in (_DEFAULT_SA_PATH, Path("/app/gcs-credentials.json")):
            if candidate.exists() and candidate.is_file():
                return candidate
        return None

    def _load_service_account_info(self) -> Optional[Dict[str, Any]]:
        if self._sa_info is not None:
            return self._sa_info
        creds_path = self._resolve_credentials_path()
        if not creds_path:
            return None
        try:
            self._sa_info = json.loads(creds_path.read_text(encoding="utf-8"))
        except Exception as exc:
            logger.warning("[GCSPdfStore] Failed reading service account metadata: %s", exc)
            self._sa_info = None
        return self._sa_info

    def _get_client(self):
        if os.getenv("GCS_PDF_ENABLED", "true").strip().lower() in ("0", "false", "no", "off"):
            return None
        if self._client is not None:
            return self._client

        with self._init_lock:
            if self._client is not None:
                return self._client
            try:
                from google.cloud import storage  # lazy import so offline envs don't fail
            except ImportError:
                logger.warning("[GCSPdfStore] google-cloud-storage is not installed; GCS PDF backup disabled.")
                return None

            creds_path = self._resolve_credentials_path()
            try:
                if creds_path is not None:
                    self._client = storage.Client.from_service_account_json(str(creds_path))
                else:
                    project = os.getenv("GOOGLE_CLOUD_PROJECT") or None
                    self._client = storage.Client(project=project)
            except Exception as exc:
                logger.warning("[GCSPdfStore] Could not initialize GCS client: %s", exc)
                self._client = None
            return self._client

    def _resolve_master_secret(self) -> bytes:
        for env_key in ("GCS_PDF_ENCRYPTION_KEY", "PDF_ENCRYPTION_SECRET", "LITELLM_MASTER_KEY"):
            val = (os.getenv(env_key) or "").strip()
            if val:
                return hashlib.sha256(val.encode("utf-8")).digest()

        sa_info = self._load_service_account_info() or {}
        sa_material = (sa_info.get("private_key") or sa_info.get("private_key_id") or "").strip()
        if sa_material:
            return hashlib.sha256(f"tinyerp-sa-pdf-master:{sa_material}".encode("utf-8")).digest()

        raise RuntimeError(
            "No stable encryption secret available for GCS PDF storage. "
            "Set GCS_PDF_ENCRYPTION_KEY in the environment."
        )

    def _derive_user_key(self, owner_id: str) -> bytes:
        clean_owner = (owner_id or "").strip()
        if not clean_owner:
            raise ValueError("owner_id is required for per-user PDF encryption.")
        master = self._resolve_master_secret()
        return hmac.new(
            master,
            f"tinyerp-pdf-v1:{clean_owner}".encode("utf-8"),
            hashlib.sha256,
        ).digest()

    @staticmethod
    def _validate_run_id(run_id: str) -> str:
        clean = (run_id or "").strip()
        if not _SAFE_RUN_ID_RE.match(clean):
            raise ValueError(f"Invalid run_id for GCS object key: '{run_id}'")
        return clean

    def build_object_name(self, owner_id: str, run_id: str) -> str:
        safe_run_id = self._validate_run_id(run_id)
        clean_owner = (owner_id or "").strip()
        if not clean_owner:
            raise ValueError("owner_id is required to construct GCS object key.")
        owner_hash = hashlib.sha256(clean_owner.encode("utf-8")).hexdigest()[:24]
        return f"{self._prefix}/{owner_hash}/{safe_run_id}.enc"

    def encrypt_pdf_bytes(self, pdf_bytes: bytes, owner_id: str, run_id: str) -> bytes:
        if not pdf_bytes:
            raise ValueError("Cannot encrypt empty PDF bytes.")
        safe_run_id = self._validate_run_id(run_id)
        key = self._derive_user_key(owner_id)
        nonce = os.urandom(_NONCE_LEN)
        aad = f"{owner_id.strip()}:{safe_run_id}".encode("utf-8")
        ciphertext = AESGCM(key).encrypt(nonce, pdf_bytes, aad)
        return _MAGIC_HEADER + nonce + ciphertext

    def decrypt_pdf_bytes(self, encrypted_blob: bytes, owner_id: str, run_id: str) -> bytes:
        if not encrypted_blob or len(encrypted_blob) <= len(_MAGIC_HEADER) + _NONCE_LEN:
            raise ValueError("Encrypted PDF payload is malformed or truncated.")
        if not encrypted_blob.startswith(_MAGIC_HEADER):
            raise ValueError("Unsupported encrypted PDF header.")
        safe_run_id = self._validate_run_id(run_id)
        nonce_start = len(_MAGIC_HEADER)
        nonce = encrypted_blob[nonce_start:nonce_start + _NONCE_LEN]
        ciphertext = encrypted_blob[nonce_start + _NONCE_LEN:]
        key = self._derive_user_key(owner_id)
        aad = f"{owner_id.strip()}:{safe_run_id}".encode("utf-8")
        try:
            return AESGCM(key).decrypt(nonce, ciphertext, aad)
        except InvalidTag as exc:
            raise PermissionError("Unauthorized: owner key failed PDF AEAD verification.") from exc

    def upload_encrypted_pdf(
        self,
        pdf_bytes: bytes,
        owner_id: str,
        run_id: str,
        filename: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        """Encrypts PDF bytes per-user and uploads them to the private GCS prefix."""
        client = self._get_client()
        if client is None:
            return None

        encrypted_payload = self.encrypt_pdf_bytes(pdf_bytes, owner_id=owner_id, run_id=run_id)
        object_name = self.build_object_name(owner_id=owner_id, run_id=run_id)
        target_bucket = self.bucket_name

        blob = client.bucket(target_bucket).blob(object_name)
        blob.cache_control = "private, no-store, max-age=0"
        blob.metadata = {
            "owner_sha256": hashlib.sha256(owner_id.strip().encode("utf-8")).hexdigest(),
            "run_id": run_id.strip(),
            "enc": "aes-256-gcm-v1",
            **({"original_filename": filename[:120]} if filename else {}),
        }
        blob.upload_from_string(encrypted_payload, content_type="application/octet-stream")

        logger.info(
            "[GCSPdfStore] Uploaded encrypted PDF run=%s bucket=%s object=%s (%d enc bytes)",
            run_id,
            target_bucket,
            object_name,
            len(encrypted_payload),
        )
        return {
            "bucket": target_bucket,
            "object_name": object_name,
            "encrypted": True,
            "size_bytes": len(pdf_bytes),
        }

    def download_decrypted_pdf(
        self,
        owner_id: str,
        run_id: str,
        bucket_name: Optional[str] = None,
        object_name: Optional[str] = None,
    ) -> Optional[bytes]:
        """Fetches an encrypted PDF from GCS and decrypts it exclusively for its owner."""
        client = self._get_client()
        if client is None:
            return None

        target_bucket = (bucket_name or self.bucket_name).strip()
        target_object = (object_name or self.build_object_name(owner_id=owner_id, run_id=run_id)).strip()
        blob = client.bucket(target_bucket).blob(target_object)
        if not blob.exists():
            return None

        encrypted_payload = blob.download_as_bytes()
        return self.decrypt_pdf_bytes(encrypted_payload, owner_id=owner_id, run_id=run_id)


gcs_pdf_store = GCSPdfStore()
