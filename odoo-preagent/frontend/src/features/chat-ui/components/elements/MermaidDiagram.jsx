import React, { memo, useEffect, useRef, useState, useId } from "react";
import mermaid from "mermaid";
import {
  Maximize2,
  Minimize2,
  Copy,
  Check,
  ZoomIn,
  ZoomOut,
  GitGraph,
  AlertTriangle,
} from "lucide-react";
import { cn } from "../../lib/utils";

const MERMAID_CONFIG = {
  startOnLoad: false,
  theme: "base",
  darkMode: false,
  look: "classic",
  securityLevel: "loose",
  suppressErrorRendering: true,
  fontFamily: "Inter, system-ui, -apple-system, sans-serif",
  fontSize: 15,
  htmlLabels: true,
  themeVariables: {
    background: "#ffffff",
    primaryColor: "#e0f2fe",
    primaryTextColor: "#0c4a6e",
    primaryBorderColor: "#7dd3fc",
    secondaryColor: "#f0f9ff",
    secondaryTextColor: "#0c4a6e",
    secondaryBorderColor: "#bae6fd",
    tertiaryColor: "#f8fafc",
    tertiaryTextColor: "#0f172a",
    tertiaryBorderColor: "#cbd5e1",
    mainBkg: "#e0f2fe",
    nodeBkg: "#e0f2fe",
    nodeBorder: "#7dd3fc",
    nodeTextColor: "#0c4a6e",
    textColor: "#0f172a",
    lineColor: "#64748b",
    arrowheadColor: "#64748b",
    defaultLinkColor: "#64748b",
    clusterBkg: "#f8fafc",
    clusterBorder: "#cbd5e1",
    edgeLabelBackground: "#ffffff",
    fontFamily: "Inter, system-ui, -apple-system, sans-serif",
    fontSize: "15px",
    radius: 14,
    strokeWidth: 1.5,
    useGradient: false,
    dropShadow: "none",
  },
  flowchart: {
    theme: "base",
    look: "classic",
    useMaxWidth: true,
    htmlLabels: true,
    curve: "basis",
    nodeSpacing: 56,
    rankSpacing: 68,
    padding: 20,
    diagramPadding: 16,
    wrappingWidth: 260,
    minNodeWidth: 160,
  },
  themeCSS: `
    .node rect,
    .node .label-container {
      rx: 14px;
      ry: 14px;
      stroke-width: 1.5px;
    }
    .node .label,
    .nodeLabel {
      font-weight: 500;
      line-height: 1.45;
    }
    .cluster rect {
      rx: 16px;
      ry: 16px;
      stroke-width: 1.25px;
    }
    .edgePath .path,
    .flowchart-link {
      stroke-width: 1.75px;
    }
  `,
};

// Initialize mermaid once with light ChatGPT-style defaults
try {
  mermaid.initialize(MERMAID_CONFIG);
} catch {
  // Ignore SSR/non-DOM initialization errors
}

