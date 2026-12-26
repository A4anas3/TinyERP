import { useCallback, useContext, useState } from "react";
import { createPortal } from "react-dom";
import { useAuiState } from "@assistant-ui/react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/AuthContext";
import { saveChatFeedback } from "@/services/chatFeedbackService";
import { ChatFeedbackContext } from "../../hooks/chatFeedbackContext";
import { cn } from "../../lib/utils";
import { FeedbackDialog } from "./FeedbackDialog";

const actionClass = "rounded-lg p-1.5 hover:bg-muted/60 transition-colors cursor-pointer disabled:cursor-wait";

export function ChatFeedbackActions() {
  const auth = useAuth();
  const runId = useAuiState((state) => state.message?.metadata?.custom?.feedbackRunId);
  const sessionId = useAuiState((state) => state.message?.metadata?.custom?.feedbackSessionId);
  const initialVote = useAuiState((state) => state.message?.metadata?.custom?.feedback?.vote);
  if (!auth?.user?.id || !runId || !sessionId) return null;

  return (
    <ReplyFeedback
      key={`${auth.user.id}:${sessionId}:${runId}`}
      runId={runId}
      sessionId={sessionId}
      initialVote={initialVote}
    />
  );
}

function ReplyFeedback({ runId, sessionId, initialVote }) {
  const recordFeedback = useContext(ChatFeedbackContext);
  const [voteOverride, setVoteOverride] = useState(undefined);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const vote = voteOverride === undefined ? initialVote : voteOverride;
  const closeForm = useCallback(() => setFormOpen(false), []);

  async function submitVote(nextVote, reasons = [], comment = "") {
    const previous = voteOverride;
    setVoteOverride(nextVote);
    setSaving(true);
    try {
      const feedback = await saveChatFeedback(sessionId, runId, { vote: nextVote, reasons, comment });
      recordFeedback?.(sessionId, runId, feedback);
      return true;
    } catch (error) {
      setVoteOverride(previous);
      toast.error(error.response?.status === 409 ? "The reply is still saving. Try again in a moment." : "Could not save feedback. Try again.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        title="Helpful response"
        aria-label="Helpful response"
        aria-pressed={vote === "up"}
        disabled={saving}
        onClick={() => submitVote(vote === "up" ? null : "up")}
        className={cn(actionClass, "hover:text-emerald-600 dark:hover:text-emerald-400", vote === "up" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400")}
      >
        <ThumbsUp size={14} />
      </button>
      <button
        type="button"
        title="Report issue"
        aria-label="Report issue"
        aria-pressed={vote === "down"}
        disabled={saving}
        onClick={() => vote === "down" ? submitVote(null) : setFormOpen(true)}
        className={cn(actionClass, "hover:text-rose-600 dark:hover:text-rose-400", vote === "down" && "bg-rose-500/15 text-rose-700 dark:text-rose-400")}
      >
        <ThumbsDown size={14} />
      </button>
      {formOpen && createPortal(
        <FeedbackDialog
          isOpen={formOpen}
          onClose={closeForm}
          type="down"
          saving={saving}
          onSubmit={({ tags, comment }) => submitVote("down", tags, comment)}
        />,
        document.body
      )}
    </>
  );
}
