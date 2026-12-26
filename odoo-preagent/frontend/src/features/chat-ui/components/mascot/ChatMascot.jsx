import { MascotPlayer } from "./MascotPlayer";
import { PIPIT_NAME, usePipit } from "./pipitContext.js";
import { StatusIcon } from "./StatusIcon";
import { statusLabels } from "./status.js";

export function ChatMascot() {
  const { clip, poster, loop, status, finishClip, panelOpen, togglePanel } = usePipit();

  // The panel already shows TinyERP Copilot, so the small one steps aside while it is open.
  if (panelOpen) return null;

  const body = (
    <>
      <MascotPlayer
        clip={clip}
        poster={poster}
        loop={loop}
        onEnded={finishClip}
        className="size-11 border border-sky-border shadow-sm sm:size-12"
      />
      <span
        role="status"
        aria-live="polite"
        className="relative -mt-1.5 flex items-center gap-1 whitespace-nowrap rounded-full border border-sky-border bg-card px-2 text-[11px] font-bold leading-4 text-primary shadow-sm"
      >
        <StatusIcon status={status} />
        {statusLabels[status]}
      </span>
    </>
  );


  return (
    <button
      type="button"
      onClick={togglePanel}
      aria-label={`${PIPIT_NAME} panel`}
      aria-expanded={panelOpen}
      className="pointer-events-auto flex cursor-pointer flex-col items-center rounded-full active:scale-95"
    >
      {body}
    </button>
  );
}
