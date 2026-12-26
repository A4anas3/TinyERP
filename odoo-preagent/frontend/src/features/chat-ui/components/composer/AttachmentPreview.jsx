import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, FileText, Image as ImageIcon } from "lucide-react";
import { cn } from "../../lib/utils";

export function AttachmentPreview({ attachments = [], onRemove, className }) {
  if (!attachments || attachments.length === 0) return null;

  return (
    <div className={cn("flex flex-wrap gap-2 px-4 pt-2.5 pb-1", className)}>
      <AnimatePresence>
        {attachments.map((file, idx) => {
          const isImage = file.type?.startsWith("image/") || file.url?.startsWith("data:image");

          return (
            <motion.div
              key={file.id || idx}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.15 }}
              className="relative flex items-center gap-2 rounded-xl border border-sky-border/70 bg-muted/40 p-1.5 pr-2.5 text-xs text-foreground group"
            >
              {isImage ? (
                <div className="relative h-8 w-8 overflow-hidden rounded-lg border border-sky-border/50 bg-muted/40">
                  <img
                    src={file.url || (file instanceof File ? URL.createObjectURL(file) : "")}
                    alt={file.name || "Attachment"}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <FileText className="h-4 w-4" />
                </div>
              )}

              <div className="max-w-[120px] min-w-0">
                <span className="block truncate font-medium text-[11px] leading-tight text-foreground">
                  {file.name || "File"}
                </span>
                {file.size && (
                  <span className="block text-[9px] text-muted-foreground">
                    {(file.size / 1024).toFixed(0)} KB
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => onRemove(idx)}
                className="ml-1 rounded-md p-1 text-muted-foreground hover:bg-muted/80 hover:text-foreground transition-colors"
                title="Remove attachment"
              >
                <X className="h-3 w-3" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
