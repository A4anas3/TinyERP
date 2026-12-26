import { useEffect, useRef, useState } from "react";
import { useAui, useAuiState } from "@assistant-ui/react";
import { steerAgentRun } from "@/services/chatService";
import { canSteerDraft, queuedText, shouldFollowUp } from "../../runtime/steering";

export function useFollowUps(activeRun) {
  const aui = useAui();
  const running = useAuiState((s) => s.thread.isRunning);
  const canSend = useAuiState((s) => s.composer.canSend);
  const plainText = useAuiState((s) => canSteerDraft(s.composer));
  const isEmpty = useAuiState((s) => s.composer.isEmpty && !s.composer.quote);
  const queue = useAuiState((s) => s.composer.queue);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const pending = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [selection, setSelection] = useState(null);
  const targets = activeRun?.targets || {};
  const target = activeRun && selection?.runId === activeRun.runId ? selection.target : "";
  const expired = Boolean(target && target !== "answer" && !targets[target]);
  const available = running && activeRun && !activeRun.signal.aborted && !sending && !expired;

  function takeBack(item) {
    const draft = aui.composer.getState();
    if (!draft.isEmpty || draft.quote || pending.current) return false;
    if (!draft.queue.some((entry) => entry.id === item.id)) return false;
    // Remove before posting so a run finishing during the POST cannot
    // auto-dispatch the same correction as a second turn.
    aui.composer.queueItem({ id: item.id }).remove();
    aui.composer.setText(queuedText(item));
    return true;
  }

  async function steer(item) {
    if (!available || pending.current) return;
    if (item && !takeBack(item)) return;
    const draft = aui.composer.getState();
    if (!canSteerDraft(draft)) return;
    pending.current = true;
    setSending(true);
    setError("");
    try {
      await steerAgentRun(activeRun, draft.text.trim(), target || undefined);
      // Keep any new text typed while waiting for acknowledgement.
      if (aui.composer.getState().text === draft.text) aui.composer.setText("");
    } catch (err) {
      if (!mounted.current || activeRun.signal.aborted) return;
      const status = err.response?.status;
      if (shouldFollowUp(err, target)) {
        // The runtime queues while busy and dispatches immediately if idle.
        // Append the submitted snapshot without sending subsequent edits.
        aui.thread.append({
          role: "user", content: [{ type: "text", text: draft.text.trim() }],
          runConfig: draft.runConfig, steer: false,
        });
        if (aui.composer.getState().text === draft.text) aui.composer.setText("");
      } else if (!err.steeringDeliveryUncertain && (status === 409 || status === 404)) {
        setError(target ? "This target is no longer active. Choose another recipient or queue your message."
          : "Could not update this run. Check the conversation and try again.");
      } else if (status === 429) {
        setError("Steering limit reached. Queue your message instead.");
      } else {
        setError("Could not confirm delivery. Check the conversation before retrying.");
      }
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  function submit(e) {
    setError("");
    if (pending.current || running) {
      e.preventDefault();
      if (!pending.current && canSend) aui.composer.send({ steer: false });
    }
  }

  function keyDown(e) {
    if (!running || e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || e.nativeEvent.isComposing) return;
    // Capture the library's priority-queue shortcut too. Steering here
    // always targets the current server run.
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat || pending.current) return;
    if (available && plainText) steer();
    else if (!target && canSend) aui.composer.send({ steer: false });
  }

  return {
    running, queue, canSend, isEmpty, sending, error, submit, keyDown, steer, takeBack,
    targets, target, expired,
    selectTarget: (value) => setSelection({ runId: activeRun.runId, target: value }),
    canSteer: available && plainText,
    canPromote: available && isEmpty,
    clearError: () => setError(""),
    remove: (id) => aui.composer.queueItem({ id }).remove(),
    moveFirst: (id) => aui.composer.queueItem({ id }).move({ lane: "queue", insertAfter: null }),
  };
}
