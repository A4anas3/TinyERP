import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { ArrowUp, Square } from "lucide-react";
import { cn } from "../../lib/utils";

export function SendStopButton({
  isStreaming = false,
  canSend = false,
  onSend,
  onStop,
  className,
}) {
  return (
    <div className={cn("relative inline-flex items-center", className)}>
      <AnimatePresence mode="wait" initial={false}>
        {isStreaming ? (
          <motion.button
            key="stop-btn"
            type="button"
            onClick={onStop}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-foreground text-background hover:opacity-85 transition-opacity shadow-sm active:scale-95"
            title="Stop generating"
            aria-label="Stop generating"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
          </motion.button>
        ) : (
          <motion.button
            key="send-btn"
            type="button"
            disabled={!canSend}
            onClick={onSend}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-xl transition-all duration-150 shadow-sm active:scale-95",
              canSend
                ? "bg-emerald-600 font-bold text-emerald-50 hover:bg-emerald-500 dark:bg-emerald-400 dark:text-emerald-950 dark:hover:bg-emerald-300"
                : "bg-muted text-muted-foreground/40 cursor-not-allowed"
            )}
            title="Send message (Enter)"
            aria-label="Send message"
          >
            <ArrowUp className="h-4 w-4 stroke-[2.5]" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
