"""Strands-only PDF adapters for server-issued diagram markers, never raw Markdown SVG."""

import base64
import io
import re
from uuid import uuid4

from reportlab.platypus import Paragraph
from svglib.svglib import svg2rlg

from tinyerp.core.pdf.pdf_builder import CONTENT_WIDTH, PDFBuilder
from tinyerp.core.pdf.run_workspace import RunWorkspace
from tinyerp.core.pdf.weasyprint_builder import WeasyPrintPDFBuilder
from tinyerp.strands.diagrams.validation import Diagram

_MARKER = re.compile(r"\[\[diagram:svg_[a-f0-9]{12}\]\]")


def _place(markdown: str, drawings: dict[str, Diagram]):
    """Create single-use paragraph tokens so both base parsers keep their document state."""
    pending = dict(drawings)
    placed = {}

    def insert(marker):
        diagram = pending.pop(marker, None)
        if diagram is None:
            return ""
        token = "SvgFigure" + uuid4().hex
        placed[token] = diagram
        return f"\n\n{token}\n\n"

    content = _MARKER.sub(lambda m: insert(m.group()), markdown)
    # A model sometimes forgets the placement marker in a long, multi-part draft.
    for marker in list(pending):
        content += insert(marker)
    return content, placed


def _drawing(diagram):
    drawing = svg2rlg(io.BytesIO(diagram.svg.encode("utf-8")))
    if drawing is None or not drawing.contents:
        raise ValueError("Cannot render SVG in ReportLab.")
    scale = min((CONTENT_WIDTH - 16) / drawing.width, 460 / drawing.height)
    drawing.scale(scale, scale)
    drawing.width *= scale
    drawing.height *= scale
    drawing.hAlign = "CENTER"
    return drawing


class DiagramPDFBuilder(PDFBuilder):
    def __init__(self, output_dir, drawings):
        super().__init__(output_dir)
        self.drawings = drawings

    def _markdown_to_flowables(self, markdown_content, styles, palette=None):
        content, placed = _place(markdown_content, self.drawings)
        flowables, headings = super()._markdown_to_flowables(content, styles, palette)
        for index, item in enumerate(flowables):
            if isinstance(item, Paragraph) and item.text in placed:
                flowables[index] = _drawing(placed.pop(item.text))
        if placed:
            raise ValueError("Place diagram markers on separate lines outside code blocks.")
        return flowables, headings


class DiagramWeasyBuilder(WeasyPrintPDFBuilder):
    def __init__(self, output_dir, drawings):
        super().__init__(output_dir)
        self.drawings = drawings

    def markdown_to_html(self, title, markdown_content, mode="packed", **kwargs):
        content, placed = _place(markdown_content, self.drawings)
        document = super().markdown_to_html(title, content, mode, **kwargs)
        for token, diagram in placed.items():
            paragraph = f"<p>{token}</p>"
            if document.count(paragraph) != 1:
                raise ValueError("Place diagram markers on separate lines outside code blocks.")
            encoded = base64.b64encode(diagram.svg.encode("utf-8")).decode("ascii")
            image = (
                '<img alt="Diagram" style="display:block;margin:3mm auto;width:100%;'
                'height:auto;max-height:145mm;object-fit:contain;break-inside:avoid" '
                f'src="data:image/svg+xml;base64,{encoded}">'
            )
            document = document.replace(paragraph, image)
        return document


class DiagramWorkspace(RunWorkspace):
    def __init__(self, *, diagrams, **kwargs):
        super().__init__(**kwargs)
        self.diagrams = diagrams

    async def create_pdf(self, **kwargs):
        # Serialize compilation with in-flight generation in the same run only.
        async with self.diagrams.lock:
            if self.diagrams.drawings:
                drawings = dict(self.diagrams.drawings)
                self.reportlab_builder = DiagramPDFBuilder(self.reportlab_builder.output_dir, drawings)
                if self.weasyprint_builder:
                    self.weasyprint_builder = DiagramWeasyBuilder(
                        self.weasyprint_builder.output_dir, drawings
                    )
            return await super().create_pdf(**kwargs)
