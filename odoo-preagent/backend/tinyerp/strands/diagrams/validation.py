"""Sanitize model SVG output into a safe static dialect shared by browsers and PDF engines."""

import re
from dataclasses import dataclass
from xml.etree import ElementTree as ET

from defusedxml import ElementTree as safe_xml
from defusedxml.common import DefusedXmlException

from tinyerp.core.media import scrub_secrets

NS = "http://www.w3.org/2000/svg"
GEOMETRY = {
    "svg": {"viewBox", "width", "height"},
    "g": set(),
    "rect": {"x", "y", "width", "height", "rx", "ry"},
    "circle": {"cx", "cy", "r"},
    "ellipse": {"cx", "cy", "rx", "ry"},
    "line": {"x1", "y1", "x2", "y2"},
    "polygon": {"points"},
    "polyline": {"points"},
    "path": {"d"},
    "text": {"x", "y", "dx", "dy", "font-size", "font-weight", "font-family", "text-anchor"},
    "tspan": {"x", "y", "dx", "dy", "font-size", "font-weight", "font-family", "text-anchor"},
}
CHOICES = {
    "text-anchor": {"start", "middle", "end"},
    "stroke-linejoin": {"miter", "round", "bevel"},
    "stroke-linecap": {"butt", "round", "square"},
    "fill-rule": {"nonzero", "evenodd"},
}
NAMED_COLORS = {
    "black", "white", "gray", "grey", "darkgray", "darkgrey", "lightgray", "lightgrey",
    "silver", "red", "darkred", "crimson", "coral", "orange", "gold", "yellow",
    "green", "darkgreen", "lightgreen", "lime", "olive", "teal", "cyan",
    "blue", "darkblue", "navy", "royalblue", "skyblue", "purple", "indigo",
    "pink", "brown", "saddlebrown", "tan", "beige", "wheat", "maroon", "transparent",
}
PAINT = {
    "fill",
    "stroke",
    "stroke-width",
    "stroke-dasharray",
    "stroke-linejoin",
    "stroke-linecap",
    "fill-rule",
    "opacity",
    "fill-opacity",
    "stroke-opacity",
}
SAFE_STYLE_PROPS = PAINT | {"font-size", "font-weight", "font-family", "text-anchor"}
IGNORED_TAGS = {"title", "desc", "metadata"}
FORBIDDEN_ATTR_NAMES = {"href", "xlink:href", "src", "action", "formaction", "xml:base"}
SAFE_NS_STRIP_ATTRS = {"{http://www.w3.org/XML/1998/namespace}space"}
POSITIONS = {"x", "y", "dx", "dy", "cx", "cy", "x1", "y1", "x2", "y2"}
FORBIDDEN_VALUE_RE = re.compile(r"url\s*\(|javascript:|vbscript:|data:|expression\s*\(|@import", re.I)
NUMBER = re.compile(r"(?:[0-9]{1,5}(?:\.[0-9]{1,6})?|\.[0-9]{1,6})")
SIGNED_NUMBER = re.compile(r"-?(?:[0-9]{1,5}(?:\.[0-9]{1,6})?|\.[0-9]{1,6})")
RGB_COLOR_RE = re.compile(
    r"rgba?\(\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})\s*,\s*([0-9]{1,3})"
    r"(?:\s*,\s*(0|1|0?\.[0-9]{1,4}))?\s*\)"
)
TRANSFORM_ITEM_RE = re.compile(
    r"(translate|rotate|scale)\(\s*(-?(?:[0-9]{1,5}(?:\.[0-9]{1,6})?|\.[0-9]{1,6})"
    r"(?:[\s,]+-?(?:[0-9]{1,5}(?:\.[0-9]{1,6})?|\.[0-9]{1,6})){0,2})\s*\)"
)
PATH_CMD_RE = re.compile(r"([MLHVCSQTAZmlhvcsqtaz])([^MLHVCSQTAZmlhvcsqtaz]*)")
PATH_ARITY = {"M": 2, "L": 2, "H": 1, "V": 1, "C": 6, "S": 4, "Q": 4, "T": 2, "A": 7, "Z": 0}


@dataclass(frozen=True)
class Diagram:
    svg: str
    width: int
    height: int


