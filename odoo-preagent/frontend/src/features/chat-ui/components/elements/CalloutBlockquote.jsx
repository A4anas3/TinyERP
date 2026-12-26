import React, { memo } from "react";
import {
  Lightbulb,
  AlertTriangle,
  Info,
  ShieldAlert,
  FileText,
  AlertOctagon,
} from "lucide-react";
import { cn } from "../../lib/utils";

// Helper to extract plain text string from React children (recursively)
function extractRawText(node) {
  if (!node) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractRawText).join("");
  if (node && node.props && node.props.children) {
    return extractRawText(node.props.children);
  }
  return "";
}

// Strip the callout marker from text
function stripMarker(text, type) {
  if (typeof text !== "string") return text;
  // Match [!TYPE] with optional leading spaces or newlines
  return text.replace(new RegExp(`^\\s*\\[!${type}\\]\\s*`, "i"), "");
}

// Recursively remove the marker from the first child text occurrence
function removeMarkerFromChildren(node, type) {
  if (!node) return node;
  if (typeof node === "string") {
    return stripMarker(node, type);
  }
  if (typeof node === "number") return node;
  if (Array.isArray(node)) {
    let stripped = false;
    return node.map((child) => {
      if (!stripped) {
        const raw = extractRawText(child);
        if (new RegExp(`\\[!${type}\\]`, "i").test(raw)) {
          stripped = true;
          return removeMarkerFromChildren(child, type);
        }
      }
      return child;
    });
  }
  if (React.isValidElement(node) && node.props) {
    return React.cloneElement(node, {
      ...node.props,
      children: removeMarkerFromChildren(node.props.children, type),
    });
  }
  return node;
}

const CALLOUT_CONFIGS = {
  TIP: {
    label: "OFFICER TIP",
    icon: Lightbulb,
    containerClass:
      "border-l-4 border-emerald-500 bg-emerald-500/10 dark:bg-emerald-950/25 border-emerald-500/60 shadow-2xs",
    badgeClass: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/20 border-emerald-500/40",
    textClass: "text-emerald-950 dark:text-emerald-200 font-medium",
  },
  WARNING: {
    label: "CRITICAL WARNING",
    icon: AlertTriangle,
    containerClass:
      "border-l-4 border-amber-500 bg-amber-500/10 dark:bg-amber-950/25 border-amber-500/60 shadow-2xs",
    badgeClass: "text-amber-800 dark:text-amber-400 bg-amber-500/20 border-amber-500/40",
    textClass: "text-amber-950 dark:text-amber-200 font-medium",
  },
  IMPORTANT: {
    label: "IMPORTANT DIRECTIVE",
    icon: AlertOctagon,
    containerClass:
      "border-l-4 border-cyan-500 bg-cyan-500/10 dark:bg-cyan-950/25 border-cyan-500/60 shadow-2xs",
    badgeClass: "text-cyan-800 dark:text-cyan-400 bg-cyan-500/20 border-cyan-500/40",
    textClass: "text-cyan-950 dark:text-cyan-200 font-medium",
  },
  NOTE: {
    label: "ASSESSMENT NOTE",
    icon: Info,
    containerClass:
      "border-l-4 border-sky-500 bg-sky-500/10 dark:bg-sky-950/25 border-sky-500/60 shadow-2xs",
    badgeClass: "text-sky-800 dark:text-sky-400 bg-sky-500/20 border-sky-500/40",
    textClass: "text-sky-950 dark:text-sky-200 font-medium",
  },
  CAUTION: {
    label: "SCREEN-OUT HAZARD",
    icon: ShieldAlert,
    containerClass:
      "border-l-4 border-rose-500 bg-rose-500/10 dark:bg-rose-950/25 border-rose-500/60 shadow-2xs",
    badgeClass: "text-rose-800 dark:text-rose-400 bg-rose-500/20 border-rose-500/40",
    textClass: "text-rose-950 dark:text-rose-200 font-medium",
  },
};

export const CalloutBlockquote = memo(function CalloutBlockquote({
  children,
  className,
  ...props
}) {
  const rawText = extractRawText(children).trim();

  // Match GitHub alerts [!TIP], [!NOTE], [!WARNING], [!IMPORTANT], [!CAUTION], or [!DANGER]
  const match = rawText.match(
    /^\[!(TIP|WARNING|IMPORTANT|NOTE|CAUTION|DANGER)\]/i
  );

  if (match) {
    let type = match[1].toUpperCase();
    if (type === "DANGER") type = "CAUTION";
    const config = CALLOUT_CONFIGS[type] || CALLOUT_CONFIGS.NOTE;
    const IconComponent = config.icon;

    // Clean marker from the rendered children
    const cleanedChildren = removeMarkerFromChildren(children, type);

    return (
      <div
        className={cn(
          "rounded-r-xl rounded-l-xs p-3.5 my-3.5 border transition-all select-text",
          config.containerClass,
          className
        )}
        {...props}
      >
        <div className="flex items-center gap-2 mb-2 select-none">
          <div
            className={cn(
              "flex items-center justify-center py-0.5 px-2 rounded-md border text-xs font-semibold tracking-wider",
              config.badgeClass
            )}
          >
            <IconComponent className="w-3.5 h-3.5 mr-1.5 shrink-0" />
            <span className="text-[11px] font-mono uppercase tracking-wide">
              {config.label}
            </span>
          </div>
        </div>
        <div
          className={cn(
            "text-xs md:text-sm leading-relaxed",
            config.textClass
          )}
        >
          {cleanedChildren}
        </div>
      </div>
    );
  }

  // Fallback: standard styled military quote
  return (
    <blockquote
      className={cn(
        "border-l-3 border-emerald-500/70 bg-muted/30 rounded-r-xl py-2 px-3.5 my-3 italic text-foreground/90 text-xs md:text-sm select-text",
        className
      )}
      {...props}
    >
      {children}
    </blockquote>
  );
});

export default CalloutBlockquote;
