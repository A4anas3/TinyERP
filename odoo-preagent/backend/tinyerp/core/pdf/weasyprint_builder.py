"""
WeasyPrint + python-markdown PDF Builder for tinyerp.

Produces colourful, tightly-packed A4 revision sheets and clean documents
with full UTF-8 / DejaVu Serif+Sans glyph support (including ₹), coloured
callout boxes ([!TIP|NOTE|IMPORTANT|WARNING|CAUTION|ANSWER]), 2-column
key-facts & glossary tables, numbered process steps, and the tinyerp.in
branding header and footer on every generated page.
"""

from __future__ import annotations

import base64
import html
import io
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import markdown
from pypdf import PdfReader, PdfWriter

from .pdf_branding import (
    BRAND_CREDIT,
    BRAND_DOMAIN,
    BRAND_LOGO_PATH,
    HEADER_LOGO_PATH,
    HEADER_TITLE,
)
from .pdf_builder import resolve_pdf_palette

try:
    import weasyprint  # type: ignore
    _WEASYPRINT_IMPORT_ERROR: Optional[Exception] = None
except Exception as exc:  # ImportError when not installed, OSError when GTK/Pango libs missing
    weasyprint = None  # type: ignore
    _WEASYPRINT_IMPORT_ERROR = exc

_SAFE_RUN_ID_RE = re.compile(r"^[A-Za-z0-9_-]{4,64}$")
_AI_ANALYSIS_ROOT = Path(__file__).resolve().parents[3]
_DEFAULT_PDF_DIR = Path(
    os.getenv("ERP_PDF_OUTPUT_DIR", str(_AI_ANALYSIS_ROOT / "generated_pdfs"))
).resolve()

_VALID_CALLOUTS = ("TIP", "NOTE", "IMPORTANT", "WARNING", "CAUTION", "ANSWER")
_CALLOUT_MARKER_RE = re.compile(
    r"^\s*\[!(TIP|NOTE|IMPORTANT|WARNING|CAUTION|ANSWER)\](?:\s*:\s*|\s*<br\s*/?>\s*|\s+)?(.*)$",
    re.IGNORECASE | re.DOTALL,
)
_INLINE_CALLOUT_SPLIT_RE = re.compile(
    r"(?:<br\s*/?>|\r?\n)+(?=\s*\[!(?:TIP|NOTE|IMPORTANT|WARNING|CAUTION|ANSWER)\])",
    re.IGNORECASE,
)

