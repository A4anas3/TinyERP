import React, { forwardRef } from "react";
import { cn } from "../../lib/utils";

export const Button = forwardRef(
  (
    {
      children,
      className,
      variant = "default",
      size = "md",
      disabled = false,
      loading = false,
      type = "button",
      onClick,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50 disabled:pointer-events-none disabled:opacity-45 select-none active:scale-[0.98]";

    const variants = {
      default:
        "bg-emerald-600 font-semibold text-emerald-50 shadow-sm hover:bg-emerald-500 dark:bg-emerald-400 dark:text-emerald-950 dark:hover:bg-emerald-300",
      secondary:
        "bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-sky-border",
      ghost:
        "hover:bg-muted/60 text-foreground dark:hover:bg-muted/40",
      outline:
        "border border-sky-border hover:bg-muted/50 text-foreground bg-card",
      subtle:
        "bg-muted/40 hover:bg-muted/80 text-foreground border border-sky-border/40",
      danger:
        "bg-rose-600 font-semibold text-rose-50 shadow-sm hover:bg-rose-500 dark:bg-rose-400 dark:text-rose-950",
    };

    const sizes = {
      xs: "text-xs px-2 py-1 rounded-md gap-1",
      sm: "text-xs px-2.5 py-1.5 rounded-lg gap-1.5",
      md: "text-sm px-3.5 py-2 rounded-xl gap-2",
      lg: "text-base px-5 py-2.5 rounded-xl gap-2.5",
      icon: "h-9 w-9 p-0 rounded-xl",
      "icon-sm": "h-7 w-7 p-0 rounded-lg",
      "icon-xs": "h-6 w-6 p-0 rounded-md",
    };

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        onClick={onClick}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {loading ? (
          <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : null}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
