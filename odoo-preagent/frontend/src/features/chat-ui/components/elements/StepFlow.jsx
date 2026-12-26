import React, { memo, useMemo } from "react";
import {
  Key,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  AlertTriangle,
  Package,
  Box,
  Target,
  Compass,
  Crosshair,
  CheckCircle2,
  Users,
  User,
  Phone,
  Clock,
  Zap,
  Flame,
  Truck,
  Car,
  MapPin,
  Radio,
  Award,
  Lightbulb,
  Info,
  FileText,
  BookOpen,
  Activity,
  Stethoscope,
  Wrench,
  Settings,
  Terminal,
  Code,
  ArrowDown,
} from "lucide-react";
import { cn } from "../../lib/utils";

const ICON_MAP = {
  key: Key,
  lock: Lock,
  shield: Shield,
  "shield-alert": ShieldAlert,
  "shield-check": ShieldCheck,
  "shield-off": ShieldOff,
  alert: AlertTriangle,
  "alert-triangle": AlertTriangle,
  warning: AlertTriangle,
  danger: AlertTriangle,
  package: Package,
  box: Box,
  target: Target,
  compass: Compass,
  crosshair: Crosshair,
  check: CheckCircle2,
  "check-circle": CheckCircle2,
  success: CheckCircle2,
  users: Users,
  team: Users,
  user: User,
  phone: Phone,
  clock: Clock,
  time: Clock,
  zap: Zap,
  flame: Flame,
  fire: Flame,
  truck: Truck,
  car: Car,
  map: MapPin,
  pin: MapPin,
  radio: Radio,
  award: Award,
  lightbulb: Lightbulb,
  idea: Lightbulb,
  info: Info,
  file: FileText,
  book: BookOpen,
  activity: Activity,
  stethoscope: Stethoscope,
  wrench: Wrench,
  settings: Settings,
  terminal: Terminal,
  code: Code,
};

