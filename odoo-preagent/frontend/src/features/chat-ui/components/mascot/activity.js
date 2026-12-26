// Both model tiers expose their live progress as assistant-ui message parts.
// Return a primitive so a stream of text deltas doesn't rerender the player.
export function chatActivity({ thread, composer }) {
  const last = thread.messages.at(-1);
  if (thread.isRunning) {
    if (last?.role === "assistant" && last.parts.some(isLiveSearch)) return "search";
    return "busy";
  }

  if (composer.text) return "typing";
  if (!last) return "welcome";
  return last.role === "assistant" && last.status?.type === "complete" ? "complete" : "idle";
}

function isLiveSearch(part) {
  if (part.type !== "tool-call" || part.result !== undefined || part.isError) return false;
  if (part.toolName === "__agent_step__") {
    return part.args?.status === "running" &&
      (part.args.kind === "search" || /search|retriev/i.test(part.args.sourceTool));
  }
  return part.status?.type === "running" && /search|retriev/i.test(part.toolName);
}

export function isBusy(activity) {
  return activity === "busy" || activity === "search";
}

export function busyClip(activity, previous, random = Math.random()) {
  if (activity === "search") {
    if (previous === "search") return "inspect";
    if (previous === "inspect") return "search";
    return random < 0.75 ? "search" : "inspect";
  }
  // Alternate during longer replies. Only choose a new video at clip boundaries.
  if (previous === "search" || previous === "inspect") return "working";
  if (previous !== "working" && random < 0.5) return "working";
  return random < 0.9 ? "search" : "inspect";
}

export function reaction(activity, previousActivity, random = Math.random()) {
  if (isBusy(activity)) {
    if (previousActivity === "search") return "working";
    return busyClip(activity, null, random);
  }
  if (activity === "typing") return "working";
  if (activity === "welcome" && previousActivity !== "typing") return random < 0.5 ? "flight" : "wake";
  if (activity === "complete" && isBusy(previousActivity)) {
    if (random < 0.6) return "happy";
    if (random < 0.8) return "dance";
    if (random < 0.9) return "celebrate";
    if (random < 0.95) return "chef";
    return "gift";
  }
  return "idle";
}

// Every clip has a matching still (public/mascot/<clip>.webp). Only idle is shared.
export const posters = {
  idle: "idle", search: "search", inspect: "inspect", working: "working",
  flight: "flight", wake: "wake", sleep: "sleep",
  happy: "happy", dance: "dance", celebrate: "celebrate", chef: "chef", gift: "gift",
};