_PACKED_CSS = """
@page {
  size: A4;
  margin: 43mm 10mm 12mm 10mm;
  @bottom-left {
    content: url("__BRAND_LOGO__") "  __BRAND_DOMAIN__";
    width: 50%;
    font-family: "DejaVu Sans", sans-serif;
    font-size: 9px;
    font-weight: 700;
    color: #14532d;
    vertical-align: middle;
    border-top: 0.65pt solid __FOOTER_ACCENT__;
    padding-top: 2px;
    margin-bottom: 3mm;
  }
  @bottom-right {
    content: "__BRAND_CREDIT__   |   Page " counter(page) " of " counter(pages);
    width: 50%;
    font-family: "DejaVu Sans", sans-serif;
    font-size: 8px;
    color: #475569;
    vertical-align: middle;
    border-top: 0.65pt solid __FOOTER_ACCENT__;
    padding-top: 2px;
    margin-bottom: 3mm;
  }
}

* {
  box-sizing: border-box;
}

.pdf-header {
  position: fixed;
  top: -43mm;
  left: -10mm;
  width: 210mm;
  padding: 7mm 15mm 6mm;
  display: flex;
  align-items: center;
  background: #14532d;
  color: #fff;
  font: bold 21pt/1.15 "DejaVu Sans", sans-serif;
}
.pdf-header img {
  margin-right: 6mm;
  width: 24mm;
  height: 24mm;
  object-fit: contain;
  background: #fff;
  border-radius: 50%;
  padding: 1mm;
}

body {
  font-family: "DejaVu Serif", "DejaVu Sans", serif;
  font-size: 10px;
  line-height: 1.12;
  color: #0f172a;
  margin: 0;
  padding: 0;
}

h1 {
  font-family: "DejaVu Serif", "DejaVu Sans", serif;
  font-size: 20px;
  font-weight: 700;
  color: #14532d;
  text-align: center;
  line-height: 1.14;
  margin: 0 0 4px 0;
  padding-bottom: 2px;
  border-bottom: 1.5px solid #14532d;
}

h2 {
  font-family: "DejaVu Sans", sans-serif;
  font-size: 12px;
  font-weight: 700;
  color: #ffffff;
  background-color: #14532d;
  padding: 2.5px 7px;
  border-radius: 4px;
  margin: 5px 0 3px 0;
  line-height: 1.18;
  page-break-after: avoid;
  break-after: avoid;
}

h3 {
  font-family: "DejaVu Sans", sans-serif;
  font-size: 11px;
  font-weight: 700;
  color: #14532d;
  border-bottom: 1px solid #86efac;
  margin: 4.5px 0 2px 0;
  padding-bottom: 1px;
  page-break-after: avoid;
  break-after: avoid;
}

h4 {
  font-family: "DejaVu Sans", sans-serif;
  font-size: 9.8px;
  font-weight: 700;
  color: #0f766e;
  border-left: 2.5px solid #5eead4;
  padding-left: 4.5px;
  margin: 3.5px 0 1.5px 0;
  page-break-after: avoid;
  break-after: avoid;
}

p {
  margin: 1.5px 0 2.5px 0;
  max-width: 100%;
}

b, strong {
  color: #14532d;
  font-weight: 700;
}

code {
  font-family: "DejaVu Sans Mono", monospace;
  font-size: 8.8px;
  background: #f1f5f9;
  color: #0369a1;
  padding: 0 2px;
  border-radius: 2px;
}

pre {
  font-family: "DejaVu Sans Mono", monospace;
  font-size: 8.5px;
  background: #f8fafc;
  border: 0.6px solid #cbd5e1;
  border-radius: 3px;
  padding: 3px 5px;
  margin: 2px 0 3px 0;
  white-space: pre-wrap;
  max-width: 100%;
  overflow-wrap: anywhere;
}

ul, ol {
  margin: 1.5px 0 2.5px 0;
  padding-left: 15px;
}

li {
  margin: 0.8px 0;
}

li > ul,
li > ol {
  margin: 1px 0 1.5px 0;
  padding-left: 14px;
}

ul ul {
  list-style-type: circle;
}

ul ul ul {
  list-style-type: square;
}

ul li::marker {
  color: #14532d;
}

ol li::marker {
  color: #14532d;
  font-weight: 700;
}

hr {
  border: 0;
  border-top: 0.6px solid #cbd5e1;
  margin: 3px 0;
}

table {
  width: 100%;
  max-width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  margin: 3.5px 0 4.5px 0;
  font-size: 9.2px;
  line-height: 1.14;
}

thead {
  display: table-header-group;
  break-inside: avoid;
  page-break-inside: avoid;
  break-after: avoid;
  page-break-after: avoid;
}

tbody {
  display: table-row-group;
}

tr {
  page-break-inside: avoid;
  break-inside: avoid;
}

th {
  background-color: #e8f5e9;
  color: #14532d;
  font-family: "DejaVu Sans", sans-serif;
  font-weight: 700;
  text-align: left;
  border: 0.6px solid #bbf7d0;
  padding: 2px 4px;
  vertical-align: top;
  overflow-wrap: break-word;
  word-wrap: break-word;
}

td {
  border: 0.6px solid #cbd5e1;
  padding: 1.8px 4px;
  vertical-align: top;
  overflow-wrap: break-word;
  word-wrap: break-word;
}

tbody tr:nth-child(even) td {
  background-color: #f8fafc;
}

table.glossary td:first-child,
table.glossary th:first-child {
  width: 24%;
}

table.glossary td:first-child,
table.key-facts td:first-child,
table.comparison td:first-child,
table.data-table td:first-child {
  font-weight: 700;
  color: #14532d;
}

table.key-facts td:first-child,
table.key-facts th:first-child {
  width: 26%;
}

th.num-col,
td.num-col {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

table.wide-fit,
table.cols-4 {
  font-size: 8.2px;
  line-height: 1.12;
}

table.wide-fit th,
table.wide-fit td,
table.cols-4 th,
table.cols-4 td {
  padding: 1.5px 3px;
  overflow-wrap: anywhere;
}

table.cols-5 {
  font-size: 7.4px;
  line-height: 1.1;
}

table.cols-5 th,
table.cols-5 td {
  padding: 1.2px 2.5px;
  overflow-wrap: anywhere;
}

table.cols-7 {
  font-size: 6.5px;
  line-height: 1.08;
}

table.cols-7 th,
table.cols-7 td {
  padding: 1px 2px;
  overflow-wrap: anywhere;
}

table code {
  overflow-wrap: anywhere;
}

img {
  max-width: 100%;
  height: auto;
}

blockquote {
  margin: 3.5px 0;
  padding: 3px 6.5px;
  border-left: 2.5px solid #14532d;
  background-color: #f0fdf4;
  border-radius: 0 3px 3px 0;
  max-width: 100%;
}

.callout {
  margin: 3.5px 0;
  padding: 3px 6.5px;
  border-radius: 3px;
  page-break-inside: avoid;
  break-inside: avoid;
  max-width: 100%;
}

.callout + table,
table + .callout,
blockquote + table,
table + blockquote {
  margin-top: 6px;
}

.callout + .callout {
  margin-top: 4.5px;
}

.callout ul,
.callout ol {
  margin: 1.5px 0;
  padding-left: 14px;
}

.callout ul:last-child,
.callout ol:last-child {
  margin-bottom: 0;
}

.callout p:last-child {
  margin-bottom: 0;
}

.callout-badge {
  font-family: "DejaVu Sans", sans-serif;
  font-weight: 700;
  font-size: 9px;
  letter-spacing: 0.2px;
}

.callout-tip {
  background-color: #fff8e1;
  border: 0.6px solid #f5e08e;
  border-left: 3px solid #e6c200;
}
.callout-tip .callout-badge { color: #854d0e; }

.callout-note {
  background-color: #e0f2fe;
  border: 0.6px solid #bae6fd;
  border-left: 3px solid #0369a1;
}
.callout-note .callout-badge { color: #0369a1; }

.callout-important {
  background-color: #ede9fe;
  border: 0.6px solid #ddd6fe;
  border-left: 3px solid #5b21b6;
}
.callout-important .callout-badge { color: #5b21b6; }

.callout-warning {
  background-color: #fef3c7;
  border: 0.6px solid #fde68a;
  border-left: 3px solid #b45309;
}
.callout-warning .callout-badge { color: #b45309; }

.callout-caution {
  background-color: #ffe4e6;
  border: 0.6px solid #fecdd3;
  border-left: 3px solid #be123c;
}
.callout-caution .callout-badge { color: #be123c; }

.callout-answer {
  background-color: #dcfce7;
  border: 0.6px solid #bbf7d0;
  border-left: 3px solid #15803d;
}
.callout-answer .callout-badge { color: #14532d; }
"""

