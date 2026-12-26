import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuiState } from "@assistant-ui/react";
import { busyClip, chatActivity, isBusy, posters, reaction } from "./activity.js";
import { PipitContext } from "./pipitContext.js";
import { mascotStatus } from "./status.js";
import { useConnectionState } from "./useConnectionState.js";

const SLEEP_AFTER_MS = 20000;
// The wake clip is 8s. If it can't play (2G, blocked autoplay), still move on.
const WAKE_FALLBACK_MS = 9000;

export function PipitProvider({ children }) {
  const activity = useAuiState(chatActivity);
  const network = useConnectionState();
  const previous = useRef(null);
  const [clip, setClip] = useState("idle");
  const [panelRequested, setPanelRequested] = useState(false);

  useEffect(() => {
    const next = reaction(activity, previous.current);
    previous.current = activity;
    // Any activity while asleep wakes the chick up first ("Warming up").
    const active = activity === "typing" || isBusy(activity);
    setClip((current) => (current === "sleep" && active ? "wake" : next));
    if (active) return;

    const timer = setTimeout(() => setClip("sleep"), SLEEP_AFTER_MS);
    return () => clearTimeout(timer);
  }, [activity]);

  const finishClip = useCallback(() => {
    if (isBusy(activity)) setClip(busyClip(activity, clip));
    else setClip(activity === "typing" ? "working" : "idle");
  }, [activity, clip]);

  useEffect(() => {
    if (clip !== "wake") return;
    const timer = setTimeout(finishClip, WAKE_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [clip, finishClip]);

  const togglePanel = useCallback(() => setPanelRequested((open) => !open), []);
  const closePanel = useCallback(() => setPanelRequested(false), []);

  const value = useMemo(() => ({
    clip,
    poster: posters[clip],
    loop: clip !== "wake" && (clip === "idle" || clip === "sleep" || activity === "typing"),
    status: mascotStatus({ network, activity, clip }),
    finishClip,
    panelOpen: panelRequested,
    togglePanel,
    closePanel,
  }), [clip, activity, network, finishClip, panelRequested, togglePanel, closePanel]);

  return <PipitContext.Provider value={value}>{children}</PipitContext.Provider>;
}
