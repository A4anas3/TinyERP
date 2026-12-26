"""
ReportLab + pypdf Document Generation & Merging Tool for tinyerp.
Follows the TinyERP Copilot ReportLab Visual Style Spec:
- Navy (#14284B) & Saffron (#D9731A) two-colour editorial design system.
- Built-in Helvetica / Helvetica-Bold / Helvetica-Oblique typography on A4 (20 mm side margins).
- Full-bleed navy cover page with saffron divider rule and caption; inner pages with
  37 mm green header, title/page footer (Page 1, 2, ...), shaded tables, and vector bar charts.
- pypdf merges Cover + Body (+ optional Appendix PDFs), writes per-section bookmarks/outlines,
  and sets PDF metadata safely. No raster image generation or image analysis is used.
"""

import io
import json
import os
import re
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from xml.sax.saxutils import escape

from pypdf import PdfReader, PdfWriter
from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.shapes import Drawing, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_JUSTIFY
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    HRFlowable,
    KeepTogether,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

from .pdf_branding import (
    BRAND_CREDIT,
    BRAND_DOMAIN,
    BRAND_LOGO_PATH,
    HEADER_LOGO_PATH,
    HEADER_TITLE,
)

_SAFE_RUN_ID_RE = re.compile(r"^[A-Za-z0-9_-]{4,64}$")
_AI_ANALYSIS_ROOT = Path(__file__).resolve().parents[3]
_DEFAULT_PDF_DIR = Path(os.getenv("ERP_PDF_OUTPUT_DIR", str(_AI_ANALYSIS_ROOT / "generated_pdfs"))).resolve()

# Page geometry (A4, 20 mm side margins)
W, H = A4
MARGIN = 20 * mm
TOP_MARGIN = 42 * mm
CONTENT_WIDTH = W - 2 * MARGIN  # fw = 170 mm

# Design tokens (exact values from ReportLab Visual Style Spec)
PRIMARY = colors.HexColor("#14284B")       # Navy: cover background, H1 headings, table headers
ACCENT = colors.HexColor("#D9731A")        # Saffron: H2 headings, inner top strip, cover divider, chart bars
LIGHT = colors.HexColor("#EEF2F8")         # Even table row shading & subtle tint
GREY = colors.HexColor("#555555")          # Footer text & small sources note
GRID = colors.HexColor("#C5CCD8")          # Table borders
COVER_CAPTION = colors.HexColor("#9FB0CC") # Cover bottom caption
WHITE = colors.white                       # #FFFFFF
TEXT_COLOR = colors.black                  # #000000

_HEX_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")


@dataclass(frozen=True)
class PdfPalette:
    """Two-colour editorial palette preserving common A4 typography & layout hierarchy."""

    name: str
    primary_hex: str
    accent_hex: str
    light_hex: str
    cover_caption_hex: str

    @property
    def primary(self):
        return colors.HexColor(self.primary_hex)

    @property
    def accent(self):
        return colors.HexColor(self.accent_hex)

    @property
    def light(self):
        return colors.HexColor(self.light_hex)

    @property
    def cover_caption(self):
        return colors.HexColor(self.cover_caption_hex)


PDF_PALETTES: Dict[str, PdfPalette] = {
    "navy_saffron": PdfPalette("navy_saffron", "#14284B", "#D9731A", "#EEF2F8", "#9FB0CC"),
    "olive_gold": PdfPalette("olive_gold", "#1B5E3B", "#C99A2E", "#EEF5F0", "#A7CEB8"),
    "airforce_amber": PdfPalette("airforce_amber", "#1E3A5F", "#E07A22", "#EDF3FA", "#A6BDD8"),
    "crimson_slate": PdfPalette("crimson_slate", "#5C162E", "#D97706", "#F9EFF2", "#D4A8B4"),
    "teal_coral": PdfPalette("teal_coral", "#0F4C5C", "#E36414", "#EAF4F6", "#9EC5CE"),
}


