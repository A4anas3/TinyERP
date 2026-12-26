import React, { useState } from "react";
import { ChainOfThoughtPrimitive } from "@assistant-ui/react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronDown, Brain, ShieldAlert } from "lucide-react";
import { formatDuration, cn } from "../../lib/utils";
import { MarkdownRenderer } from "../ui/MarkdownRenderer";

export function ReasoningPanel({
  content = "",
  isStreaming = false,
  durationMs,
  statusLabel = "Thinking",
  guardrailNotice,
  className,
}) {
  const [isOpen, setIsOpen] = useState(false);

  const headerLabel = isStreaming
    ? `${statusLabel}...`
    : `Thought for ${durationMs ? formatDuration(durationMs) : "a moment"}`;

  return (
    <ChainOfThoughtPrimitive.Root
      className={cn(
        "my-2 overflow-hidden rounded-xl border border-sky-border/60 bg-muted/20 text-xs transition-colors",
        className
      )}
    >
      {/* Header Accordion Trigger with ChainOfThoughtPrimitive */}
      <ChainOfThoughtPrimitive.AccordionTrigger asChild>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40 cursor-pointer"
        >
        <div className="flex items-center gap-2 font-medium">
          <Brain
            className={cn(
              "h-3.5 w-3.5",
              isStreaming
                ? "animate-pulse text-emerald-400"
                : "text-emerald-500/80"
            )}
          />
          <span
            className={cn(
              "font-medium",
              isStreaming
                ? "text-emerald-400 font-semibold"
                : "text-muted-foreground"
            )}
          >
            {headerLabel}
          </span>
          {guardrailNotice && (
            <span className="flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-400 border border-amber-500/20">
              <ShieldAlert className="h-2.5 w-2.5" />
              Guardrail Active
            </span>
          )}
        </div>

        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.18 }}
          className="text-muted-foreground"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.div>
        </button>
      </ChainOfThoughtPrimitive.AccordionTrigger>

      {/* Collapsible Content */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="overflow-hidden border-t border-sky-border/40 bg-card/60 px-4 py-3"
          >
            {guardrailNotice && (
              <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-300">
                <p className="font-medium text-[11px] leading-tight">
                  {guardrailNotice}
                </p>
              </div>
            )}

            <div className="text-foreground/80 leading-relaxed font-sans text-xs">
              <MarkdownRenderer content={content} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </ChainOfThoughtPrimitive.Root>
  );
}