_CLEAN_EXTRA_CSS = """
@page {
  margin: 49mm 14mm 15mm 14mm;
}
.pdf-header {
  top: -49mm;
  left: -14mm;
}

body {
  font-size: 11px;
  line-height: 1.38;
}

h1 {
  font-size: 21px;
  margin: 0 0 8px 0;
  padding-bottom: 4px;
}

h2 {
  font-size: 13px;
  padding: 4px 9px;
  margin: 10px 0 5px 0;
}

h3 {
  font-size: 12px;
  margin: 7px 0 3px 0;
}

h4 {
  font-size: 10.8px;
  margin: 5px 0 2.5px 0;
}

p {
  margin: 3px 0 5px 0;
}

ul, ol {
  margin: 3px 0 5px 0;
  padding-left: 18px;
}

li {
  margin: 2px 0;
}

li > ul,
li > ol {
  margin: 2px 0 2.5px 0;
  padding-left: 16px;
}

table {
  font-size: 10px;
  line-height: 1.3;
  margin: 5px 0 7px 0;
}

th, td {
  padding: 3.5px 6px;
}

table.wide-fit,
table.cols-4 {
  font-size: 8.8px;
}

table.wide-fit th,
table.wide-fit td,
table.cols-4 th,
table.cols-4 td {
  padding: 2.5px 4px;
}

table.cols-5 {
  font-size: 7.8px;
}

table.cols-5 th,
table.cols-5 td {
  padding: 2px 3px;
}

table.cols-7 {
  font-size: 7px;
}

table.cols-7 th,
table.cols-7 td {
  padding: 1.5px 2.5px;
}

.callout, blockquote {
  margin: 6px 0;
  padding: 5.5px 9.5px;
}

.callout + table,
table + .callout,
blockquote + table,
table + blockquote {
  margin-top: 9px;
}

.callout + .callout {
  margin-top: 7px;
}
"""


def normalize_weasyprint_mode(mode: Optional[str]) -> str:
    """Normalizes builder mode to 'packed' (revision sheet) or 'clean' (standard document)."""
    raw = (mode or "packed").strip().lower()
    if raw in ("clean", "document", "standard", "guide", "report"):
        return "clean"
    return "packed"


def _sanitize_markdown_glyphs(text: str) -> str:
    """
    Preserves ₹, arrows, bullets, and punctuation rendered by DejaVu fonts while
    replacing unsupported emoji pictographs so WeasyPrint never emits missing-glyph boxes.
    """
    if not text:
        return ""
    replacements = {
        "\u2705": "\u2714",  # ✅ -> ✔ (DejaVu Sans)
        "\u274c": "\u2717",  # ❌ -> ✗ (DejaVu Sans)
        "\u26a0\ufe0f": "\u26a0",  # ⚠️ -> ⚠ (DejaVu Sans)
        "\u25a0": "",  # ■ literal black square
        "\ufffd": "",  # replacement char
    }
    out = text
    for src, dst in replacements.items():
        out = out.replace(src, dst)
    # Strip astral-plane emojis and variation selectors not covered by DejaVu
    out = re.sub(r"[\U00010000-\U0010FFFF\uFE0F]", "", out)
    return out