def _numbers(raw, limit=512, *, signed=False):
    tokens = [t for t in re.split(r"[\s,]+", raw.strip()) if t]
    pattern = SIGNED_NUMBER if signed else NUMBER
    if len(tokens) > limit or not all(pattern.fullmatch(t) for t in tokens):
        raise ValueError("Use short decimal numbers without units.")
    return [float(t) for t in tokens]


def _normalize_color(value: str) -> str | None:
    lowered = value.strip().lower()
    if lowered == "transparent":
        return "none"
    if lowered in NAMED_COLORS or re.fullmatch(r"none|#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})", lowered):
        return lowered
    rgb = RGB_COLOR_RE.fullmatch(lowered)
    if rgb:
        r, g, b = (min(255, int(rgb.group(i))) for i in (1, 2, 3))
        return f"#{r:02x}{g:02x}{b:02x}"
    return None


def _normalize_font_weight(value: str) -> str:
    low = value.strip().lower()
    if low in ("bold", "bolder", "600", "700", "800", "900"):
        return "bold"
    return "normal"


def _validate_transform(raw: str) -> str:
    cleaned = raw.strip()
    if not cleaned:
        return ""
    if FORBIDDEN_VALUE_RE.search(cleaned):
        raise ValueError("Unsupported transform value.")
    pos = 0
    parts = []
    for match in TRANSFORM_ITEM_RE.finditer(cleaned):
        if cleaned[pos:match.start()].strip(" ,"):
            raise ValueError(f"Unsupported transform '{cleaned}'. Use only translate, rotate, or scale.")
        fn, raw_args = match.group(1), match.group(2)
        nums = _numbers(raw_args, 3, signed=True)
        allowed_counts = {"translate": (1, 2), "rotate": (1, 3), "scale": (1, 2)}[fn]
        if len(nums) not in allowed_counts:
            raise ValueError(f"Invalid argument count in transform '{fn}'.")
        parts.append(f"{fn}({', '.join(f'{n:g}' for n in nums)})")
        pos = match.end()
    if not parts or cleaned[pos:].strip(" ,"):
        raise ValueError(f"Unsupported transform '{cleaned}'. Use only translate, rotate, or scale.")
    return " ".join(parts)


def _path(raw):
    cleaned = raw.strip()
    if len(cleaned) > 16000 or not cleaned or cleaned[0] not in ("M", "m"):
        raise ValueError("Begin each path with M or m and keep it under 16000 characters.")
    if not re.fullmatch(r"[MLHVCSQTAZmlhvcsqtaz0-9.,\s+\-]+", cleaned):
        raise ValueError("Path contains unsupported characters.")
    segments = PATH_CMD_RE.findall(cleaned)
    if not segments or len(segments) > 800:
        raise ValueError("Keep path between 1 and 800 segments.")
    total_tokens = 0
    for command, args in segments:
        coords = _numbers(args, 2000, signed=True) if args.strip() else []
        total_tokens += len(coords)
        if total_tokens > 2000:
            raise ValueError("Path has too many numeric coordinates.")
        arity = PATH_ARITY[command.upper()]
        if arity == 0:
            if coords:
                raise ValueError(f"Path command '{command}' does not accept coordinates.")
            continue
        if not coords or len(coords) % arity != 0:
            raise ValueError(f"Invalid coordinate count for path command '{command}'.")
        if command.upper() == "A":
            for i in range(0, len(coords), 7):
                rx, ry, _, large_arc, sweep = coords[i:i + 5]
                if rx < 0 or ry < 0 or large_arc not in (0, 1) or sweep not in (0, 1):
                    raise ValueError("Invalid parameters for path arc command 'A'.")
    return cleaned


def _display_attr_name(key: str) -> str:
    return key.replace("{http://www.w3.org/XML/1998/namespace}", "xml:").replace(
        "{http://www.w3.org/1999/xlink}", "xlink:"
    )


def _lift_safe_style(node, raw_style: str):
    if FORBIDDEN_VALUE_RE.search(raw_style):
        raise ValueError("Unsafe URL or expression in 'style' attribute.")
    for decl in raw_style.split(";"):
        if ":" not in decl:
            continue
        prop, val = (part.strip() for part in decl.split(":", 1))
        prop_low = prop.lower()
        if prop_low in SAFE_STYLE_PROPS and val and prop_low not in node.attrib:
            node.set(prop_low, val)


