import { useMediaQuery } from "./useMediaQuery";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { PipitGuidance } from "./PipitGuidance";
import { MascotPlayer } from "./MascotPlayer";
import { PIPIT_NAME, usePipit } from "./pipitContext.js";
import { StatusIcon } from "./StatusIcon";
import { statusLabels } from "./status.js";

export function PipitPanel() {
  const { clip, poster, loop, status, finishClip, panelOpen, closePanel } = usePipit();

  const wide = useMediaQuery("(min-width: 1280px)");
  const dialog = useRef(null);

  useEffect(() => {
    if (!panelOpen) return;
    if (!wide) {
      dialog.current.showModal();
      return;
    }
    const onKey = (event) => {
      if (event.key === "Escape" && !event.defaultPrevented && !event.target.closest("dialog")) closePanel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [panelOpen, wide, closePanel]);

  if (!panelOpen) return null;

  const Panel = wide ? "aside" : "dialog";
  return (
    <Panel
      ref={dialog}
      onCancel={wide ? undefined : closePanel}
      data-slot="pipit-panel"
      aria-label={PIPIT_NAME}
      className={wide
        ? "flex w-96 shrink-0 flex-col overflow-y-auto border-l border-sky-border bg-card"
        : "m-auto max-h-dvh w-96 max-w-full overflow-y-auto overscroll-contain rounded-xl bg-card text-foreground backdrop:bg-black/40"}
    >
      <div className="flex justify-end p-3">
        <button
          type="button"
          onClick={closePanel}
          className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer"
          aria-label="Close panel"
          title="Close"
        >
          <X size={18} />
        </button>
      </div>

      <div className="flex flex-col items-center px-6">
        <MascotPlayer
          clip={clip}
          poster={poster}
          loop={loop}
          onEnded={finishClip}
          className="size-20 xl:size-36 border-2 border-card shadow-md"
        />
        <h2 className="mt-4 text-2xl font-semibold tracking-tight text-primary">{PIPIT_NAME}</h2>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          <StatusIcon status={status} size={14} />
          {statusLabels[status]}
        </p>
      </div>

      <div data-slot="pipit-panel-body" className="flex-1 px-4 pb-6 pt-5">
        <PipitGuidance />
      </div>
    </Panel>
  );
}