def _split_blockquote_blocks(inner_html: str) -> List[str]:
    """Splits a blockquote's inner HTML into top-level blocks and separates stacked [!KIND] markers."""
    block_pattern = re.compile(
        r"(<p\b[^>]*>.*?</p>|<ul\b[^>]*>.*?</ul>|<ol\b[^>]*>.*?</ol>|<pre\b[^>]*>.*?</pre>|<h[1-6]\b[^>]*>.*?</h[1-6]>)",
        re.IGNORECASE | re.DOTALL,
    )
    raw_blocks = [part.strip() for part in block_pattern.split(inner_html or "") if part and part.strip()]
    expanded: List[str] = []

    for block in raw_blocks:
        p_match = re.match(r"^<p\b[^>]*>(.*)</p>$", block, re.IGNORECASE | re.DOTALL)
        if not p_match:
            expanded.append(block)
            continue
        p_inner = p_match.group(1)
        pieces = [p.strip() for p in _INLINE_CALLOUT_SPLIT_RE.split(p_inner) if p.strip()]
        for piece in pieces:
            expanded.append(f"<p>{piece}</p>")

    return expanded


def _render_callout_html(kind: str, blocks: List[str]) -> str:
    """Formats a single callout group into a coloured div with inline badge on the lead paragraph."""
    kind_upper = kind.upper()
    kind_cls = kind_upper.lower()
    if not blocks:
        return (
            f'<div class="callout callout-{kind_cls}">'
            f'<p><span class="callout-badge">{kind_upper}:</span></p>'
            "</div>"
        )

    first = blocks[0]
    p_match = re.match(r"^<p\b[^>]*>(.*)</p>$", first, re.IGNORECASE | re.DOTALL)
    if p_match:
        body_first = p_match.group(1).strip()
        lead = (
            f'<p><span class="callout-badge">{kind_upper}:</span> {body_first}</p>'
            if body_first
            else f'<p><span class="callout-badge">{kind_upper}:</span></p>'
        )
        rest = "\n".join(blocks[1:])
        return f'<div class="callout callout-{kind_cls}">\n{lead}\n{rest}\n</div>'

    rest = "\n".join(blocks)
    return (
        f'<div class="callout callout-{kind_cls}">\n'
        f'<p><span class="callout-badge">{kind_upper}:</span></p>\n'
        f"{rest}\n</div>"
    )


def convert_callout_blockquotes(html_body: str) -> str:
    """
    Converts GitHub-style blockquotes (> [!TIP], [!NOTE], [!IMPORTANT], [!WARNING],
    [!CAUTION], [!ANSWER]) into styled callout boxes, splitting whenever a new [!KIND]
    marker begins a later <p> (or line) inside the same blockquote.
    """
    def _replace_blockquote(match: re.Match) -> str:
        inner = match.group(1)
        blocks = _split_blockquote_blocks(inner)
        if not blocks:
            return match.group(0)

        segments: List[Tuple[Optional[str], List[str]]] = []
        current_kind: Optional[str] = None
        current_blocks: List[str] = []

        for block in blocks:
            p_match = re.match(r"^<p\b[^>]*>(.*)</p>$", block, re.IGNORECASE | re.DOTALL)
            if p_match:
                p_inner = p_match.group(1)
                marker = _CALLOUT_MARKER_RE.match(p_inner)
                if marker:
                    if current_blocks or current_kind is not None:
                        segments.append((current_kind, current_blocks))
                    current_kind = marker.group(1).upper()
                    remainder = marker.group(2).strip()
                    current_blocks = [f"<p>{remainder}</p>"] if remainder else []
                    continue
            current_blocks.append(block)

        if current_blocks or current_kind is not None:
            segments.append((current_kind, current_blocks))

        rendered_parts: List[str] = []
        for kind, seg_blocks in segments:
            if kind in _VALID_CALLOUTS:
                rendered_parts.append(_render_callout_html(kind, seg_blocks))
            elif seg_blocks:
                rendered_parts.append("<blockquote>\n" + "\n".join(seg_blocks) + "\n</blockquote>")
        return "\n".join(rendered_parts)

    return re.sub(
        r"<blockquote>(.*?)</blockquote>",
        _replace_blockquote,
        html_body,
        flags=re.IGNORECASE | re.DOTALL,
    )


_LIST_ITEM_RE = re.compile(r"^((?:>\s*)*)([ \t]*)([-*+]|\d+\.)\s+(.*)$")
_CODE_FENCE_RE = re.compile(r"^\s*(?:```|~~~)")
_NEUTRAL_CELL_VALUES = {"", "-", "–", "—", "n/a", "na", "nil", "none"}
_NUMERIC_CELL_RE = re.compile(
    r"^[~≈<>±+\-–—(]?\s*(?:₹|Rs\.?|INR|USD|\$)?\s*"
    r"\d[\d,.\s/–\-—]*"
    r"(?:%|°[CF]?|sq\.?\s*km|km|m|cm|mm|ha|hectares?|acres?|mt|tonnes?|kg|g|"
    r"mw|gw|kw|cr|crore|crores|lakh|lakhs|mn|bn|k|million|billion|pp|yrs?|years?|months?|days?)?"
    r"\s*[)]?$",
    re.IGNORECASE,
)


