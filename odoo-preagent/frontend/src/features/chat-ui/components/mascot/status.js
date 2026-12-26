import { isBusy } from "./activity.js";

export const statusLabels = {
  offline: "Offline",
  slow: "Slow internet",
  warming: "Warming up",
  working: "Working",
  sleeping: "Sleeping",
  ready: "Ready",
};

// One label for the pill under the mascot. It replaces the old High/Low badge.
// network: "offline" | "slow" | "ok"   clip: the clip the mascot is showing now
export function mascotStatus({ network, activity, clip }) {
  if (network !== "ok") return network;
  if (clip === "wake") return "warming";
  if (isBusy(activity)) return "working";
  if (clip === "sleep") return "sleeping";
  return "ready";
}
