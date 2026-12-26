import { ChevronsUp, CornerDownLeft, Forward, Pencil, X } from "lucide-react";
import { queuedText } from "../../runtime/steering";

const iconButton = "inline-grid size-8 shrink-0 place-items-center rounded-lg text-slate-900 hover:bg-muted dark:text-cyan-400 disabled:opacity-40";

export function FollowUpTray({ controls }) {
  const { queue, running, error, canPromote, isEmpty, sending } = controls;
  const showTargets = controls.target || Object.keys(controls.targets).length > 0;
  if (!queue.length && !error && !showTargets) return null;

  return (
    <div className="max-h-36 overflow-y-auto px-1 text-xs">
      {showTargets && (
        <label className="flex items-center gap-2 px-1 py-1 font-medium text-slate-900 dark:text-cyan-300">
          Steer
          <select value={controls.target} onChange={(e) => controls.selectTarget(e.target.value)}
            disabled={sending} className="min-w-0 max-w-[75%] rounded-lg border border-sky-border bg-card px-2 py-1">
            <option value="">TinyERP Copilot and all specialists</option>
            <option value="answer">TinyERP Copilot only</option>
            {controls.expired && <option value={controls.target} disabled>Specialist finished. Choose another</option>}
            {Object.entries(controls.targets).map(([key, label]) => (
              <option key={key} value={key}>TinyERP Copilot and {label}</option>
            ))}
          </select>
        </label>
      )}
      {error && (
        <div role="alert" className="flex items-center justify-between gap-2 px-2 text-rose-800 dark:text-rose-400">
          {error}
          <button type="button" className={iconButton} onClick={controls.clearError} aria-label="Dismiss notice">
            <X size={14} />
          </button>
        </div>
      )}
      {queue.length > 0 && (
        <div className="rounded-lg border border-sky-border bg-muted/40 px-2 py-1">
          <p className="py-1 font-semibold text-slate-900 dark:text-amber-400" role="status">
            {running ? "Queued" : "Paused until your next send"} · {queue.length}
          </p>
          <ol>
            {queue.map((item, index) => {
              const text = queuedText(item);
              const hasFile = item.parts.some((part) => part.type === "file");
              return (
                <li key={item.id} className="flex items-center gap-1 border-t border-sky-border">
                  <span className="min-w-0 flex-1 truncate text-slate-900 dark:text-cyan-300" title={text}>
                    {hasFile && "Attachment · "}{text}
                  </span>
                  {index > 0 && (
                    <button type="button" className={iconButton} onClick={() => controls.moveFirst(item.id)}
                      title="Move to front" aria-label="Move to front">
                      <ChevronsUp size={16} />
                    </button>
                  )}
                  {!hasFile && text && (
                    <>
                      {canPromote && text.length <= 4000 && (
                        <button type="button" className={iconButton} onClick={() => controls.steer(item)}
                          title="Steer now" aria-label="Steer now">
                          <Forward size={15} />
                        </button>
                      )}
                      <button type="button" className={iconButton} disabled={!isEmpty || sending}
                        title="Return to composer" aria-label="Edit queued message" onClick={() => controls.takeBack(item)}>
                        <Pencil size={14} />
                      </button>
                    </>
                  )}
                  <button type="button" className={iconButton} title="Remove from queue"
                    aria-label="Remove from queue" onClick={() => controls.remove(item.id)}>
                    <X size={15} />
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}

export function FollowUpActions({ controls }) {
  if (!controls.running || controls.isEmpty) return null;
  return (
    <div className="flex items-center gap-1 text-xs font-semibold">
      <button type="submit" disabled={!controls.canSend || controls.sending}
        className="inline-flex h-9 items-center gap-1 rounded-lg border border-sky-border bg-muted/40 px-2 text-slate-900 dark:text-cyan-300 disabled:opacity-50"
        title="Send after this answer (Enter)">
        Queue <CornerDownLeft className="hidden sm:block" size={13} />
      </button>
      {(controls.canSteer || controls.sending) && (
        <button type="button" disabled={controls.sending} onClick={() => controls.steer()}
          title="Update this answer (Ctrl or Cmd + Enter)"
          className="h-9 rounded-lg bg-emerald-400 px-2.5 text-slate-900 hover:bg-emerald-300 disabled:opacity-60">
          {controls.sending ? "Sending…" : "Steer"}
        </button>
      )}
    </div>
  );
}
