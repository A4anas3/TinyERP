import React from "react";
import { Sparkles, RotateCcw, Image as ImageIcon } from "lucide-react";
import { cn } from "../../lib/utils";

/**
 * ImageGeneration: Official assistant-ui Image Generation Element
 * Based on https://www.assistant-ui.com/elements/image-generation
 *
 * Anatomy:
 * <div data-slot="image-generation">
 *   <div>
 *     {/* the frame: an 8x8 pulsing dot grid, over a fixed decorative gradient *\/}
 *     <span>{/* "1024 × 1024" *\/}</span>
 *   </div>
 *   <div>
 *     <p>{/* prompt, or shimmering "Generating" label *\/}</p>
 *     {onRegenerate && <button aria-label="Regenerate image" disabled={generating} />}
 *   </div>
 * </div>
 *
 * @param {string} prompt - Generation prompt
 * @param {boolean} [generating=false] - Whether image is actively generating
 * @param {() => void} [onRegenerate] - Callback to regenerate image
 * @param {string} [className]
 */
export function ImageGeneration({
  prompt = "",
  generating = false,
  onRegenerate,
  className,
}) {
  // 8x8 dot grid (64 dots)
  const dots = Array.from({ length: 64 });

  return (
    <div
      data-slot="image-generation"
      className={cn(
        "relative my-3 w-full max-w-md overflow-hidden rounded-2xl border border-sky-border/70 bg-card p-4 shadow-sm transition-all",
        generating && "border-emerald-500/50 shadow-emerald-500/10 shadow-md",
        className
      )}
    >
      {/* 1. The Frame: Fixed decorative gradient + 8x8 pulsing dot grid */}
      <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-sky-border/40 bg-muted/30">
        {/* Fixed decorative mesh gradient in background */}
        <div
          className={cn(
            "absolute inset-0 bg-gradient-to-tr from-emerald-500/20 via-cyan-500/15 to-amber-500/20 transition-all duration-700",
            generating
              ? "opacity-100 blur-xl scale-110"
              : "opacity-40 blur-md scale-100"
          )}
        />

        {/* 8x8 Pulsing Dot Grid (64 dots) */}
        <div className="relative z-10 grid grid-cols-8 gap-2.5 p-6">
          {dots.map((_, idx) => {
            const row = Math.floor(idx / 8);
            const col = idx % 8;
            const staggerDelayMs = (row + col) * 45;

            return (
              <span
                key={idx}
                className={cn(
                  "h-1.5 w-1.5 rounded-full transition-all duration-300",
                  generating
                    ? "bg-emerald-400 opacity-90 animate-pulse"
                    : "bg-muted-foreground/20 opacity-0"
                )}
                style={
                  generating
                    ? {
                        animationDelay: `${staggerDelayMs}ms`,
                        animationDuration: "1.4s",
                      }
                    : undefined
                }
              />
            );
          })}
        </div>

        {/* Top-Right Dimension Tag */}
        <span className="absolute top-3 right-3 z-20 rounded-md border border-sky-border/40 bg-background/80 px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground backdrop-blur-xs select-none">
          1024 × 1024
        </span>

        {/* Center icon / status preview */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
          <div
            className={cn(
              "flex h-12 w-12 items-center justify-center rounded-2xl border transition-all duration-300",
              generating
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400 scale-105"
                : "border-sky-border/40 bg-card/80 text-muted-foreground/60 scale-100"
            )}
          >
            <ImageIcon className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* 2. Prompt Row & Regenerate Action */}
      <div className="mt-3.5 flex items-center justify-between gap-3 px-1">
        <div className="min-w-0 flex-1">
          {generating ? (
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400 animate-spin" />
              <span className="text-xs font-semibold text-emerald-400 animate-pulse">
                Generating Tactical Image...
              </span>
            </div>
          ) : (
            <p className="text-xs font-medium text-foreground line-clamp-2 leading-relaxed">
              {prompt || "TinyERP Visual Graphic"}
            </p>
          )}

          {generating && prompt && (
            <p className="mt-0.5 text-[11px] text-muted-foreground truncate italic">
              "{prompt}"
            </p>
          )}
        </div>

        {/* Regenerate Button */}
        {onRegenerate && (
          <button
            type="button"
            aria-label="Regenerate image"
            disabled={generating}
            onClick={onRegenerate}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-border/60 bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-all",
              generating
                ? "opacity-0 pointer-events-none"
                : "opacity-100 hover:bg-muted/80 hover:text-foreground cursor-pointer active:scale-95"
            )}
          >
            <RotateCcw className="h-3 w-3" />
            <span>Regenerate</span>
          </button>
        )}
      </div>
    </div>
  );
}

export default ImageGeneration;
