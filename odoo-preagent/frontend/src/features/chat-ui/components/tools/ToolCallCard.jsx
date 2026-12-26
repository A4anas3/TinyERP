import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Wrench,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertTriangle,
  ChevronDown,
  Clock,
  Check,
  X,
} from "lucide-react";
import { ToolStatus } from "../../types";
import { formatDuration, cn } from "../../lib/utils";
import { CodeBlock } from "../ui/CodeBlock";

export function ToolCallCard({
  tool,
  onApprove,
  onDeny,
  className,
}) {
  const [isOpen, setIsOpen] = useState(false);

  const {
    id,
    name = "Tool",
    args = {},
    result,
    error,
    status = ToolStatus.COMPLETED,
    durationMs,
    isDemo = false,
  } = tool;

  const statusConfig = {
    [ToolStatus.PENDING]: {
      label: "Queued",
      icon: Clock,
      pillClass: "text-amber-700 bg-amber-500/10 border-amber-500/20 dark:text-amber-300",
    },
    [ToolStatus.RUNNING]: {
      label: "Running",
      icon: Loader2,
      spin: true,
      pillClass: "text-cyan-400 bg-cyan-500/10 border-cyan-500/30",
    },
    [ToolStatus.COMPLETED]: {
      label: "Completed",
      icon: CheckCircle2,
      pillClass: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
    },
    [ToolStatus.FAILED]: {
      label: "Failed",
      icon: XCircle,
      pillClass: "text-rose-400 bg-rose-500/10 border-rose-500/30",
    },
    [ToolStatus.AWAITING_APPROVAL]: {
      label: "Approval Needed",
      icon: AlertTriangle,
      pillClass: "text-amber-400 bg-amber-500/10 border-amber-500/30",
    },
  };

  const current = statusConfig[status] || statusConfig[ToolStatus.COMPLETED];
  const StatusIcon = current.icon;

  const formatArgs = typeof args === "string" ? args : JSON.stringify(args, null, 2);
  const formatResult = typeof result === "string" ? result : JSON.stringify(result, null, 2);

  return (
    <div
      className={cn(
        "my-2 rounded-xl border border-sky-border/70 bg-card overflow-hidden shadow-xs text-xs",
        className
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 bg-muted/30 px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Wrench className="h-3 w-3" />
          </div>
          <span className="font-mono font-medium truncate text-foreground">
            {name}
          </span>
          {isDemo && (
            <span className="rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
              Demo event
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[11px] font-medium border",
              current.pillClass
            )}
          >
            <StatusIcon
              className={cn("h-3 w-3", current.spin && "animate-spin")}
            />
            <span>{current.label}</span>
          </span>

          {durationMs != null && (
            <span className="text-[10px] text-muted-foreground font-mono">
              {formatDuration(durationMs)}
            </span>
          )}

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors"
            title="Toggle tool details"
            aria-label="Toggle tool details"
            aria-expanded={isOpen}
          >
            <motion.div
              animate={{ rotate: isOpen ? 180 : 0 }}
              transition={{ duration: 0.18 }}
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </motion.div>
          </button>
        </div>
      </div>

      {/* Awaiting Approval Action Prompt */}
      {status === ToolStatus.AWAITING_APPROVAL && (
        <div className="flex items-center justify-between gap-3 border-t border-amber-500/30 bg-amber-500/10 px-3.5 py-2">
          <p className="text-[11px] text-amber-300 font-medium">
            This tool requires confirmation before running.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onDeny && onDeny(id)}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-rose-400 hover:bg-rose-500/20 border border-rose-500/30 transition-colors"
            >
              <X className="h-3 w-3" />
              <span>Deny</span>
            </button>
            <button
              type="button"
              onClick={() => onApprove && onApprove(id)}
              className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-emerald-950 shadow-xs transition-colors hover:bg-emerald-400"
            >
              <Check className="h-3 w-3" />
              <span>Approve</span>
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Details */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-sky-border/40 p-3 bg-muted/10 space-y-2.5"
          >
            {formatArgs && formatArgs !== "{}" && (
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
                  Parameters
                </span>
                <CodeBlock language="json" code={formatArgs} />
              </div>
            )}

            {result && (
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400 block mb-1">
                  {isDemo ? "Illustrative output" : "Output result"}
                </span>
                <CodeBlock language="json" code={formatResult} />
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-rose-300 text-xs">
                <span className="font-semibold block mb-0.5">Execution Error:</span>
                <p className="font-mono text-[11px]">{error}</p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
