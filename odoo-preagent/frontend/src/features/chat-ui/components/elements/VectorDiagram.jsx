import React, { useMemo, useRef, useState } from "react";
import { Download, Maximize2, Minus, Plus, X } from "lucide-react";

const namespace = "http://www.w3.org/2000/svg";
const tags = new Set("svg g rect line circle ellipse polyline polygon path text tspan".split(" "));
const attributes = new Set((
  "viewBox x y dx dy width height cx cy rx ry r x1 y1 x2 y2 points d fill stroke stroke-width " +
  "stroke-linecap stroke-linejoin stroke-dasharray fill-rule opacity fill-opacity stroke-opacity " +
  "font-family font-weight font-size text-anchor transform"
).split(" "));
const forbiddenValue = /url\s*\(|javascript:|vbscript:|data:|expression\s*\(|@import/i;
const safeValue = /^[a-zA-Z0-9.,#\s-]+$/;
const safeColor = /^(?:none|[a-z]+|#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\(\s*[0-9]{1,3}\s*,\s*[0-9]{1,3}\s*,\s*[0-9]{1,3}(?:\s*,\s*(?:0|1|0?\.[0-9]{1,4}))?\s*\))$/i;
const transformItem = /(translate|rotate|scale)\(\s*(-?(?:[0-9]{1,5}(?:\.[0-9]{1,6})?|\.[0-9]{1,6})(?:[\s,]+-?(?:[0-9]{1,5}(?:\.[0-9]{1,6})?|\.[0-9]{1,6})){0,2})\s*\)/g;

function isSafeTransform(value) {
  const cleaned = value.trim();
  if (!cleaned || forbiddenValue.test(cleaned)) return false;
  let pos = 0;
  let count = 0;
  for (const match of cleaned.matchAll(transformItem)) {
    if (cleaned.slice(pos, match.index).replace(/[\s,]+/g, "")) return false;
    const args = match[2].trim().split(/[\s,]+/).filter(Boolean);
    const [min, max] = match[1] === "rotate" ? [1, 3] : [1, 2];
    if (args.length < min || args.length > max) return false;
    pos = match.index + match[0].length;
    count += 1;
  }
  return count > 0 && !cleaned.slice(pos).replace(/[\s,]+/g, "");
}

function isSafeAttrValue(name, value) {
  if (forbiddenValue.test(value)) return false;
  if (name === "transform") return isSafeTransform(value);
  if (name === "fill" || name === "stroke") return safeColor.test(value.trim());
  return safeValue.test(value);
}

// Recheck persisted tool payloads before offering a standalone file. Keep XML out of the page DOM.
function diagramUrl(svg) {
  if (typeof svg !== "string" || svg.length > 65536 || /<!|<\?/.test(svg) || typeof DOMParser === "undefined") {
    return null;
  }
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = doc.documentElement;
  if (root.tagName !== "svg" || root.getAttribute("xmlns") !== namespace) return null;
  const elements = doc.querySelectorAll("*");
  if (elements.length > 400) return null;
  for (const el of elements) {
    if (el.namespaceURI !== namespace || !tags.has(el.tagName)) return null;
    if (el.tagName === "tspan" && !["text", "tspan"].includes(el.parentElement?.tagName)) return null;
    for (const { name, value } of el.attributes) {
      if (el === root && name === "xmlns") continue;
      if (!attributes.has(name) || !isSafeAttrValue(name, value)) return null;
    }
  }
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

const control = "inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg text-primary dark:text-cyan-400 hover:bg-muted/40 dark:hover:bg-cyan-400/10 focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40";

export function VectorDiagram({ svg, title }) {
  const url = useMemo(() => diagramUrl(svg), [svg]);
  const dialog = useRef(null);
  const [zoom, setZoom] = useState(1);
  const label = typeof title === "string" && title.trim() ? title.slice(0, 120) : "Vector diagram";
  const filename = label.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
  if (!url) {
    return <p role="status" className="text-rose-700 dark:text-rose-400">Diagram unavailable.</p>;
  }
  const download = (
    <a className={control + " px-2 text-sm font-medium"} href={url} download={(filename || "diagram") + ".svg"}
      aria-label="Download SVG">
      <Download size={16} aria-hidden="true" /> SVG
    </a>
  );

  return (
    <figure className="my-4 min-w-0 overflow-hidden rounded-xl border border-sky-border bg-card dark:scheme-dark dark:[--color-card:Canvas]">
      <figcaption className="flex items-center gap-1 border-b border-sky-border px-3 py-1">
        <span className="min-w-0 flex-1 break-words font-semibold text-primary dark:text-emerald-400">
          {label}
        </span>
        {download}
        <button type="button" aria-label="Expand diagram" className={control} onClick={() => dialog.current.showModal()}>
          <Maximize2 size={17} />
        </button>
      </figcaption>
      <button type="button" className="block w-full cursor-zoom-in p-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        aria-label={"Enlarge " + label} onClick={() => dialog.current.showModal()}>
        <img src={url} alt={label} className="mx-auto max-h-[32rem] w-full object-contain" />
      </button>
      <dialog ref={dialog} aria-label={label} onClose={() => setZoom(1)}
        className="m-auto w-[95vw] max-w-6xl overflow-hidden rounded-xl border border-sky-border bg-card p-0 backdrop:backdrop-blur-sm">
        <div className="flex items-center justify-end gap-1 border-b border-sky-border p-1">
          <button type="button" className={control} aria-label="Zoom out" disabled={zoom <= 1}
            onClick={() => setZoom(zoom - 0.5)}><Minus size={17} /></button>
          <span className="min-w-12 text-center text-sm text-primary dark:text-amber-400">{zoom * 100}%</span>
          <button type="button" className={control} aria-label="Zoom in" disabled={zoom >= 4}
            onClick={() => setZoom(zoom + 0.5)}><Plus size={17} /></button>
          {download}
          <button type="button" className={control} aria-label="Close diagram"
            onClick={() => dialog.current.close()}><X size={18} /></button>
        </div>
        <div className="max-h-[75dvh] overflow-auto">
          <img src={url} alt={label} className="mx-auto block max-w-none object-contain"
            style={{ width: zoom * 100 + "%", maxHeight: zoom * 75 + "dvh" }} />
        </div>
      </dialog>
    </figure>
  );
}