export const MermaidDiagram = memo(function MermaidDiagram({
  code = "",
  title,
  className,
}) {
  const cleanCode = (code || "").trim();
  const containerRef = useRef(null);
  const renderCountRef = useRef(0);
  const [svgContent, setSvgContent] = useState("");
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [scale, setScale] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const rawId = useId();
  const baseIdRef = useRef(`mermaid-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`);

  useEffect(() => {
    let isMounted = true;
    if (!cleanCode) {
      setSvgContent("");
      setError(null);
      return;
    }

    renderCountRef.current += 1;
    const renderId = `${baseIdRef.current}-${renderCountRef.current}`;

    try {
      mermaid.initialize(MERMAID_CONFIG);

      mermaid
        .render(renderId, cleanCode)
        .then(({ svg }) => {
          if (isMounted) {
            setSvgContent(svg);
            setError(null);
          }
        })
        .catch((err) => {
          if (isMounted) {
            // Suppress error during live streaming incomplete tokens
            setError(err?.message || "Invalid diagram syntax");
          }
        });
    } catch (err) {
      if (isMounted) {
        setError(err?.message || "Render error");
      }
    }

    return () => {
      isMounted = false;
    };
  }, [cleanCode]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setIsFullscreen(false);
        setScale(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);

  const handleCopy = () => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(cleanCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleZoomIn = () => setScale((s) => Math.min(s + 0.2, 2.5));
  const handleZoomOut = () => setScale((s) => Math.max(s - 0.2, 0.4));
  const handleResetZoom = () => setScale(1);

  const handleToggleFullscreen = () => {
    setIsFullscreen((prev) => {
      if (prev) setScale(1);
      return !prev;
    });
  };

  if (!cleanCode) return null;

  const copyButton = (
    <button
      type="button"
      onClick={handleCopy}
      className="p-1.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer"
      title="Copy Mermaid Code"
      aria-label="Copy Mermaid Code"
    >
      {copied ? (
        <Check size={13} className="text-emerald-600" />
      ) : (
        <Copy size={13} />
      )}
    </button>
  );

  const fullscreenButton = (
    <button
      type="button"
      onClick={handleToggleFullscreen}
      className="p-1.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer"
      title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
      aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
    >
      {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
    </button>
  );

  const renderGraphicBody = () => {
    if (svgContent && !error) {
      if (isFullscreen) {
        return (
          <div
            ref={containerRef}
            className="origin-center"
            style={{ transform: `scale(${scale})` }}
            dangerouslySetInnerHTML={{ __html: svgContent }}
          />
        );
      }

      return (
        <div
          ref={containerRef}
          className="w-full [&_svg]:block [&_svg]:mx-auto [&_svg]:max-w-full [&_svg]:h-auto"
          dangerouslySetInnerHTML={{ __html: svgContent }}
        />
      );
    }

    if (error) {
      return (
        <div className="w-full text-left font-mono text-xs text-muted-foreground p-3 rounded-lg bg-muted/30 border border-sky-border/40">
          <div className="flex items-center gap-1.5 mb-2 text-amber-600 font-sans text-xs">
            <AlertTriangle size={14} />
            <span>Diagram Rendering in Progress / Raw Code:</span>
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap text-[11px] select-text">
            {cleanCode}
          </pre>
        </div>
      );
    }

    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground py-6 font-mono">
        <GitGraph className="w-4 h-4 text-sky-600" />
        <span>Rendering graphical presentation...</span>
      </div>
    );
  };

  return (
    <div
      className={cn(
        "mermaid-wrapper select-text",
        isFullscreen
          ? "fixed inset-4 z-50 my-0 flex flex-col rounded-xl border border-sky-border bg-white shadow-2xl overflow-hidden"
          : "my-4 w-full",
        className
      )}
    >
      {/* Toolbar: Boxed header bar only in Fullscreen; minimal unobtrusive row in normal Graphic view */}
      {isFullscreen ? (
        <div className="flex items-center justify-between px-3.5 py-2 border-b border-sky-border/60 bg-muted/40 text-xs select-none gap-2">
          <div className="flex items-center gap-2 text-sky-700 font-medium min-w-0">
            <GitGraph className="w-3.5 h-3.5 shrink-0" />
            <span className="font-mono text-[11px] tracking-wide uppercase font-semibold truncate">
              {title || "Process Flowchart"}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Zoom controls (only active in Fullscreen Graphical mode) */}
            <button
              type="button"
              onClick={handleZoomOut}
              className="p-1 rounded-md hover:bg-muted/70 text-muted-foreground hover:text-foreground cursor-pointer"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <ZoomOut size={13} />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              className="px-1.5 py-0.5 rounded-md hover:bg-muted/70 font-mono text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
              title="Reset Zoom"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              className="p-1 rounded-md hover:bg-muted/70 text-muted-foreground hover:text-foreground cursor-pointer"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <ZoomIn size={13} />
            </button>
            <span className="w-px h-3 bg-sky-border/60 mx-0.5" />

            {copyButton}
            {fullscreenButton}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-1.5 mb-2 select-none">
          {title && (
            <span className="mr-auto text-xs font-medium text-slate-600 truncate">
              {title}
            </span>
          )}
          {copyButton}
          {fullscreenButton}
        </div>
      )}

      {/* Diagram Body */}
      {isFullscreen ? (
        <div
          className="mermaid-canvas relative w-full flex-1 overflow-auto p-8 flex items-center justify-center"
          style={{ touchAction: "pan-x pan-y" }}
        >
          {renderGraphicBody()}
        </div>
      ) : (
        <div className="mermaid-canvas w-full">{renderGraphicBody()}</div>
      )}
    </div>
  );
});

export default MermaidDiagram;