def resolve_pdf_palette(
    theme: Optional[str] = None,
    primary_color: Optional[str] = None,
    accent_color: Optional[str] = None,
) -> PdfPalette:
    """Resolves a named preset or validated custom hex palette, defaulting to Navy/Saffron."""
    key = re.sub(r"[\s-]+", "_", str(theme or "navy_saffron").strip().lower())
    base = PDF_PALETTES.get(key, PDF_PALETTES["navy_saffron"])
    p_hex = str(primary_color or "").strip()
    a_hex = str(accent_color or "").strip()
    if p_hex and not _HEX_COLOR_RE.match(p_hex):
        p_hex = ""
    if a_hex and not _HEX_COLOR_RE.match(a_hex):
        a_hex = ""
    if not p_hex and not a_hex:
        return base
    return PdfPalette(
        name=base.name if not (p_hex or a_hex) else "custom",
        primary_hex=p_hex or base.primary_hex,
        accent_hex=a_hex or base.accent_hex,
        light_hex=base.light_hex,
        cover_caption_hex=base.cover_caption_hex,
    )


_SUBSCRIPT_MAP = str.maketrans("0123456789+-=()", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎")
_SUBSCRIPT_REV = {v: k for k, v in zip("0123456789+-=()", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎")}
_SUPERSCRIPT_REV = {v: k for k, v in zip("0123456789+-=()", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾")}


def _clean_pdf_text(text: str) -> str:
    """Normalizes emojis and symbols unsupported by built-in Helvetica into clean ASCII/WinAnsi labels."""
    if not text:
        return ""
    replacements = {
        "\u2705": "[Yes] ",
        "\u2714\ufe0f": "[Yes] ",
        "\u2714": "[Yes] ",
        "\u274c": "[No] ",
        "\u26a0\ufe0f": "[!] ",
        "\u26a0": "[!] ",
        "\U0001f4a1": "[TIP] ",
        "\U0001f3af": "[TARGET] ",
        "\U0001f4cc": "[KEY] ",
        "\U0001f4cd": "[LOC] ",
        "\u2b50": "[*] ",
        "\U0001f31f": "[*] ",
        "\U0001f525": "[+] ",
        "\u26a1": "[+] ",
        "\U0001f680": "[ACTION] ",
        "\U0001f4cb": "[NOTE] ",
        "\U0001f4dd": "[NOTE] ",
        "\U0001f4ca": "[DATA] ",
        "\U0001f4c8": "[TREND] ",
        "\U0001f3c6": "[OLQ] ",
        "\U0001f396\ufe0f": "[OLQ] ",
        "\U0001f3c5": "[OLQ] ",
        "\U0001f6e1\ufe0f": "[DEFENCE] ",
        "\u23f1\ufe0f": "[TIME] ",
        "\u23f0": "[TIME] ",
        "\U0001f449": "-> ",
        "\u2192": "->",
        "\u2190": "<-",
        "\u21d2": "=>",
        "\u20b9": "Rs. ",
    }
    out = text
    for src, dst in replacements.items():
        out = out.replace(src, dst)
    # Strip any remaining astral-plane emojis/pictographs that built-in Helvetica cannot render
    out = re.sub(r"[\U00010000-\U0010FFFF\u2600-\u27BF\uFE0F]", "", out)
    out = re.sub(r" {2,}", " ", out)
    return out


def _convert_unicode_scripts(escaped_text: str) -> str:
    """Converts Unicode subscript/superscript runs to ReportLab <sub>/<super> tags."""
    if not escaped_text:
        return escaped_text
    sub_chars = "".join(re.escape(c) for c in _SUBSCRIPT_REV)
    sup_chars = "".join(re.escape(c) for c in _SUPERSCRIPT_REV)
    out = re.sub(
        f"[{sub_chars}]+",
        lambda m: "<sub>" + "".join(_SUBSCRIPT_REV[ch] for ch in m.group(0)) + "</sub>",
        escaped_text,
    )
    out = re.sub(
        f"[{sup_chars}]+",
        lambda m: "<super>" + "".join(_SUPERSCRIPT_REV[ch] for ch in m.group(0)) + "</super>",
        out,
    )
    return out


def _inline_md_to_rml(text: str) -> str:
    """Convert inline Markdown (**bold**, *italic*, `code`, <sub>/<super>) into valid ReportLab XML."""
    raw = _clean_pdf_text(text or "")
    tokens: List[Tuple[str, str]] = []

    def _stash(kind: str, val: str) -> str:
        idx = len(tokens)
        tokens.append((kind, val))
        return f"\x00TOK{idx}\x00"

    work = re.sub(r"`([^`]+)`", lambda m: _stash("code", m.group(1)), raw)
    work = re.sub(r"<(sub|super|sup)>(.*?)</\1>", lambda m: _stash(m.group(1), m.group(2)), work, flags=re.IGNORECASE)
    work = re.sub(r"\*\*([^*]+)\*\*", lambda m: _stash("bold", m.group(1)), work)
    work = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", lambda m: _stash("italic", m.group(1)), work)
    escaped = _convert_unicode_scripts(escape(work))

    for idx, (kind, val) in enumerate(tokens):
        safe_val = _convert_unicode_scripts(escape(val))
        if kind == "code":
            repl = f'<font name="Courier" size="8.8">{safe_val}</font>'
        elif kind == "bold":
            repl = f"<b>{safe_val}</b>"
        elif kind == "italic":
            repl = f"<i>{safe_val}</i>"
        elif kind == "sub":
            repl = f"<sub>{safe_val}</sub>"
        else:
            repl = f"<super>{safe_val}</super>"
        escaped = escaped.replace(f"\x00TOK{idx}\x00", repl)

    return escaped


def _build_styles(palette: Optional[PdfPalette] = None) -> Dict[str, ParagraphStyle]:
    """Builds ParagraphStyle definitions preserving common typography scale across any palette."""
    pal = palette or PDF_PALETTES["navy_saffron"]
    ss = getSampleStyleSheet()
    body = ParagraphStyle(
        "body",
        parent=ss["Normal"],
        fontName="Helvetica",
        fontSize=9.6,
        leading=13.6,
        textColor=TEXT_COLOR,
        alignment=TA_JUSTIFY,
        spaceAfter=6,
    )
    h1 = ParagraphStyle(
        "h1",
        parent=ss["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=15,
        leading=19,
        textColor=pal.primary,
        alignment=0,
        spaceBefore=12,
        spaceAfter=6,
        keepWithNext=1,
    )
    h2 = ParagraphStyle(
        "h2",
        parent=ss["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11.5,
        leading=15,
        textColor=pal.accent,
        alignment=0,
        spaceBefore=8,
        spaceAfter=3,
        keepWithNext=1,
    )
    h3_sub = ParagraphStyle(
        "h3_sub",
        parent=h2,
        fontSize=10.2,
        leading=13.5,
        textColor=pal.primary,
        spaceBefore=6,
        spaceAfter=2,
        keepWithNext=1,
    )
    bul = ParagraphStyle(
        "bul",
        parent=body,
        leftIndent=14,
        bulletIndent=3,
        spaceAfter=3,
        alignment=0,
    )
    cell = ParagraphStyle(
        "cell",
        parent=body,
        fontSize=9,
        leading=12,
        alignment=0,
        spaceAfter=0,
    )
    cellb = ParagraphStyle(
        "cellb",
        parent=cell,
        fontName="Helvetica-Bold",
        textColor=WHITE,
    )
    small = ParagraphStyle(
        "small",
        parent=body,
        fontSize=8,
        leading=11,
        textColor=GREY,
        alignment=0,
    )
    callout = ParagraphStyle(
        "callout",
        parent=body,
        alignment=0,
        spaceAfter=0,
    )
    code = ParagraphStyle(
        "code",
        parent=body,
        fontName="Courier",
        fontSize=8.5,
        leading=12,
        textColor=TEXT_COLOR,
        alignment=0,
        spaceAfter=0,
    )
    title = ParagraphStyle(
        "title",
        parent=ss["Title"],
        fontName="Helvetica-Bold",
        fontSize=30,
        leading=36,
        textColor=WHITE,
        alignment=0,
    )
    sub = ParagraphStyle(
        "sub",
        parent=body,
        fontSize=13,
        leading=18,
        textColor=WHITE,
        alignment=0,
    )
    return {
        "body": body,
        "h1": h1,
        "h2": h2,
        "h3_sub": h3_sub,
        "bul": bul,
        "cell": cell,
        "cellb": cellb,
        "small": small,
        "callout": callout,
        "code": code,
        "title": title,
        "sub": sub,
    }


class _BodyDocTemplate(BaseDocTemplate):
    """Captures exact page numbers of major ## headings for clickable PDF bookmarks."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.section_bookmarks: List[Tuple[str, int]] = []

    def handle_flowable(self, flowables):
        if flowables and getattr(flowables[0], "_erp_bookmark_title", None):
            title = flowables[0]._erp_bookmark_title
            self.section_bookmarks.append((title, max(0, self.page - 1)))
        super().handle_flowable(flowables)


class PDFBuilder:
    """Builds styled PDFs via ReportLab (Visual Style Spec) and merges/bookmarks them via pypdf."""

    def __init__(self, output_dir: Optional[Path] = None):
        self.output_dir = (output_dir or _DEFAULT_PDF_DIR).resolve()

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

    def build_bar_chart(
        self,
        labels: List[str],
        values: List[float],
        chart_title: str,
        vmax: float,
        step: float,
        width: float = CONTENT_WIDTH,
        palette: Optional[PdfPalette] = None,
    ) -> KeepTogether:
        """Builds a vector VerticalBarChart using the active palette's accent colour."""
        pal = palette or PDF_PALETTES["navy_saffron"]
        d = Drawing(width, 150)
        bc = VerticalBarChart()
        bc.x, bc.y, bc.width, bc.height = 40, 25, width - 70, 100
        bc.data = [values]
        bc.categoryAxis.categoryNames = labels
        bc.categoryAxis.labels.fontName = "Helvetica"
        bc.categoryAxis.labels.fontSize = 8
        bc.valueAxis.valueMin = 0
        bc.valueAxis.valueMax = vmax
        bc.valueAxis.valueStep = step
        bc.valueAxis.labels.fontName = "Helvetica"
        bc.valueAxis.labels.fontSize = 8
        bc.bars[0].fillColor = pal.accent
        bc.barWidth = 40
        bc.groupSpacing = 30
        bc.barLabelFormat = "%.1f"
        bc.barLabels.fontName = "Helvetica-Bold"
        bc.barLabels.fontSize = 8
        bc.barLabels.nudge = 7
        d.add(bc)
        d.add(
            String(
                width / 2,
                138,
                _clean_pdf_text(chart_title),
                fontName="Helvetica-Bold",
                fontSize=9,
                textAnchor="middle",
            )
        )
        return KeepTogether([d])

    @staticmethod
    def _draw_brand_header(canv) -> None:
        center_y = H - 19 * mm
        canv.setFillColor(colors.HexColor("#14532d"))
        canv.rect(0, H - 37 * mm, W, 37 * mm, fill=1, stroke=0)
        canv.setFillColor(colors.white)
        canv.saveState()
        circle = canv.beginPath()
        circle.circle(27 * mm, center_y, 12 * mm)
        canv.clipPath(circle, fill=1, stroke=0)
        canv.drawImage(str(HEADER_LOGO_PATH), 16 * mm, center_y - 11 * mm,
                       22 * mm, 22 * mm, preserveAspectRatio=True, mask="auto")
        canv.restoreState()
        canv.setFont("Helvetica-Bold", 21, leading=21 * 1.15)
        canv.drawString(45 * mm, center_y - 7, HEADER_TITLE)

    @staticmethod
    def _draw_brand_footer(
        canv, palette: PdfPalette, *, on_cover: bool = False,
        page: Optional[int] = None, title: str = "",
    ) -> None:
        """Draw the crest, rule and credit in the existing bottom margin."""
        left = 25 * mm if on_cover else 20 * mm
        baseline = 26
        canv.setStrokeColor(palette.accent)
        canv.setLineWidth(0.65)
        canv.line(left, 42, W - left, 42)
        logo_size = 20 if on_cover else 17
        canv.drawImage(str(BRAND_LOGO_PATH), left, baseline + 3 - logo_size / 2, logo_size, logo_size, mask="auto")
        canv.setFillColor(colors.white if on_cover else colors.HexColor("#14532D"))
        canv.setFont("Helvetica-Bold", 8)
        canv.drawString(left + logo_size + 5, baseline, BRAND_DOMAIN)
        canv.setFillColor(colors.white if on_cover else GREY)
        canv.setFont("Helvetica", 7)
        page_suffix = f"   |   Page {page}" if page is not None else ""
        canv.drawRightString(W - left, baseline, BRAND_CREDIT + page_suffix)
        if title:
            canv.drawString(left + logo_size + 5, baseline - 10, title)

    def _draw_cover_page(self, caption: str, palette: Optional[PdfPalette] = None):
        pal = palette or PDF_PALETTES["navy_saffron"]

        def _cover_page(canv, doc) -> None:
            canv.saveState()
            canv.setFillColor(pal.primary)
            canv.rect(0, 0, W, H, fill=1, stroke=0)
            canv.setFillColor(pal.accent)
            canv.rect(0, H * 0.52, W, 5, fill=1, stroke=0)
            canv.setFillColor(pal.cover_caption)
            canv.setFont("Helvetica", 9)
            canv.drawString(25 * mm, 20 * mm, caption)
            self._draw_brand_header(canv)
            self._draw_brand_footer(canv, pal, on_cover=True)
            canv.restoreState()

        return _cover_page

    def _draw_inner_page(self, doc_title: str, palette: Optional[PdfPalette] = None):
        pal = palette or PDF_PALETTES["navy_saffron"]
        short_title = _clean_pdf_text(doc_title or "TinyERP Copilot Report")[:80]

        def _inner_page(canv, doc) -> None:
            canv.saveState()
            self._draw_brand_header(canv)
            self._draw_brand_footer(canv, pal, page=doc.page, title=short_title)
            canv.restoreState()

        return _inner_page

    def _build_cover_pdf_bytes(
        self,
        title: str,
        domain: str,
        styles: Dict[str, ParagraphStyle],
        palette: Optional[PdfPalette] = None,
    ) -> bytes:
        pal = palette or PDF_PALETTES["navy_saffron"]
        buf = io.BytesIO()
        clean_title = _clean_pdf_text(title or "TinyERP Copilot Comprehensive Guide")
        clean_domain = _clean_pdf_text(domain or "General")
        month_year = datetime.utcnow().strftime("%B %Y")
        if clean_domain and clean_domain.lower() != "general":
            subtitle = f"{clean_domain} Preparation Dossier (as of {month_year})"
        else:
            subtitle = f"TinyERP Copilot Operations Dossier (as of {month_year})"
        caption = f"Compiled {month_year} from TinyERP Copilot knowledge base."

        doc = BaseDocTemplate(
            buf,
            pagesize=A4,
            leftMargin=MARGIN,
            rightMargin=MARGIN,
            topMargin=TOP_MARGIN,
            bottomMargin=MARGIN,
            title=clean_title,
            author="TinyERP Copilot",
        )
        doc.addPageTemplates([
            PageTemplate(
                id="cover",
                frames=[Frame(25 * mm, H * 0.52 + 12 * mm, W - 50 * mm, H * 0.48 - 12 * mm - TOP_MARGIN, id="c")],
                onPage=self._draw_cover_page(caption, palette=pal),
            )
        ])

        top_spacer_mm = 6 * mm if len(clean_title) <= 85 else 0
        story: List[Any] = [
            Spacer(1, top_spacer_mm),
            Paragraph(_inline_md_to_rml(clean_title), styles["title"]),
            Spacer(1, 6),
            Paragraph(_inline_md_to_rml(subtitle), styles["sub"]),
        ]
        doc.build(story)
        return buf.getvalue()

    def _infer_table_col_widths(self, raw_rows: List[List[str]], col_count: int) -> List[float]:
        """Chooses table column widths per ReportLab Visual Style Spec (Section 5.1)."""
        if col_count == 2:
            first_hdr = (raw_rows[0][0] if raw_rows and raw_rows[0] else "").strip().lower()
            if any(tok in first_hdr for tok in ("year", "milestone", "sr", "no.")):
                first_w = 22 * mm
            elif any(tok in first_hdr for tok in ("date", "development", "period", "timeline")):
                first_w = 28 * mm
            else:
                first_w = 32 * mm
            return [first_w, CONTENT_WIDTH - first_w]
        return [CONTENT_WIDTH / max(1, col_count)] * max(1, col_count)

    def _build_spec_table(
        self,
        raw_rows: List[List[str]],
        styles: Dict[str, ParagraphStyle],
        header: bool = True,
        palette: Optional[PdfPalette] = None,
    ) -> Table:
        """Builds a ReportLab Table adhering to common cell spacing with palette header/tints."""
        pal = palette or PDF_PALETTES["navy_saffron"]
        col_count = max(len(r) for r in raw_rows)
        norm_raw = [r + [""] * (col_count - len(r)) for r in raw_rows]
        data = [
            [
                Paragraph(_inline_md_to_rml(c), styles["cellb"] if (header and r_idx == 0) else styles["cell"])
                for c in row
            ]
            for r_idx, row in enumerate(norm_raw)
        ]
        widths = self._infer_table_col_widths(norm_raw, col_count)
        t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
        st: List[Any] = [
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("GRID", (0, 0), (-1, -1), 0.4, GRID),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ]
        if header:
            st.append(("BACKGROUND", (0, 0), (-1, 0), pal.primary))
            for r_idx in range(1, len(norm_raw)):
                if r_idx % 2 == 0:
                    st.append(("BACKGROUND", (0, r_idx), (-1, r_idx), pal.light))
        t.setStyle(TableStyle(st))
        return t

    def _markdown_to_flowables(
        self,
        markdown_content: str,
        styles: Dict[str, ParagraphStyle],
        palette: Optional[PdfPalette] = None,
    ) -> Tuple[List[Any], List[str]]:
        """Parses Markdown into styled ReportLab Flowables using the active palette."""
        pal = palette or PDF_PALETTES["navy_saffron"]
        lines = (markdown_content or "").splitlines()
        flowables: List[Any] = []
        major_headings: List[str] = []

        i = 0
        n = len(lines)
        seen_top_h1 = False
        in_sources_section = False

        while i < n:
            line = lines[i]
            stripped = line.strip()

            if not stripped:
                i += 1
                continue

            if stripped == "<!-- PAGE_BREAK -->":
                if flowables:
                    flowables.append(PageBreak())
                i += 1
                continue

            if stripped in ("---", "***", "___"):
                flowables.append(HRFlowable(width="100%", thickness=0.5, color=GRID, spaceBefore=4, spaceAfter=6))
                i += 1
                continue

            # Fenced code block or optional vector barchart block
            if stripped.startswith("```"):
                fence_lang = stripped[3:].strip().lower()
                raw_block_lines: List[str] = []
                i += 1
                while i < n and not lines[i].strip().startswith("```"):
                    raw_block_lines.append(lines[i])
                    i += 1
                i += 1  # consume closing ```

                if fence_lang == "barchart":
                    try:
                        cfg = json.loads("\n".join(raw_block_lines))
                        labels = [str(x) for x in cfg["labels"]]
                        values = [float(x) for x in cfg["values"]]
                        chart_title = str(cfg.get("title") or "Chart")
                        max_val = max(values) if values else 100.0
                        vmax = float(cfg.get("vmax") or max(10.0, max_val * 1.15))
                        step = float(cfg.get("step") or max(1.0, round(vmax / 5.0, 1)))
                        flowables.append(self.build_bar_chart(labels, values, chart_title, vmax, step, palette=pal))
                        continue
                    except Exception:
                        pass

                code_lines = [escape(_clean_pdf_text(ln)) for ln in raw_block_lines]
                code_text = "<br/>".join(code_lines) or "(empty)"
                code_p = Paragraph(code_text, styles["code"])
                box = Table([[code_p]], colWidths=[CONTENT_WIDTH])
                box.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, -1), pal.light),
                    ("LINEBEFORE", (0, 0), (0, -1), 2.5, pal.primary),
                    ("GRID", (0, 0), (-1, -1), 0.4, GRID),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 7),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ]))
                flowables.extend([box, Spacer(1, 6)])
                continue

            # Headings
            if stripped.startswith("#### "):
                in_sources_section = False
                flowables.append(Paragraph(_inline_md_to_rml(stripped[5:].strip()), styles["h3_sub"]))
                i += 1
                continue
            if stripped.startswith("### "):
                in_sources_section = False
                flowables.append(Paragraph(_inline_md_to_rml(stripped[4:].strip()), styles["h2"]))
                i += 1
                continue
            if stripped.startswith("## "):
                heading_text = stripped[3:].strip()
                in_sources_section = heading_text.lower() in ("sources", "references", "sources & references")
                if heading_text.lower() != "table of contents":
                    major_headings.append(heading_text)
                h_p = Paragraph(_inline_md_to_rml(heading_text), styles["h1"])
                h_p._erp_bookmark_title = _clean_pdf_text(heading_text)
                flowables.append(h_p)
                i += 1
                continue
            if stripped.startswith("# "):
                heading_text = stripped[2:].strip()
                if seen_top_h1:
                    in_sources_section = heading_text.lower() in ("sources", "references", "sources & references")
                    if heading_text.lower() != "table of contents":
                        major_headings.append(heading_text)
                    h_p = Paragraph(_inline_md_to_rml(heading_text), styles["h1"])
                    h_p._erp_bookmark_title = _clean_pdf_text(heading_text)
                    flowables.append(h_p)
                else:
                    # Skip duplicate top title since Cover Page already displays it cleanly
                    seen_top_h1 = True
                i += 1
                continue

            # Markdown Table
            if stripped.startswith("|") and "|" in stripped[1:]:
                table_lines: List[str] = []
                while i < n and lines[i].strip().startswith("|"):
                    table_lines.append(lines[i].strip())
                    i += 1
                raw_rows: List[List[str]] = []
                for row_line in table_lines:
                    cells = [c.strip() for c in row_line.strip("|").split("|")]
                    if all(re.fullmatch(r":?-{2,}:?", c or "") for c in cells):
                        continue
                    raw_rows.append(cells)
                if raw_rows:
                    tbl = self._build_spec_table(raw_rows, styles, header=True, palette=pal)
                    flowables.extend([tbl, Spacer(1, 6)])
                continue

            # Blockquote / Callout (active palette: primary / accent + light tint)
            if stripped.startswith(">"):
                quote_lines: List[str] = []
                while i < n and lines[i].strip().startswith(">"):
                    q_text = re.sub(r"^>\s*", "", lines[i].strip())
                    quote_lines.append(q_text)
                    i += 1
                joined = " ".join(quote_lines).strip()
                accent_color = pal.primary
                label_hex = pal.primary_hex
                badge_prefix = ""
                badge_match = re.match(r"^\[!(TIP|NOTE|IMPORTANT|WARNING|CAUTION|ANSWER)\]\s*(.*)$", joined, re.IGNORECASE)
                if badge_match:
                    kind = badge_match.group(1).upper()
                    joined = badge_match.group(2).strip()
                    if kind in ("TIP", "WARNING", "CAUTION"):
                        accent_color = pal.accent
                        label_hex = pal.accent_hex
                    badge_prefix = f'<font color="{label_hex}"><b>{kind}:</b></font> '
                callout_p = Paragraph(badge_prefix + _inline_md_to_rml(joined), styles["callout"])
                callout_tbl = Table([[callout_p]], colWidths=[CONTENT_WIDTH])
                callout_tbl.setStyle(TableStyle([
                    ("BACKGROUND", (0, 0), (-1, -1), pal.light),
                    ("LINEBEFORE", (0, 0), (0, -1), 3, accent_color),
                    ("GRID", (0, 0), (-1, -1), 0.4, GRID),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ]))
                flowables.extend([callout_tbl, Spacer(1, 6)])
                continue

            # Bullet list (Spec Section 6: Paragraph with bulletText="•", style bul)
            if re.match(r"^[-*]\s+", stripped):
                while i < n and re.match(r"^[-*]\s+", lines[i].strip()):
                    item_txt = re.sub(r"^[-*]\s+", "", lines[i].strip())
                    flowables.append(Paragraph(_inline_md_to_rml(item_txt), styles["bul"], bulletText="•"))
                    i += 1
                continue

            # Ordered list (same indent/spacing geometry as bullets)
            if re.match(r"^\d+\.\s+", stripped):
                while i < n and re.match(r"^\d+\.\s+", lines[i].strip()):
                    m_ord = re.match(r"^(\d+\.)\s+(.*)$", lines[i].strip())
                    if m_ord:
                        flowables.append(
                            Paragraph(_inline_md_to_rml(m_ord.group(2)), styles["bul"], bulletText=m_ord.group(1))
                        )
                    i += 1
                continue

            # Standard paragraph (accumulate consecutive non-special lines)
            para_parts = [stripped]
            i += 1
            while i < n:
                nxt = lines[i].strip()
                if (
                    not nxt
                    or nxt == "<!-- PAGE_BREAK -->"
                    or nxt in ("---", "***", "___")
                    or nxt.startswith(("#", ">", "|", "```"))
                    or re.match(r"^([-*]|\d+\.)\s+", nxt)
                ):
                    break
                para_parts.append(nxt)
                i += 1
            p_style = styles["small"] if in_sources_section else styles["body"]
            flowables.append(Paragraph(_inline_md_to_rml(" ".join(para_parts)), p_style))

        return flowables, major_headings

    def _build_body_pdf_bytes(
        self,
        title: str,
        flowables: List[Any],
        palette: Optional[PdfPalette] = None,
    ) -> Tuple[bytes, List[Tuple[str, int]]]:
        pal = palette or PDF_PALETTES["navy_saffron"]
        buf = io.BytesIO()
        clean_title = _clean_pdf_text(title or "TinyERP Copilot Report")
        doc = _BodyDocTemplate(
            buf,
            pagesize=A4,
            leftMargin=MARGIN,
            rightMargin=MARGIN,
            topMargin=TOP_MARGIN,
            bottomMargin=MARGIN,
            title=clean_title,
            author="TinyERP Copilot",
        )
        doc.addPageTemplates([
            PageTemplate(
                id="main",
                frames=[Frame(MARGIN, MARGIN, CONTENT_WIDTH, H - TOP_MARGIN - MARGIN, id="m")],
                onPage=self._draw_inner_page(clean_title, palette=pal),
            )
        ])
        content = flowables or [Paragraph("(No content)", _build_styles(pal)["body"])]
        doc.build(content)
        return buf.getvalue(), list(doc.section_bookmarks)

    def merge_pdfs_with_pypdf(
        self,
        pdf_byte_parts: List[bytes],
        title: str,
        bookmarks: Optional[List[Tuple[str, int]]] = None,
        append_pdf_paths: Optional[List[Path]] = None,
    ) -> Tuple[bytes, int]:
        """Merges PDF parts via pypdf, attaches section bookmarks & metadata, and returns (bytes, page_count)."""
        writer = PdfWriter()
        for raw_pdf in pdf_byte_parts:
            reader = PdfReader(io.BytesIO(raw_pdf))
            writer.append(reader)

        if append_pdf_paths:
            for extra_path in append_pdf_paths:
                if extra_path.exists() and extra_path.is_file():
                    writer.append(PdfReader(str(extra_path)))

        writer.add_metadata({
            "/Title": _clean_pdf_text(title or "TinyERP Copilot Report"),
            "/Author": "TinyERP Copilot",
            "/Creator": "ReportLab + pypdf",
        })

        total_pages = len(writer.pages)
        if bookmarks:
            for label, page_idx in bookmarks:
                if 0 <= page_idx < total_pages:
                    try:
                        writer.add_outline_item(label[:100], page_idx)
                    except Exception:
                        pass

        out_buf = io.BytesIO()
        writer.write(out_buf)
        return out_buf.getvalue(), total_pages

    def build_run_pdf(
        self,
        run_id: str,
        title: str,
        markdown_content: str,
        domain: str = "General",
        append_pdf_paths: Optional[List[Path]] = None,
        theme: Optional[str] = None,
        primary_color: Optional[str] = None,
        accent_color: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Generates a polished multi-page PDF preserving common typography & layout with selectable palettes."""
        target_path = self.get_run_pdf_path(run_id)
        self.output_dir.mkdir(parents=True, exist_ok=True)

        palette = resolve_pdf_palette(theme=theme, primary_color=primary_color, accent_color=accent_color)
        styles = _build_styles(palette)
        word_count = len((markdown_content or "").split())
        flowables, _major_headings = self._markdown_to_flowables(markdown_content, styles, palette=palette)

        cover_bytes = self._build_cover_pdf_bytes(
            title=title,
            domain=domain,
            styles=styles,
            palette=palette,
        )
        cover_page_count = len(PdfReader(io.BytesIO(cover_bytes)).pages)
        body_bytes, body_bookmarks = self._build_body_pdf_bytes(title=title, flowables=flowables, palette=palette)

        bookmarks: List[Tuple[str, int]] = [("Cover", 0)]
        for label, rel_page in body_bookmarks:
            bookmarks.append((label, cover_page_count + rel_page))

        merged_bytes, page_count = self.merge_pdfs_with_pypdf(
            pdf_byte_parts=[cover_bytes, body_bytes],
            title=title,
            bookmarks=bookmarks,
            append_pdf_paths=append_pdf_paths,
        )

        tmp_path = target_path.with_suffix(".pdf.tmp")
        tmp_path.write_bytes(merged_bytes)
        tmp_path.replace(target_path)

        size_bytes = len(merged_bytes)
        safe_title = re.sub(r"[^A-Za-z0-9_-]+", "_", (title or "TinyERP Copilot_Report").strip()).strip("_")[:50] or "TinyERP Copilot_Report"
        return {
            "run_id": run_id,
            "title": title,
            "filename": f"{safe_title}.pdf",
            "file_path": str(target_path),
            "page_count": page_count,
            "size_bytes": size_bytes,
            "size_kb": max(1, round(size_bytes / 1024)),
            "word_count": word_count,
            "theme": palette.name,
        }


pdf_builder = PDFBuilder()


