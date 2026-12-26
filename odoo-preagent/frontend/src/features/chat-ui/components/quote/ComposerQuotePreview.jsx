import React from "react";
import { motion } from "motion/react";
import { Quote, X } from "lucide-react";
import { cn } from "../../lib/utils";

export function ComposerQuotePreview({ quote, onDismiss, className }) {
  if (!quote) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6, height: 0 }}
      animate={{ opacity: 1, y: 0, height: "auto" }}
      exit={{ opacity: 0, y: 6, height: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className={cn("overflow-hidden px-4 pt-2.5 pb-1", className)}
    >
      <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs">
        <div className="flex items-start gap-2.5 min-w-0">
          <Quote className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
          <div className="min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
              Quoting context
            </span>
            <p className="truncate text-foreground/85 italic font-sans text-xs">
              "{quote}"
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded-lg p-1 text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors"
          title="Remove quote"
          aria-label="Remove quote"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.div>
  );
}