def _attributes(node):
    # Lift safe inline style declarations onto explicit attributes before dropping `style`.
    raw_style = node.attrib.pop("style", None)
    if raw_style is not None:
        _lift_safe_style(node, raw_style)

    allowed = GEOMETRY[node.tag] | PAINT | {"transform"}
    values = {}
    for key, value in list(node.attrib.items()):
        if key in SAFE_NS_STRIP_ATTRS:
            del node.attrib[key]
            continue
        display_key = _display_attr_name(key)
        low_key = display_key.lower()
        if low_key.startswith("on") or low_key in FORBIDDEN_ATTR_NAMES or ":" in key or "}" in key:
            raise ValueError(f"Forbidden attribute '{display_key}' on <{node.tag}>.")
        if FORBIDDEN_VALUE_RE.search(value):
            raise ValueError(f"Forbidden URL or expression in '{display_key}' on <{node.tag}>.")
        # Silently drop harmless cosmetic/metadata attributes outside the static subset.
        if key not in allowed:
            del node.attrib[key]
            continue
        if key == "transform":
            normalized = _validate_transform(value)
            if normalized:
                node.set(key, normalized)
            else:
                del node.attrib[key]
        elif key in {"fill", "stroke"}:
            color = _normalize_color(value)
            if color is None:
                del node.attrib[key]
            else:
                node.set(key, color)
        elif key == "font-family":
            node.set(key, "Helvetica")
        elif key == "font-weight":
            node.set(key, _normalize_font_weight(value))
        elif key in CHOICES:
            if value.strip() in CHOICES[key]:
                node.set(key, value.strip())
            else:
                del node.attrib[key]
        elif key == "d":
            node.set(key, _path(value))
        elif key == "points":
            points = _numbers(value, 2000, signed=True)
            if len(points) % 2 or len(points) < (6 if node.tag == "polygon" else 4):
                raise ValueError(f"Invalid points on <{node.tag}>.")
        elif key == "stroke-dasharray":
            if value.strip().lower() == "none":
                del node.attrib[key]
            else:
                try:
                    nums = _numbers(value, 16)
                    if not nums or min(nums) < 0.1:
                        del node.attrib[key]
                except ValueError:
                    del node.attrib[key]
        elif key != "viewBox":
            try:
                (number,) = _numbers(value.strip().removesuffix("px"), 1, signed=key in POSITIONS)
            except ValueError:
                del node.attrib[key]
                continue
            if key.endswith("opacity"):
                number = max(0.0, min(1.0, number))
                node.set(key, f"{number:g}")
            elif key == "stroke-width":
                number = max(0.0, min(60.0, number))
                node.set(key, f"{number:g}")
            else:
                node.set(key, f"{number:g}")
            values[key] = number
    return values


def _label(node, coords, height):
    if node.text is not None:
        node.text = scrub_secrets(node.text.strip()) if node.tag == "text" else scrub_secrets(node.text)
    if node.tag == "tspan" and node.tail is not None:
        node.tail = scrub_secrets(node.tail)
    if node.tag == "text":
        size = coords.get("font-size", 14.0)
        if size < 6:
            raise ValueError("Use readable font sizes (at least 6).")
        clamped = min(size, max(14.0, height / 2))
        node.set("font-size", f"{clamped:g}")
        node.set("font-family", "Helvetica")
    elif "font-size" in coords:
        if coords["font-size"] < 6:
            raise ValueError("Use readable font sizes (at least 6).")
        node.set("font-size", f"{min(coords['font-size'], max(14.0, height / 2)):g}")


def _bounds(node, coords):
    # Only enforce positive dimensions (browsers and PDF renderers clip edges to viewBox).
    if node.tag in {"circle", "ellipse"}:
        keys = ("r", "r") if node.tag == "circle" else ("rx", "ry")
        if min(coords.get(k, 0) for k in keys) <= 0:
            raise ValueError(f"<{node.tag}> needs a positive {' and '.join(dict.fromkeys(keys))}.")
    elif node.tag == "rect":
        if min(coords.get("width", 0), coords.get("height", 0)) <= 0:
            raise ValueError("<rect> needs a positive width and height.")
    elif node.tag in {"polygon", "polyline", "path"} and not (node.get("points") or node.get("d")):
        raise ValueError(f"Missing coordinates on <{node.tag}>.")


