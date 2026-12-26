import React, { useEffect, useRef, useState } from "react";
import { ComposerPrimitive, useAui, useAuiState } from "@assistant-ui/react";
import { AudioLines, Loader2, MicOff } from "lucide-react";
import { toast } from "sonner";
import useSpeechRecognition from "@/hooks/useSpeechRecognition";
import { cn } from "../../lib/utils";

function DeepgramDictationButton({ className }) {
  const aui = useAui();
  const threadDisabled = useAuiState((s) => s.thread.isDisabled);
  const composerIsEditing = useAuiState((s) => s.composer.isEditing);
  const {
    isListening,
    transcript,
    interimTranscript,
    startRecording,
    stopRecording,
    resetTranscript,
    error,
  } = useSpeechRecognition();
  const [isStarting, setIsStarting] = useState(false);
  const baseTextRef = useRef("");

  useEffect(() => {
    if (isListening || error) setIsStarting(false);
  }, [error, isListening]);

  useEffect(() => {
    if (error) toast.error(error);
  }, [error]);

  useEffect(() => {
    const spokenText = [transcript, interimTranscript].filter(Boolean).join(" ").trim();
    if (!spokenText) return;

    const composer = typeof aui?.composer === "function" ? aui.composer() : aui?.composer;
    const baseText = baseTextRef.current;
    const separator = baseText && !/\s$/.test(baseText) ? " " : "";
    composer?.setText?.(`${baseText}${separator}${spokenText}`);
  }, [aui, interimTranscript, transcript]);

  useEffect(() => () => stopRecording(), [stopRecording]);

  const handleClick = () => {
    if (isListening || isStarting) {
      setIsStarting(false);
      stopRecording();
      return;
    }

    const composer = typeof aui?.composer === "function" ? aui.composer() : aui?.composer;
    baseTextRef.current = composer?.getState?.()?.text || "";
    resetTranscript();
    setIsStarting(true);
    startRecording();
  };

  const busy = isListening || isStarting;
  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!busy && (threadDisabled || !composerIsEditing)}
      aria-label={busy ? "Stop voice input" : "Speak to type"}
      aria-pressed={busy}
      title={busy ? "Stop voice input" : "Speak to type"}
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-xl border transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-40",
        busy
          ? "border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-300"
          : "border-sky-border/70 bg-muted/40 text-cyan-700 hover:bg-cyan-500/10 hover:text-cyan-700 dark:text-cyan-300 dark:hover:text-cyan-200",
        className
      )}
    >
      {isStarting ? <Loader2 className="size-4 animate-spin" /> : busy ? <MicOff className="size-4" /> : <AudioLines className="size-4" />}
    </button>
  );
}

/** Uses browser dictation when available and the authenticated speech relay otherwise. */
export function VoiceDictationButton({ className }) {
  const nativeDictationAvailable = useAuiState((s) => Boolean(s.thread.capabilities.dictation));
  const isDictating = useAuiState((s) => s.composer.dictation != null);

  if (!nativeDictationAvailable) return <DeepgramDictationButton className={className} />;

  return isDictating ? (
    <ComposerPrimitive.StopDictation
      type="button"
      aria-label="Stop voice input"
      title="Stop voice input"
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-300 cursor-pointer",
        className
      )}
    >
      <MicOff className="size-4" />
    </ComposerPrimitive.StopDictation>
  ) : (
    <ComposerPrimitive.Dictate
      type="button"
      aria-label="Speak to type"
      title="Speak to type"
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-xl border border-sky-border/70 bg-muted/40 text-cyan-700 hover:bg-cyan-500/10 hover:text-cyan-700 dark:text-cyan-300 dark:hover:text-cyan-200 cursor-pointer",
        className
      )}
    >
      <AudioLines className="size-4" />
    </ComposerPrimitive.Dictate>
  );
}

export default VoiceDictationButton;
