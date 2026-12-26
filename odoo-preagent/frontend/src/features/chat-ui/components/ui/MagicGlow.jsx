import React from "react";
import { cn } from "../../lib/utils";

export function MagicGlow({ children, className, glowColor = "emerald", active = true }) {
  const glowClasses = {
    emerald: "from-emerald-500/20 via-cyan-500/20 to-emerald-500/20",
    cyan: "from-cyan-500/20 via-sky-500/20 to-cyan-500/20",
    amber: "from-amber-500/20 via-orange-500/20 to-amber-500/20",
    rose: "from-rose-500/20 via-pink-500/20 to-rose-500/20",
  };

  return (
    <div className={cn("relative group", className)}>
      {active && (
        <div
          className={cn(
            "absolute -inset-0.5 rounded-2xl bg-gradient-to-r opacity-50 blur-xs transition-all duration-500 group-hover:opacity-100",
            glowClasses[glowColor] || glowClasses.emerald
          )}
        />
      )}
      <div className="relative rounded-xl bg-card border border-sky-border/80 h-full w-full">
        {children}
      </div>
    </div>
  );
}
