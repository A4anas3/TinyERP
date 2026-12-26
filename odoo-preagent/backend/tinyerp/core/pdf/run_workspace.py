"""
Sandboxed Per-Run Workspace & Single Atomic PDF Tool for tinyerp.

Hermes-inspired workflow locked down for multi-tenant SaaS security:
- `write_workspace_file`: write or append `.md` files inside `drafts/<run_id>/`
  (strict filename allowlist, symlink rejection, size quotas, secret scrubbing).
- `create_pdf`: build ONE complete downloadable PDF from either `markdown_content`
  or a saved `source_file` in the run workspace, upload encrypted bytes to GCS,
  emit `render_pdf_download`, and return exact verified `page_count` and path.
"""

import asyncio
import json
import logging
import re
import shutil
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, List, Optional

logger = logging.getLogger(__name__)

_SAFE_WORKSPACE_FILE_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}\.md$")


def sanitize_workspace_filename(filename: str) -> str:
    """Return a safe ``.md`` workspace filename for any model-supplied name.

    Models routinely pass paths ("drafts/section 1.md"), spaces, colons, or a
    wrong/missing extension, which used to fail the strict allowlist in ~1ms
    and abort PDF drafting. Normalise instead of rejecting: keep only the
    final path component (so traversal can never escape the sandbox), drop
    any extension, replace unsafe characters with "-", and force ".md".
    Already-valid names are returned unchanged.
    """
    clean = str(filename or "").strip()
    if _SAFE_WORKSPACE_FILE_RE.match(clean):
        return clean
    # Final component only, for both POSIX and Windows separators.
    base = re.split(r"[/\\]", clean)[-1].strip()
    # Drop extension(s): "section 1.md", "notes.txt", "a.b.md" -> stem only.
    stem = base.rsplit(".", 1)[0] if "." in base else base
    stem = re.sub(r"[^A-Za-z0-9_-]+", "-", stem)
    stem = re.sub(r"-{2,}", "-", stem).strip("-_")
    if not stem:
        stem = "draft"
    return f"{stem[:64].rstrip('-_') or 'draft'}.md"


_MAX_FILES_PER_RUN = 20
_MAX_FILE_BYTES = 512 * 1024
_MAX_WORKSPACE_BYTES = 2 * 1024 * 1024

WORKSPACE_PDF_TOOL_NAMES = frozenset({
    "write_workspace_file",
    "create_pdf",
})

WORKSPACE_PDF_TOOLS: List[Dict[str, Any]] = []


