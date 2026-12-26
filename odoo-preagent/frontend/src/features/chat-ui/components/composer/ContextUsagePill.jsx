import React, { useState, useRef, useEffect } from "react";
import { Gauge, Cpu, Wrench, MessageSquare, Database } from "lucide-react";
import { cn } from "../../lib/utils";

/**
 * ContextUsagePill: Official assistant-ui Context Meter (fig. 01)
 * Shows current context usage ring (e.g. 37%) and token breakdown popover:
 * System: 12k | Tools: 8k | Messages: 54k | Total: 74k / 200k
 */
export function ContextUsagePill({
  usedTokens = 74000,
  maxTokens = 200000,
  breakdown = {
    system: 12000,
    tools: 8000,
    messages: 54000,
  },
  className,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const pillRef = useRef(null);

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (pillRef.current && !pillRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const percentage = Math.min(100, Math.round((usedTokens / maxTokens) * 100));
  const strokeDashoffset = 100 - percentage;

  const formatK = (val) => {
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `${Math.round(val / 1000)}k`;
    return `${val}`;
  };

  return (
    <div className={cn("relative inline-flex items-center", className)} ref={pillRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-[11px] font-medium transition-all border cursor-pointer select-none",
          isOpen
            ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-400"
            : "border-sky-border/40 bg-muted/40 hover:bg-muted/70 text-muted-foreground hover:text-foreground"
        )}
        title="View context window usage (fig. 01)"
        aria-label="View context window usage"
        aria-expanded={isOpen}
      >
        {/* Circular Progress Ring */}
        <div className="relative h-3.5 w-3.5 shrink-0">
          <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
            {/* Background Circle */}
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              className="stroke-muted-foreground/30"
              strokeWidth="5"
            />
            {/* Progress Arc */}
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              className={cn(
                percentage > 85
                  ? "stroke-rose-400"
                  : percentage > 60
                  ? "stroke-amber-400"
                  : "stroke-emerald-400"
              )}
              strokeWidth="5"
              strokeDasharray="100"
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
            />
          </svg>
        </div>

        <span className="font-mono text-[11px] font-semibold text-foreground">
          {percentage}%
        </span>
        <span className="hidden md:inline text-[10px] text-muted-foreground font-mono">
          {formatK(usedTokens)}
        </span>
      </button>

      {/* Popover Breakdown Menu */}
      {isOpen && (
        <div className="absolute bottom-full right-0 mb-2 w-64 rounded-2xl border border-sky-border/80 bg-card p-3 shadow-2xl z-50 text-xs text-foreground animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-sky-border/50">
            <div className="flex items-center gap-1.5 font-semibold text-foreground text-xs">
              <Gauge className="h-3.5 w-3.5 text-emerald-400" />
              <span>Context Window</span>
            </div>
            <span className="rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-mono font-bold">
              {percentage}% Used
            </span>
          </div>

          {/* Segmented Bar */}
          <div className="h-2 w-full rounded-full bg-muted/60 overflow-hidden flex mb-3 border border-sky-border/40">
            <div
              style={{ width: `${(breakdown.system / maxTokens) * 100}%` }}
              className="bg-amber-400 h-full"
              title={`System: ${formatK(breakdown.system)}`}
            />
            <div
              style={{ width: `${(breakdown.tools / maxTokens) * 100}%` }}
              className="bg-cyan-400 h-full"
              title={`Tools: ${formatK(breakdown.tools)}`}
            />
            <div
              style={{ width: `${(breakdown.messages / maxTokens) * 100}%` }}
              className="bg-emerald-400 h-full"
              title={`Messages: ${formatK(breakdown.messages)}`}
            />
          </div>

          {/* Token Breakdown List */}
          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Cpu className="h-3 w-3 text-amber-400" />
                <span>System Prompt</span>
              </span>
              <span className="font-mono text-foreground font-medium">
                {formatK(breakdown.system)} ({Math.round((breakdown.system / maxTokens) * 100)}%)
              </span>
            </div>

            <div className="flex items-center justify-between text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Wrench className="h-3 w-3 text-cyan-400" />
                <span>Tools & Schemas</span>
              </span>
              <span className="font-mono text-foreground font-medium">
                {formatK(breakdown.tools)} ({Math.round((breakdown.tools / maxTokens) * 100)}%)
              </span>
            </div>

            <div className="flex items-center justify-between text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <MessageSquare className="h-3 w-3 text-emerald-400" />
                <span>Chat Messages</span>
              </span>
              <span className="font-mono text-foreground font-medium">
                {formatK(breakdown.messages)} ({Math.round((breakdown.messages / maxTokens) * 100)}%)
              </span>
            </div>

            <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-sky-border/40 font-semibold text-foreground text-xs">
              <span className="flex items-center gap-1.5">
                <Database className="h-3 w-3 text-muted-foreground" />
                <span>Total Context</span>
              </span>
              <span className="font-mono text-emerald-400">
                {formatK(usedTokens)} / {formatK(maxTokens)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ContextUsagePill;
