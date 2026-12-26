import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { UploadCloud } from "lucide-react";

export function DragDropOverlay({ isDragging }) {
  return (
    <AnimatePresence>
      {isDragging && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center rounded-2xl border-2 border-dashed border-emerald-500 bg-background/90 backdrop-blur-xs p-6"
        >
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <UploadCloud className="h-6 w-6 animate-bounce" />
            </div>
            <p className="text-sm font-semibold text-foreground">
              Drop images or documents here
            </p>
            <p className="text-xs text-muted-foreground">
              Supports images (up to 5MB) and text documents
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