// Robust multi-format parser for steps code block
function parseSteps(codeString = "") {
  const clean = codeString.trim();
  if (!clean) return [];

  // 1. Try JSON
  if (clean.startsWith("[") && clean.endsWith("]")) {
    try {
      const parsed = JSON.parse(clean);
      if (Array.isArray(parsed)) {
        return parsed.map((item, idx) => ({
          step: item.step || idx + 1,
          icon: item.icon || "compass",
          title: item.title || `Step ${idx + 1}`,
          desc: item.desc || item.description || item.content || "",
          type: item.type || "default",
        }));
      }
    } catch {
      // Fall through to text parsing
    }
  }

  // 2. Try YAML-like list (- icon: ...\n  title: ...\n  desc: ...)
  if (clean.includes("- icon:") || clean.includes("- title:") || clean.startsWith("- ")) {
    const rawItems = clean.split(/\n(?=-\s)/g);
    const steps = [];

    rawItems.forEach((raw, idx) => {
      const lines = raw.split("\n");
      let icon = "";
      let title = "";
      let desc = "";
      let type = "default";

      lines.forEach((line) => {
        const l = line.trim().replace(/^-\s*/, "");
        if (/^icon\s*:\s*/i.test(l)) {
          icon = l.replace(/^icon\s*:\s*/i, "").trim().replace(/['"]/g, "");
        } else if (/^title\s*:\s*/i.test(l)) {
          title = l.replace(/^title\s*:\s*/i, "").trim().replace(/['"]/g, "");
        } else if (/^desc(ription)?\s*:\s*/i.test(l)) {
          desc = l.replace(/^desc(ription)?\s*:\s*/i, "").trim().replace(/['"]/g, "");
        } else if (/^type\s*:\s*/i.test(l)) {
          type = l.replace(/^type\s*:\s*/i, "").trim().toLowerCase().replace(/['"]/g, "");
        } else if (!title && l && !l.includes(":")) {
          title = l;
        } else if (title && !desc && l && !l.includes(":")) {
          desc = l;
        }
      });

      if (title || desc) {
        steps.push({
          step: idx + 1,
          icon: icon || "compass",
          title: title || `Step ${idx + 1}`,
          desc: desc,
          type: type || "default",
        });
      }
    });

    if (steps.length > 0) return steps;
  }

  // 3. Fallback: Parse Markdown numbered list (1. [icon] Title\nDescription)
  const blocks = clean.split(/\n\s*(?:↓|->|-->)?\s*\n/g);
  const steps = [];

  blocks.forEach((block, idx) => {
    const lines = block.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return;

    let icon = "compass";
    let type = "default";
    let firstLine = lines[0].replace(/^[-*•]\s*/, "");

    // Extract [icon] or [type:icon]
    const iconMatch = firstLine.match(/\[([a-zA-Z0-9_\-:]+)\]/);
    if (iconMatch) {
      const tagContent = iconMatch[1].toLowerCase();
      if (tagContent.includes(":")) {
        const [tagType, tagIcon] = tagContent.split(":");
        type = tagType;
        icon = tagIcon;
      } else if (["danger", "warning", "success", "alert"].includes(tagContent)) {
        type = tagContent;
        icon = tagContent === "success" ? "check" : tagContent === "warning" ? "alert" : "shield-alert";
      } else {
        icon = tagContent;
      }
      firstLine = firstLine.replace(iconMatch[0], "").trim();
    }

    if (
      firstLine.toLowerCase().includes("danger") ||
      firstLine.toLowerCase().includes("malware") ||
      firstLine.toLowerCase().includes("critical")
    ) {
      type = "danger";
    }

    const title = firstLine;
    const desc = lines.slice(1).join(" ");

    steps.push({
      step: idx + 1,
      icon,
      title,
      desc,
      type,
    });
  });

  return steps;
}

export const StepFlow = memo(function StepFlow({
  code = "",
  steps: stepsProp,
  title: titleProp,
  children,
}) {
  const steps = useMemo(() => {
    if (Array.isArray(stepsProp) && stepsProp.length > 0) {
      return stepsProp.map((item, idx) => ({
        step: item.step || idx + 1,
        icon: item.icon || "compass",
        title: item.title || `Step ${idx + 1}`,
        desc: item.desc || item.description || item.content || "",
        type: item.type || "default",
      }));
    }
    const raw = typeof children === "string" && children.trim() ? children : code;
    return parseSteps(raw);
  }, [code, stepsProp, children]);

  if (!steps.length) return null;

  return (
    <div className="step-flow-container my-3 w-full max-w-xl mx-auto select-text space-y-0.5">
      {titleProp && (
        <div className="text-center mb-2">
          <span className="text-[11px] font-semibold tracking-wider uppercase text-cyan-500 dark:text-cyan-400">
            {titleProp}
          </span>
        </div>
      )}
      {steps.map((item, index) => {
        const IconComponent = ICON_MAP[item.icon.toLowerCase()] || Target;
        const isDanger =
          item.type === "danger" || item.type === "alert" || item.type === "critical";
        const isSuccess = item.type === "success" || item.type === "completed";
        const isWarning = item.type === "warning";

        // Compact styling (matching original reference):
        // Standard steps are sleek open items; alert/danger/success steps are enclosed in compact cards
        let containerStyle = "py-1.5 px-3 flex flex-col items-center text-center";
        let iconStyle = "w-4 h-4 text-cyan-500 dark:text-cyan-400 mb-1";
        let titleStyle = "text-xs md:text-sm font-semibold text-foreground tracking-tight";
        let descStyle = "text-[11px] md:text-xs text-muted-foreground mt-0.5 max-w-md leading-relaxed";

        if (isDanger) {
          containerStyle =
            "rounded-xl border border-rose-500/70 bg-rose-500/5 dark:bg-rose-950/20 py-2.5 px-4 shadow-2xs flex flex-col items-center text-center my-1";
          iconStyle = "w-4 h-4 text-rose-600 dark:text-rose-400 mb-1";
          titleStyle = "text-xs md:text-sm font-bold text-rose-950 dark:text-rose-300 tracking-tight";
          descStyle = "text-[11px] md:text-xs text-rose-900/90 dark:text-rose-200/90 mt-0.5 max-w-md leading-relaxed";
        } else if (isSuccess) {
          containerStyle =
            "rounded-xl border border-emerald-500/70 bg-emerald-500/5 dark:bg-emerald-950/20 py-2.5 px-4 shadow-2xs flex flex-col items-center text-center my-1";
          iconStyle = "w-4 h-4 text-emerald-600 dark:text-emerald-400 mb-1";
          titleStyle = "text-xs md:text-sm font-bold text-emerald-950 dark:text-emerald-300 tracking-tight";
          descStyle = "text-[11px] md:text-xs text-emerald-900/90 dark:text-emerald-200/90 mt-0.5 max-w-md leading-relaxed";
        } else if (isWarning) {
          containerStyle =
            "rounded-xl border border-amber-500/70 bg-amber-500/5 dark:bg-amber-950/20 py-2.5 px-4 shadow-2xs flex flex-col items-center text-center my-1";
          iconStyle = "w-4 h-4 text-amber-600 dark:text-amber-400 mb-1";
          titleStyle = "text-xs md:text-sm font-bold text-amber-950 dark:text-amber-300 tracking-tight";
          descStyle = "text-[11px] md:text-xs text-amber-900/90 dark:text-amber-200/90 mt-0.5 max-w-md leading-relaxed";
        }

        return (
          <React.Fragment key={index}>
            {/* Step Item */}
            <div className={containerStyle}>
              {/* Centered Small Icon */}
              <IconComponent className={iconStyle} />

              {/* Step Title */}
              <h4 className={titleStyle}>{item.title}</h4>

              {/* Step Description */}
              {item.desc && <p className={descStyle}>{item.desc}</p>}
            </div>

            {/* Compact Downward Arrow Connector */}
            {index < steps.length - 1 && (
              <div className="flex items-center justify-center py-0.5 select-none text-muted-foreground/50">
                <ArrowDown className="w-3.5 h-3.5 text-muted-foreground/60" />
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
});

export default StepFlow;
