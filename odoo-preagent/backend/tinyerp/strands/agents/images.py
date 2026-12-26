"""Validated image attachments for native Strands content blocks."""

import base64
from io import BytesIO
from typing import NamedTuple

from PIL import Image

from tinyerp.core.media import validate_and_sanitize_photos


class PreparedImages(NamedTuple):
    references: list[str]
    blocks: list[dict]


def prepare_images(images) -> PreparedImages:
    validated = validate_and_sanitize_photos(images) if images else []
    blocks = []
    for image in validated:
        header, sep, encoded = image.partition(",")
        if not sep or not header.startswith("data:") or ";base64" not in header:
            raise ValueError("Attach an image file or base64 image to use Strands.")
        try:
            data = base64.b64decode(encoded, validate=True)
            with Image.open(BytesIO(data), formats=["JPEG", "PNG", "GIF", "WEBP"]) as source:
                fmt = source.format.lower()
                source.verify()
        except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
            raise ValueError("Upload a valid JPEG, PNG, GIF or WebP image.") from exc
        blocks.append({"image": {"format": fmt, "source": {"bytes": data}}})
    return PreparedImages(validated, blocks)


def with_images(prompt, blocks):
    return [{"text": prompt}, *blocks] if blocks else prompt
