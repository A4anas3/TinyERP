import React, { useState, useRef, useEffect } from "react";
import { useAui } from "@assistant-ui/react";
import { Terminal } from "lucide-react";
import { ghostButton } from "./surfaces";
import { ERP_COMMANDS } from "./erpCommands";
import { cn } from "../../lib/utils";

export function SlashCommandsPopover({ className }) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);
  const aui = useAui();

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const handleSelectCommand = (cmd) => {
    try {
      aui?.composer?.setText?.(cmd.prompt);
    } catch {
      // safe fallback
    }
    setIsOpen(false);
  };

  return (
    <div className={cn("relative inline-flex items-center", className)} ref={menuRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          ghostButton,
          "h-8 px-2 text-xs font-mono font-medium border border-transparent",
          isOpen && "border-emerald-500/40 bg-muted/80 text-foreground"
        )}
        title="ERP Slash Commands (/)"
        aria-label="ERP Slash Commands"
        aria-expanded={isOpen}
      >
        <span className="font-bold text-emerald-400">/</span>
        <span className="hidden sm:inline ml-1 text-[11px] text-muted-foreground">cmd</span>
      </button>

      {/* Popover Command List */}
      {isOpen && (
        <div className="absolute bottom-full left-0 mb-2 w-72 rounded-2xl border border-sky-border/80 bg-card p-1.5 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 border-b border-sky-border/40 text-[11px] font-semibold text-muted-foreground">
            <Terminal className="h-3 w-3 text-emerald-400" />
            <span>Quick ERP Commands</span>
          </div>

          <div className="p-1 space-y-0.5">
            {ERP_COMMANDS.map((cmd) => {
              const Icon = cmd.icon;
              return (
                <button
                  key={cmd.prefix}
                  type="button"
                  onClick={() => handleSelectCommand(cmd)}
                  className="w-full flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-muted/70 active:scale-[0.99] transition-all cursor-pointer group"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0 mt-0.5">
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-foreground group-hover:text-emerald-400 transition-colors">
                        {cmd.prefix}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-medium">
                        {cmd.name}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground truncate leading-tight mt-0.5">
                      {cmd.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default SlashCommandsPopover;