class RunWorkspace:
    """Isolated per-run workspace directory with strict path, symlink, and quota guards."""

    def __init__(
        self,
        *,
        run_id: str,
        user_id: str,
        reportlab_builder: Any,
        weasyprint_builder: Any,
        gcs_store: Any,
        default_title: str = "TinyERP Report",
        default_domain: str = "General",
        default_mode: str = "standard",
        scrub_fn: Optional[Callable[[str], str]] = None,
        progress_callback: Optional[Callable[[str, str, str, int], Awaitable[None]]] = None,
    ) -> None:
        self.run_id = run_id
        self.user_id = user_id
        self.reportlab_builder = reportlab_builder
        self.weasyprint_builder = weasyprint_builder
        self.gcs_store = gcs_store
        self.default_title = default_title or "TinyERP Report"
        self.default_domain = default_domain or "General"
        self.default_mode = "packed" if str(default_mode).lower() == "packed" else "standard"
        self.scrub_fn = scrub_fn or (lambda text: text)
        self.progress_callback = progress_callback

        safe_id = self.reportlab_builder._validate_run_id(run_id)
        self.base_drafts_dir: Path = (self.reportlab_builder.output_dir / "drafts").resolve()
        self.draft_dir: Path = (self.base_drafts_dir / safe_id).resolve()
        if self.draft_dir.parent != self.base_drafts_dir:
            raise ValueError("Resolved workspace path escapes drafts directory.")

        self.pdf_ready: bool = False
        self.pdf_meta: Optional[Dict[str, Any]] = None
        self.pdf_args: Optional[Dict[str, Any]] = None
        self.effective_builder: str = "reportlab"
        self.effective_mode: str = "standard"
        self.final_markdown: str = ""

    def _resolve_safe_file(self, filename: str) -> Path:
        clean = sanitize_workspace_filename(filename)
        if self.draft_dir.exists() and self.draft_dir.is_symlink():
            raise ValueError("Workspace directory cannot be a symlink.")
        target = self.draft_dir / clean
        if target.exists() and target.is_symlink():
            raise ValueError("Workspace file cannot be a symlink.")
        resolved = target.resolve()
        if resolved.parent != self.draft_dir:
            raise ValueError("Resolved workspace file escapes per-run sandbox.")
        return resolved

    def _workspace_usage(self) -> tuple[int, int]:
        if not self.draft_dir.exists():
            return 0, 0
        count = 0
        total_bytes = 0
        for p in self.draft_dir.iterdir():
            if p.is_file() and not p.is_symlink():
                count += 1
                total_bytes += p.stat().st_size
        return count, total_bytes

    def _write_file_sync(self, filename: str, content: str, append: bool) -> Dict[str, Any]:
        clean_content = self.scrub_fn(str(content or "")).strip()
        if not clean_content:
            return {"status": "error", "error": "Cannot write empty content."}

        self.draft_dir.mkdir(parents=True, exist_ok=True)
        target = self._resolve_safe_file(filename)
        existing_count, existing_total = self._workspace_usage()

        if target.exists():
            prior_bytes = target.stat().st_size
            prior_text = target.read_text(encoding="utf-8") if append else ""
        else:
            if existing_count >= _MAX_FILES_PER_RUN:
                return {"status": "error", "error": f"Workspace file limit ({_MAX_FILES_PER_RUN}) reached."}
            prior_bytes = 0
            prior_text = ""

        next_text = f"{prior_text}\n\n{clean_content}".strip() if (append and prior_text) else clean_content
        encoded = next_text.encode("utf-8")
        if len(encoded) > _MAX_FILE_BYTES:
            return {"status": "error", "error": f"File exceeds max {_MAX_FILE_BYTES // 1024} KB limit."}
        projected_total = existing_total - prior_bytes + len(encoded)
        if projected_total > _MAX_WORKSPACE_BYTES:
            return {"status": "error", "error": f"Workspace exceeds max {_MAX_WORKSPACE_BYTES // 1024} KB limit."}

        target.write_bytes(encoded)
        return {
            "status": "written",
            "filename": target.name,
            "bytes": len(encoded),
            "word_count": len(next_text.split()),
        }

    def _read_file_sync(self, filename: str) -> str:
        target = self._resolve_safe_file(filename)
        if not target.exists():
            raise FileNotFoundError(f"Workspace file '{target.name}' does not exist.")
        return target.read_text(encoding="utf-8")

    async def write_file(self, filename: str, content: str, append: bool = False) -> Dict[str, Any]:
        """Writes or appends a validated `.md` file inside this run's sandboxed workspace."""
        try:
            return await asyncio.to_thread(self._write_file_sync, filename, content, bool(append))
        except Exception as exc:
            return {"status": "error", "error": str(exc)}

    async def _emit_progress(self, title: str, status: str, stage: str, progress: int) -> None:
        if self.progress_callback is not None:
            try:
                await self.progress_callback(title, status, stage, progress)
            except Exception as exc:
                logger.debug("[RunWorkspace] Progress emit skipped: %s", exc)

    def _build_pdf_sync(
        self,
        title: str,
        domain: str,
        mode: str,
        markdown_content: str,
        theme: Optional[str] = None,
        primary_color: Optional[str] = None,
        accent_color: Optional[str] = None,
    ) -> Dict[str, Any]:
        requested_mode = "packed" if str(mode).lower() == "packed" else "standard"
        wants_weasyprint = requested_mode == "packed"
        wp_available = bool(self.weasyprint_builder and self.weasyprint_builder.is_available())
        use_weasyprint = wants_weasyprint and wp_available

        effective_builder = "weasyprint" if use_weasyprint else "reportlab"
        effective_mode = "packed" if use_weasyprint else "standard"
        active_builder = self.weasyprint_builder if use_weasyprint else self.reportlab_builder

        build_kwargs: Dict[str, Any] = {
            "run_id": self.run_id,
            "title": title,
            "markdown_content": markdown_content,
            "domain": domain,
        }
        if use_weasyprint:
            build_kwargs["mode"] = effective_mode
        if theme:
            build_kwargs["theme"] = theme
        if primary_color:
            build_kwargs["primary_color"] = primary_color
        if accent_color:
            build_kwargs["accent_color"] = accent_color

        try:
            pdf_meta = active_builder.build_run_pdf(**build_kwargs)
        except (ImportError, OSError, RuntimeError) as wp_err:
            if not use_weasyprint:
                raise
            logger.warning(
                "[RunWorkspace] WeasyPrint failed for run %s (%s); falling back to ReportLab.",
                self.run_id,
                wp_err,
            )
            effective_builder = "reportlab"
            effective_mode = "standard"
            active_builder = self.reportlab_builder
            rl_kwargs: Dict[str, Any] = {
                "run_id": self.run_id,
                "title": title,
                "markdown_content": markdown_content,
                "domain": domain,
            }
            if theme:
                rl_kwargs["theme"] = theme
            if primary_color:
                rl_kwargs["primary_color"] = primary_color
            if accent_color:
                rl_kwargs["accent_color"] = accent_color
            pdf_meta = self.reportlab_builder.build_run_pdf(**rl_kwargs)

        gcs_meta: Optional[Dict[str, Any]] = None
        oracle_meta: Optional[Dict[str, Any]] = None
        try:
            pdf_bytes = active_builder.get_run_pdf_path(self.run_id).read_bytes()
            gcs_meta = self.gcs_store.upload_encrypted_pdf(
                pdf_bytes=pdf_bytes,
                owner_id=self.user_id,
                run_id=self.run_id,
                filename=pdf_meta["filename"],
            )
        except Exception as gcs_err:
            logger.warning("[RunWorkspace] Encrypted GCS upload skipped for %s: %s", self.run_id, gcs_err)

        try:
            from tinyerp.core.storage import private_object_store
            if private_object_store.resolve_provider() == "oracle":
                import hashlib as _hashlib
                pdf_bytes = active_builder.get_run_pdf_path(self.run_id).read_bytes()
                owner_hash = _hashlib.sha256(str(self.user_id or "default").encode("utf-8")).hexdigest()[:24]
                oracle_meta = private_object_store.put_private_bytes(
                    object_key=f"private-pdfs/{owner_hash}/{self.run_id}.pdf",
                    data=pdf_bytes,
                    content_type="application/pdf",
                    metadata={"run_id": self.run_id, "filename": str(pdf_meta.get("filename") or "")[:120]},
                    provider="oracle",
                )
        except Exception as oci_err:
            logger.warning("[RunWorkspace] Oracle PDF backup skipped for %s: %s", self.run_id, oci_err)

        # Remove the local PDF copy once it is durably uploaded to Oracle Object Storage.
        if oracle_meta:
            try:
                active_builder.get_run_pdf_path(self.run_id).unlink(missing_ok=True)
            except OSError as rm_err:
                logger.debug("[RunWorkspace] Local PDF cleanup skipped for %s: %s", self.run_id, rm_err)

        return {
            "pdf_meta": pdf_meta,
            "gcs_meta": gcs_meta,
            "oracle_meta": oracle_meta,
            "effective_builder": effective_builder,
            "effective_mode": effective_mode,
        }

    async def create_pdf(
        self,
        *,
        title: Optional[str] = None,
        domain: Optional[str] = None,
        mode: Optional[str] = None,
        source_file: Optional[str] = None,
        markdown_content: Optional[str] = None,
        theme: Optional[str] = None,
        primary_color: Optional[str] = None,
        accent_color: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Builds one verified downloadable PDF from Markdown or a saved workspace file."""
        clean_title = str(title or self.default_title).strip()[:120] or self.default_title
        clean_domain = str(domain or self.default_domain).strip()[:60] or self.default_domain
        clean_mode = str(mode or self.default_mode).strip().lower()

        raw_md = ""
        if source_file and str(source_file).strip():
            try:
                raw_md = await asyncio.to_thread(self._read_file_sync, str(source_file))
            except Exception as exc:
                return {"status": "error", "error": str(exc)}
        elif markdown_content and str(markdown_content).strip():
            raw_md = str(markdown_content)

        clean_md = self.scrub_fn(raw_md).strip()
        if not clean_md:
            return {
                "status": "error",
                "error": (
                    "No Markdown content provided. Pass full `markdown_content` or a saved workspace "
                    "`source_file` (written via `write_workspace_file`)."
                ),
            }

        await self._emit_progress(clean_title, "compiling", "Building PDF pages...", 75)

        build_result = await asyncio.to_thread(
            self._build_pdf_sync,
            clean_title,
            clean_domain,
            clean_mode,
            clean_md,
            theme,
            primary_color,
            accent_color,
        )
        pdf_meta = build_result["pdf_meta"]
        gcs_meta = build_result["gcs_meta"]
        oracle_meta = build_result.get("oracle_meta")
        self.effective_builder = build_result["effective_builder"]
        self.effective_mode = build_result["effective_mode"]
        self.pdf_meta = pdf_meta
        self.final_markdown = clean_md

        pdf_args: Dict[str, Any] = {
            "runId": self.run_id,
            "title": pdf_meta["title"],
            "filename": pdf_meta["filename"],
            "pages": pdf_meta["page_count"],
            "sizeKb": pdf_meta["size_kb"],
            "wordCount": pdf_meta["word_count"],
            "downloadPath": f"/runs/{self.run_id}/pdf",
            "builder": self.effective_builder,
            "status": "ready",
            "stage": "PDF ready",
            "progress": 100,
        }
        if gcs_meta:
            pdf_args["gcsBucket"] = gcs_meta["bucket"]
            pdf_args["gcsObject"] = gcs_meta["object_name"]
            pdf_args["encrypted"] = True
        if oracle_meta:
            pdf_args["storageProvider"] = oracle_meta["provider"]
            pdf_args["storageBucket"] = oracle_meta["bucket"]
            pdf_args["storageObject"] = oracle_meta["object_key"]
        self.pdf_args = pdf_args
        self.pdf_ready = True

        await self._emit_progress(clean_title, "ready", "PDF ready", 100)

        return {
            "status": "ready",
            "title": pdf_meta["title"],
            "filename": pdf_meta["filename"],
            "page_count": pdf_meta["page_count"],
            "size_kb": pdf_meta["size_kb"],
            "word_count": pdf_meta["word_count"],
            "builder": self.effective_builder,
            "mode": self.effective_mode,
            "download_path": pdf_args["downloadPath"],
        }
   
    async def execute_tool_call(self, tool_name: str, raw_arguments: Any) -> Dict[str, Any]:
        """Parses tool arguments safely and dispatches workspace / PDF actions."""
        args: Dict[str, Any] = {}
        if isinstance(raw_arguments, dict):
            args = raw_arguments
        elif isinstance(raw_arguments, str) and raw_arguments.strip():
            try:
                parsed = json.loads(raw_arguments)
                if isinstance(parsed, dict):
                    args = parsed
            except Exception as exc:
                return {"status": "error", "error": f"Invalid JSON arguments for {tool_name}: {exc}"}

        if tool_name == "write_workspace_file":
            return await self.write_file(
                filename=str(args.get("filename") or ""),
                content=str(args.get("content") or ""),
                append=bool(args.get("append", False)),
            )
        if tool_name == "create_pdf":
            return await self.create_pdf(
                title=args.get("title"),
                domain=args.get("domain"),
                mode=args.get("mode"),
                source_file=args.get("source_file"),
                markdown_content=args.get("markdown_content"),
                theme=args.get("theme"),
                primary_color=args.get("primary_color"),
                accent_color=args.get("accent_color"),
            )
        return {"status": "error", "error": f"Unknown workspace/PDF tool: {tool_name}"}

    def to_render_tool_call(self) -> Optional[Dict[str, Any]]:
        """Returns frontend `render_pdf_download` payload when `create_pdf` succeeded."""
        if not self.pdf_ready or not self.pdf_args:
            return None
        return {
            "id": f"pdf_{self.run_id}",
            "type": "function",
            "function": {
                "name": "render_pdf_download",
                "arguments": json.dumps(self.pdf_args),
            },
        }

    def cleanup(self) -> None:
        """Removes temporary per-run workspace files safely."""
        if self.draft_dir.exists() and not self.draft_dir.is_symlink():
            shutil.rmtree(self.draft_dir, ignore_errors=True)