def _normalize_nested_list_indentation(md_text: str) -> str:
    """
    Normalizes nested list indentation (2-space, 3-space, 4-space, or mixed) to
    canonical 4-space steps per nesting depth outside fenced code blocks so
    python-markdown always renders nested <ul>/<ol> hierarchies cleanly.
    """
    if not md_text:
        return ""

    lines = md_text.splitlines()
    out: List[str] = []
    in_fence = False
    # Stack of (original_indent_spaces, normalized_depth_level) for the active list
    indent_stack: List[Tuple[int, int]] = []
    in_list = False

    for line in lines:
        if _CODE_FENCE_RE.match(line):
            in_fence = not in_fence
            in_list = False
            indent_stack.clear()
            out.append(line)
            continue
        if in_fence:
            out.append(line)
            continue

        if not line.strip():
            out.append(line)
            continue

        m = _LIST_ITEM_RE.match(line)
        if m:
            bq, raw_indent, marker, rest = m.groups()
            orig_spaces = len(raw_indent.replace("\t", "    "))
            if not in_list or orig_spaces == 0:
                in_list = True
                if orig_spaces == 0:
                    indent_stack = [(0, 0)]
                    depth = 0
                else:
                    indent_stack = [(0, 0), (orig_spaces, 1)]
                    depth = 1
            else:
                while len(indent_stack) > 1 and indent_stack[-1][0] > orig_spaces:
                    indent_stack.pop()
                if indent_stack[-1][0] == orig_spaces:
                    depth = indent_stack[-1][1]
                else:
                    depth = indent_stack[-1][1] + 1
                    indent_stack.append((orig_spaces, depth))

            out.append(f"{bq}{' ' * (depth * 4)}{marker} {rest}")
            continue

        if in_list and line.startswith(("  ", "\t")):
            stripped = line.lstrip(" \t")
            orig_spaces = len(line[: len(line) - len(stripped)].replace("\t", "    "))
            base_depth = indent_stack[-1][1] if indent_stack else 0
            cont_spaces = max(4, base_depth * 4) if orig_spaces > 0 else 0
            out.append(f"{' ' * cont_spaces}{stripped}")
            continue

        in_list = False
        indent_stack.clear()
        out.append(line)

    return "\n".join(out)


def _strip_html_tags(raw_html: str) -> str:
    """Strips inline HTML tags and unescapes entities to plain normalized text."""
    plain = re.sub(r"<[^>]+>", "", raw_html or "")
    return html.unescape(plain).strip()


def _is_numeric_cell(text: str) -> bool:
    """Returns True when a plain-text cell represents a number, percentage, currency, or numeric metric."""
    cleaned = (text or "").strip()
    if not cleaned or len(cleaned) > 32 or not any(ch.isdigit() for ch in cleaned):
        return False
    return bool(_NUMERIC_CELL_RE.match(cleaned))


def _add_class_to_tag(tag_html: str, extra_class: str) -> str:
    """Adds a CSS class to an opening HTML tag without clobbering existing attributes."""
    cls_match = re.search(r'\bclass="([^"]*)"', tag_html, re.IGNORECASE)
    if cls_match:
        existing = cls_match.group(1).split()
        if extra_class in existing:
            return tag_html
        merged = " ".join(existing + [extra_class])
        return tag_html[: cls_match.start(1)] + merged + tag_html[cls_match.end(1) :]
    return re.sub(r"^(<\w+\b)", rf'\1 class="{extra_class}"', tag_html, count=1)


def _mark_numeric_cells_in_section(section_html: str, cell_tag: str, num_cols: set[int]) -> str:
    """Adds 'num-col' class to <th> or <td> cells at numeric column indices within each <tr>."""
    if not num_cols:
        return section_html

    cell_re = re.compile(rf"(<{cell_tag}\b[^>]*>)(.*?)(</{cell_tag}>)", re.IGNORECASE | re.DOTALL)

    def _update_row(row_match: re.Match) -> str:
        row_html = row_match.group(0)
        col_idx = 0

        def _update_cell(cell_match: re.Match) -> str:
            nonlocal col_idx
            open_tag, inner, close_tag = cell_match.group(1), cell_match.group(2), cell_match.group(3)
            if col_idx in num_cols:
                open_tag = _add_class_to_tag(open_tag, "num-col")
            col_idx += 1
            return f"{open_tag}{inner}{close_tag}"

        return cell_re.sub(_update_cell, row_html)

    return re.sub(r"<tr\b[^>]*>.*?</tr>", _update_row, section_html, flags=re.IGNORECASE | re.DOTALL)


