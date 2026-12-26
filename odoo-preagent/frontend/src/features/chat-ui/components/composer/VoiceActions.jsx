import { Mic } from "lucide-react";
import { Link } from "react-router-dom";
import { VoiceDictationButton } from "./VoiceDictationButton";

export function VoiceActions({ mobile = false }) {
  const size = mobile ? "size-9" : "size-8";
  return (
    <>
      <VoiceDictationButton className={`${size} rounded-full`} />
      <Link
        to="/interview"
        aria-label="Open AI Interview"
        title="Open AI Interview"
        className={`grid ${size} shrink-0 place-items-center rounded-full border border-sky-border bg-muted/40 text-cyan-700 hover:bg-cyan-500/10 focus-visible:ring-2 focus-visible:ring-primary dark:text-cyan-300`}
      >
        <Mic className="size-4" aria-hidden="true" />
      </Link>
    </>
  );
}
