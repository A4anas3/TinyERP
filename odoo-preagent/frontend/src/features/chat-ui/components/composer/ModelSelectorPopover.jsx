import React, { useEffect, useRef, useState } from "react";
import { useAui, useAuiState } from "@assistant-ui/react";
import { Check, ChevronDown, Cpu, Zap } from "lucide-react";
import { AvailableModels, MODEL_TIER_STORAGE_KEY } from "../../types";
import { ghostButton } from "./surfaces";
import { cn } from "../../lib/utils";

/**
 * ModelSelectorPopover: Official @assistant-ui/react Composer model selector
 * Syncs `composer.runConfig.custom.model` with High (/strands/runs) and Low (/runs).
 */
export function ModelSelectorPopover({
  selectedModel = "high",
  onSelectModel,
  compact = false,
  className,
  children,
}) {
  const inHeader = Boolean(children);
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);
  const aui = useAui();
  const runConfig = useAuiState((s) => s.composer?.runConfig);
  const isThreadRunning = useAuiState((s) => Boolean(s.thread?.isRunning));

  const composerModel = runConfig?.custom?.model;
  const activeId = AvailableModels.some((m) => m.id === composerModel)
    ? composerModel
    : AvailableModels.some((m) => m.id === selectedModel)
    ? selectedModel
    : AvailableModels[0].id;

  const activeModel = AvailableModels.find((m) => m.id === activeId) || AvailableModels[0];

  const syncComposerRunConfig = (modelId) => {
    try {
      const composer = typeof aui?.composer === "function" ? aui.composer() : aui?.composer;
      const currentCfg = composer?.getState?.()?.runConfig || runConfig || {};
      composer?.setRunConfig?.({
        ...currentCfg,
        custom: {
          ...(currentCfg.custom || {}),
          model: modelId,
        },
      });
    } catch {
      // safe no-op if composer runtime is unmounted
    }
  };

  useEffect(() => {
    // The composer owns initial sync. The header only changes it on selection.
    if (!inHeader && selectedModel && composerModel !== selectedModel) {
      syncComposerRunConfig(selectedModel);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedModel]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  const handleSelect = (modelId) => {
    syncComposerRunConfig(modelId);
    try {
      window.localStorage.setItem(MODEL_TIER_STORAGE_KEY, modelId);
    } catch {
      // ignore storage errors
    }
    onSelectModel?.(modelId);
    setIsOpen(false);
  };

  const isHigh = activeModel.id === "high";
  const TriggerIcon = isHigh ? Cpu : Zap;

  return (
    <div className={cn("relative inline-flex items-center", className)} ref={menuRef}>
      <button
        type="button"
        disabled={isThreadRunning}
        onClick={() => setIsOpen((prev) => !prev)}
        data-slot={inHeader ? "header-model-selector" : "composer-model-selector"}
        aria-label={`Select model (current: ${activeModel.name})`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        title={`Model: ${activeModel.name}`}
        className={inHeader ? "flex flex-col items-center rounded-full cursor-pointer disabled:cursor-default" : cn(
          ghostButton,
          compact
            ? "h-9 px-3 text-xs rounded-full border border-sky-border/60 bg-muted/50 max-w-[11rem]"
            : "h-8 px-2.5 text-xs rounded-full border border-sky-border/60 bg-muted/40",
          "gap-1.5 font-medium",
          isOpen && "border-emerald-500/50 bg-muted/80 text-foreground"
        )}
      >
        {inHeader ? (
          <>
            {children}
            <span className="relative -mt-1.5 flex items-center gap-0.5 rounded-full border border-sky-border bg-card px-2 text-[11px] font-bold leading-4 text-primary shadow-sm">
              {activeModel.badge}
              <ChevronDown size={11} className={isOpen ? "rotate-180" : ""} />
            </span>
          </>
        ) : (
          <>
            <TriggerIcon className={cn(
              "size-3.5 shrink-0",
              isHigh ? "text-emerald-500 dark:text-emerald-400" : "text-amber-500 dark:text-amber-400"
            )} />
            <span className={cn(
              "truncate font-semibold tracking-tight",
              isHigh ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"
            )}>
              {activeModel.name}
            </span>
            <ChevronDown className={cn(
              "size-3 text-muted-foreground transition-transform duration-150",
              isOpen && "rotate-180"
            )} />
          </>
        )}
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Select AI Model"
          className={cn(
            "absolute w-64 rounded-2xl border border-sky-border bg-card p-1.5 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150",
            inHeader ? "top-full left-1/2 -translate-x-1/2 mt-2" : "bottom-full left-0 mb-2"
          )}
        >
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 border-b border-sky-border/40 text-[11px] font-semibold text-muted-foreground">
            <Cpu className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />
            <span>Model Selection</span>
          </div>

          <div className="p-1 space-y-1">
            {AvailableModels.map((option) => {
              const selected = option.id === activeModel.id;
              const optionIsHigh = option.id === "high";
              const OptionIcon = optionIsHigh ? Cpu : Zap;

              return (
                <button
                  key={option.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => handleSelect(option.id)}
                  className={cn(
                    "w-full flex items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer",
                    selected
                      ? "bg-muted/80 border border-sky-border"
                      : "hover:bg-muted/50 border border-transparent"
                  )}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <OptionIcon
                      className={cn(
                        "size-4 shrink-0 mt-0.5",
                        optionIsHigh
                          ? "text-emerald-500 dark:text-emerald-400"
                          : "text-amber-500 dark:text-amber-400"
                      )}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "text-xs font-bold",
                            optionIsHigh
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-amber-600 dark:text-amber-400"
                          )}
                        >
                          {option.name}
                        </span>
                        <span className="rounded-md bg-muted/60 border border-sky-border/60 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                          {option.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                        {option.description}
                      </p>
                    </div>
                  </div>
                  {selected && (
                    <Check className="size-4 shrink-0 mt-0.5 text-emerald-500 dark:text-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default ModelSelectorPopover;