def _classify_tables(html_body: str) -> str:
    """
    Classifies Markdown tables by column count and data shape:
    - 2-column: 'glossary' (24/76) or 'key-facts' (26/74)
    - 3-column: 'data-table' (right-aligned numeric cols, wider label col) or 'comparison' (non-equal col widths)
    - 4+ column: 'multi-col' with equal colgroup widths and progressive font/padding shrink
    Also injects <colgroup> widths and 'wide-fit' anti-clipping protection when rows/tokens are wide.
    """
    glossary_terms = ("term", "glossary", "acronym", "abbreviation", "jargon", "keyword", "word")

    def _replace_table(match: re.Match) -> str:
        table_html = match.group(0)
        head_match = re.search(r"<thead\b[^>]*>(.*?)</thead>", table_html, re.IGNORECASE | re.DOTALL)
        if not head_match:
            return table_html
        headers = re.findall(r"<th\b[^>]*>(.*?)</th>", head_match.group(1), re.IGNORECASE | re.DOTALL)
        ncols = len(headers)
        if ncols < 2:
            return table_html

        body_match = re.search(r"<tbody\b[^>]*>(.*?)</tbody>", table_html, re.IGNORECASE | re.DOTALL)
        body_rows: List[List[str]] = []
        if body_match:
            for row_inner in re.findall(r"<tr\b[^>]*>(.*?)</tr>", body_match.group(1), re.IGNORECASE | re.DOTALL):
                body_rows.append(
                    re.findall(r"<td\b[^>]*>(.*?)</td>", row_inner, re.IGNORECASE | re.DOTALL)
                )

        is_numeric_col = [False] * ncols
        col_avg_len: List[float] = []
        max_word_len = 0
        max_hdr_word = 0

        for j in range(ncols):
            hdr_plain = _strip_html_tags(headers[j])
            for tok in hdr_plain.split():
                max_hdr_word = max(max_hdr_word, len(tok))
                max_word_len = max(max_word_len, len(tok))

            cell_plains = [_strip_html_tags(r[j]) for r in body_rows if j < len(r)]
            for cp in cell_plains:
                for tok in cp.split():
                    max_word_len = max(max_word_len, len(tok))

            non_neutral = [c for c in cell_plains if c and c.lower() not in _NEUTRAL_CELL_VALUES]
            if j >= 1 and non_neutral:
                num_hits = sum(1 for c in non_neutral if _is_numeric_cell(c))
                if (num_hits / len(non_neutral)) >= 0.6 and any(any(ch.isdigit() for ch in c) for c in non_neutral):
                    is_numeric_col[j] = True

            samples = [hdr_plain] + cell_plains
            col_avg_len.append(sum(len(s) for s in samples) / max(len(samples), 1))

        classes: List[str] = []
        num_cols: set[int] = set()

        if ncols == 2:
            first_hdr = _strip_html_tags(headers[0]).lower()
            cls_name = "glossary" if any(tok in first_hdr for tok in glossary_terms) else "key-facts"
            classes.append(cls_name)
            widths = [24.0, 76.0] if cls_name == "glossary" else [26.0, 74.0]
        elif ncols == 3:
            num_cols = {j for j in (1, 2) if is_numeric_col[j]}
            if num_cols:
                classes.append("data-table")
                if num_cols == {1, 2}:
                    widths = [46.0, 27.0, 27.0]
                elif num_cols == {2}:
                    widths = [42.0, 34.0, 24.0]
                else:
                    widths = [34.0, 22.0, 44.0]
            else:
                classes.append("comparison")
                other_max = max(col_avg_len[1], col_avg_len[2], 1.0)
                if col_avg_len[0] > other_max * 1.35:
                    widths = [46.0, 27.0, 27.0]
                else:
                    widths = [22.0, 39.0, 39.0]
        else:
            classes.append("multi-col")
            num_cols = {j for j in range(1, ncols) if is_numeric_col[j]}
            base_w = round(100.0 / ncols, 2)
            widths = [base_w] * (ncols - 1) + [round(100.0 - base_w * (ncols - 1), 2)]
            if ncols == 4:
                classes.append("cols-4")
            elif ncols <= 6:
                classes.append("cols-5")
            else:
                classes.append("cols-7")

        avg_row_chars = sum(col_avg_len)
        if ncols < 4 and (avg_row_chars > 125 or max_word_len > 28 or max_hdr_word > 22):
            classes.append("wide-fit")

        colgroup = "<colgroup>" + "".join(f'<col style="width: {w:.2f}%;" />' for w in widths) + "</colgroup>"

        updated = table_html
        if num_cols:
            updated = re.sub(
                r"<thead\b[^>]*>.*?</thead>",
                lambda m: _mark_numeric_cells_in_section(m.group(0), "th", num_cols),
                updated,
                count=1,
                flags=re.IGNORECASE | re.DOTALL,
            )
            updated = re.sub(
                r"<tbody\b[^>]*>.*?</tbody>",
                lambda m: _mark_numeric_cells_in_section(m.group(0), "td", num_cols),
                updated,
                count=1,
                flags=re.IGNORECASE | re.DOTALL,
            )

        cls_attr = " ".join(classes)
        updated = re.sub(
            r"^<table\b([^>]*)>",
            lambda m: f'<table class="{cls_attr}"{m.group(1)}>\n{colgroup}',
            updated,
            count=1,
            flags=re.IGNORECASE,
        )
        return updated

    return re.sub(r"<table\b[^>]*>.*?</table>", _replace_table, html_body, flags=re.IGNORECASE | re.DOTALL)