def _parse_viewbox(root) -> tuple[int, int]:
    raw_vb = (root.get("viewBox") or "").strip()
    if raw_vb:
        match = re.fullmatch(r"0(?:\.0+)? 0(?:\.0+)? ([0-9]{2,4}(?:\.[0-9]+)?) ([0-9]{2,4}(?:\.[0-9]+)?)", raw_vb)
        if not match:
            raise ValueError("Specify viewBox with origin 0 0 and positive width and height.")
        width, height = round(float(match.group(1))), round(float(match.group(2)))
    else:
        raw_w = (root.get("width") or "").strip().removesuffix("px")
        raw_h = (root.get("height") or "").strip().removesuffix("px")
        if not (NUMBER.fullmatch(raw_w) and NUMBER.fullmatch(raw_h)):
            raise ValueError("Specify viewBox with origin 0 0 and integer width and height.")
        width, height = round(float(raw_w)), round(float(raw_h))
    if not (320 <= min(width, height) and max(width, height) <= 2000 and 0.5 <= width / height <= 2):
        raise ValueError("Use a canvas between 320 and 2000 on each side and aspect ratio 0.5 to 2.")
    root.set("viewBox", f"0 0 {width} {height}")
    return width, height


def _extract_svg(raw: str) -> str:
    raw = raw.strip()
    if "<!doctype" in raw.lower() or "<!entity" in raw.lower():
        raise ValueError("Malformed XML. Return only SVG without declarations or entities.")
    fenced = re.search(r"```(?:svg|xml)?\s*(<svg[\s\S]*?</svg>)\s*```", raw, re.I)
    if fenced:
        return fenced.group(1).strip()
    start = raw.find("<svg")
    end = raw.rfind("</svg>")
    if start != -1 and end != -1 and end > start:
        return raw[start:end + len("</svg>")].strip()
    return raw


def validate_svg(raw: str) -> Diagram:
    if not raw or len(raw.encode("utf-8")) > 49152:
        raise ValueError("Return one complete SVG under 48 KiB.")
    raw = _extract_svg(raw)
    try:
        root = safe_xml.fromstring(raw, forbid_dtd=True)
    except (ET.ParseError, DefusedXmlException, LookupError) as exc:
        raise ValueError("Malformed XML. Return only SVG without declarations or entities.") from exc
    if root.tag not in ("svg", f"{{{NS}}}svg"):
        raise ValueError("Expected an SVG root.")
    width, height = _parse_viewbox(root)
    labels = 0
    shapes = 0
    stack = [(root, 0, "")]
    count = 0
    while stack:
        node, depth, parent_tag = stack.pop()
        count += 1
        if depth > 8 or count > 400:
            raise ValueError("Simplify to at most 400 elements and 8 nesting levels.")
        node.tag = node.tag.removeprefix(f"{{{NS}}}")
        # Drop non-visual metadata tags safely before processing children.
        for child in list(node):
            if child.tag.removeprefix(f"{{{NS}}}") in IGNORED_TAGS:
                node.remove(child)
        if node.tag not in GEOMETRY or (depth and node.tag == "svg"):
            raise ValueError(f"Unsupported element <{node.tag}>. Use only basic static SVG shapes, groups and text.")
        if node.tag == "tspan" and parent_tag not in {"text", "tspan"}:
            raise ValueError("Use <tspan> only inside <text>.")
        if len(node) and node.tag not in {"g", "svg", "text", "tspan"}:
            raise ValueError(f"Only groups may contain shapes (found child inside <{node.tag}>).")
        if node.tag not in {"text", "tspan"} and ((node.tail or "").strip() or (node.text or "").strip()):
            raise ValueError(f"Put all labels in text elements (found text inside <{node.tag}>).")
        coords = _attributes(node)
        if node.tag in {"text", "tspan"}:
            _label(node, coords, height)
            if node.tag == "text":
                labels += 1
        elif node.tag not in {"g", "svg"}:
            _bounds(node, coords)
            shapes += 1
        stack.extend((child, depth + 1, node.tag) for child in reversed(node))
    if not shapes or (shapes == 1 and not labels and any(el.tag == "rect" for el in root)):
        raise ValueError("Include diagram geometry beyond a blank canvas.")
    root.set("width", str(width))
    root.set("height", str(height))
    root.set("xmlns", NS)
    svg = ET.tostring(root, encoding="unicode")
    if len(svg.encode("utf-8")) > 49152:
        raise ValueError("Simplify the drawing to stay within 48 KiB after serialization.")
    return Diagram(svg, width, height)