_UNSAFE_RAW_HTML_TAG_RE = re.compile(
    r"<\s*(/?\s*(?:script|iframe|object|embed|link|meta|base|style|img|svg|form|input|video|audio)\b[^>]*)>",
    re.IGNORECASE,
)


def _image_url(url: str) -> str:
    target = str(url or "").strip()
    if target.lower().startswith("data:image/"):
        return target
    raise ValueError("Blocked external or local URL fetch in PDF renderer")


if hasattr(weasyprint, "URLFetcher"):
    # Recent WeasyPrint releases require a fetcher object even for embedded logos.
    class _ImageFetcher(weasyprint.URLFetcher):
        def __call__(self, url):
            return super().__call__(_image_url(url))

    _safe_url_fetcher = _ImageFetcher()
else:
    def _safe_url_fetcher(url: str, *args: Any, **kwargs: Any) -> dict[str, Any]:
        return weasyprint.default_url_fetcher(_image_url(url), *args, **kwargs)


class WeasyPrintPDFBuilder:
    """Builds A4 PDFs from Markdown using python-markdown + WeasyPrint."""

    def __init__(self, output_dir: Optional[Path] = None):
        self.output_dir = (output_dir or _DEFAULT_PDF_DIR).resolve()

    def is_available(self) -> bool:
        """Returns True when the weasyprint module and its native Pango/Cairo libs loaded cleanly."""
        return weasyprint is not None

    def _validate_run_id(self, run_id: str) -> str:
        clean = (run_id or "").strip()
        if not _SAFE_RUN_ID_RE.match(clean):
            raise ValueError(f"Invalid run_id for PDF path: '{run_id}'")
        return clean

    def get_run_pdf_path(self, run_id: str) -> Path:
        safe_id = self._validate_run_id(run_id)
        candidate = (self.output_dir / f"{safe_id}.pdf").resolve()
        if candidate.parent != self.output_dir:
            raise ValueError("Resolved PDF path escapes output directory.")
        return candidate

    def markdown_to_html(
        self,
        title: str,
        markdown_content: str,
        mode: str = "packed",
        *,
        theme: Optional[str] = None,
        primary_color: Optional[str] = None,
        accent_color: Optional[str] = None,
    ) -> str:
        """Converts Markdown to a full styled HTML document ready for WeasyPrint."""
        normalized_mode = normalize_weasyprint_mode(mode)
        cleaned_md = _sanitize_markdown_glyphs(markdown_content or "").strip()
        if not cleaned_md:
            cleaned_md = f"# {title or 'TinyERP Copilot Report'}\n\n(No content)"
        elif not re.search(r"(?m)^#\s+\S+", cleaned_md):
            cleaned_md = f"# {title or 'TinyERP Copilot Report'}\n\n{cleaned_md}"

        cleaned_md = _normalize_nested_list_indentation(cleaned_md)
        cleaned_md = _UNSAFE_RAW_HTML_TAG_RE.sub(lambda m: html.escape(m.group(0)), cleaned_md)
        body_html = markdown.markdown(
            cleaned_md,
            extensions=["tables", "sane_lists"],
        )
        body_html = convert_callout_blockquotes(body_html)
        body_html = _classify_tables(body_html)
        body_html = body_html.replace("<!-- PAGE_BREAK -->", '<div class="pdf-page-break"></div>')

        crest = base64.b64encode(BRAND_LOGO_PATH.read_bytes()).decode("ascii")
        header_logo = base64.b64encode(HEADER_LOGO_PATH.read_bytes()).decode("ascii")
        logo = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">'
            f'<image width="16" height="16" href="data:image/png;base64,{crest}"/>'
            '</svg>'
        )
        logo_uri = "data:image/svg+xml;base64," + base64.b64encode(logo.encode()).decode("ascii")
        palette = resolve_pdf_palette(theme=theme, primary_color=primary_color, accent_color=accent_color)
        # Only the footer rule adopts this option; revision-sheet text and tables keep their palette.
        footer_accent = palette.accent_hex if (theme or accent_color or primary_color) else "#527D67"
        css = (_PACKED_CSS.replace("__BRAND_LOGO__", logo_uri)
            .replace("__BRAND_DOMAIN__", BRAND_DOMAIN)
            .replace("__BRAND_CREDIT__", BRAND_CREDIT)
            .replace("__FOOTER_ACCENT__", footer_accent))
        css = f"{css}\n.pdf-page-break {{ break-before: page; page-break-before: always; }}"
        if normalized_mode == "clean":
            css = f"{css}\n{_CLEAN_EXTRA_CSS}"

        safe_title = html.escape(_sanitize_markdown_glyphs(title or "TinyERP Copilot Report"))
        return (
            "<!DOCTYPE html>\n"
            '<html lang="en">\n'
            "<head>\n"
            '  <meta charset="utf-8" />\n'
            f"  <title>{safe_title}</title>\n"
            f"  <style>{css}</style>\n"
            "</head>\n"
            "<body>\n"
            f'<header class="pdf-header"><img src="data:image/png;base64,{header_logo}" alt="">'
            f'<span>{HEADER_TITLE}</span></header>\n'
            f"{body_html}\n"
            "</body>\n"
            "</html>\n"
        )

    def render_pdf_bytes(
        self,
        title: str,
        markdown_content: str,
        mode: str = "packed",
        append_pdf_paths: Optional[List[Path]] = None,
        *,
        theme: Optional[str] = None,
        primary_color: Optional[str] = None,
        accent_color: Optional[str] = None,
    ) -> Tuple[bytes, int]:
        """Renders Markdown into A4 PDF bytes via WeasyPrint and attaches PDF metadata."""
        if weasyprint is None:
            raise RuntimeError(
                f"WeasyPrint is unavailable in this environment: {_WEASYPRINT_IMPORT_ERROR}"
            )
        html_doc = self.markdown_to_html(
            title=title, markdown_content=markdown_content, mode=mode,
            theme=theme, primary_color=primary_color, accent_color=accent_color,
        )
        raw_pdf = weasyprint.HTML(string=html_doc, url_fetcher=_safe_url_fetcher).write_pdf()

        writer = PdfWriter()
        writer.append(PdfReader(io.BytesIO(raw_pdf)))
        if append_pdf_paths:
            for extra_path in append_pdf_paths:
                if extra_path.exists() and extra_path.is_file():
                    writer.append(PdfReader(str(extra_path)))

        writer.add_metadata({
            "/Title": _sanitize_markdown_glyphs(title or "TinyERP Copilot Report"),
            "/Author": f"{BRAND_CREDIT} ({BRAND_DOMAIN})",
            "/Creator": f"WeasyPrint + python-markdown ({normalize_weasyprint_mode(mode)})",
        })
        total_pages = len(writer.pages)
        out_buf = io.BytesIO()
        writer.write(out_buf)
        return out_buf.getvalue(), total_pages

    def build_run_pdf(
        self,
        run_id: str,
        title: str,
        markdown_content: str,
        domain: str = "General",
        mode: str = "packed",
        append_pdf_paths: Optional[List[Path]] = None,
        *,
        theme: Optional[str] = None,
        primary_color: Optional[str] = None,
        accent_color: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Renders a WeasyPrint PDF and writes it atomically to the run output path."""
        del domain  # Accepted for signature parity with PDFBuilder
        normalized_mode = normalize_weasyprint_mode(mode)
        target_path = self.get_run_pdf_path(run_id)
        self.output_dir.mkdir(parents=True, exist_ok=True)

        word_count = len((markdown_content or "").split())
        pdf_bytes, page_count = self.render_pdf_bytes(
            title=title,
            markdown_content=markdown_content,
            mode=normalized_mode,
            append_pdf_paths=append_pdf_paths,
            theme=theme,
            primary_color=primary_color,
            accent_color=accent_color,
        )

        tmp_path = target_path.with_suffix(".pdf.tmp")
        tmp_path.write_bytes(pdf_bytes)
        tmp_path.replace(target_path)

        size_bytes = len(pdf_bytes)
        safe_title = (
            re.sub(r"[^A-Za-z0-9_-]+", "_", (title or "TinyERP Copilot_Report").strip()).strip("_")[:50]
            or "TinyERP Copilot_Report"
        )
        return {
            "run_id": run_id,
            "title": title,
            "filename": f"{safe_title}.pdf",
            "file_path": str(target_path),
            "page_count": page_count,
            "size_bytes": size_bytes,
            "size_kb": max(1, round(size_bytes / 1024)),
            "word_count": word_count,
            "builder": "weasyprint",
            "mode": normalized_mode,
        }


weasyprint_builder = WeasyPrintPDFBuilder()


