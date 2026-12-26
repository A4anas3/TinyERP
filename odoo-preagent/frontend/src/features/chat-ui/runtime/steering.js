// SSE may replay an acknowledgement or restore the final snapshot after a reconnect.
export function mergeSteering(entries, event) {
  if (event.status === "delivered") {
    return entries.map((entry) => entry.version === event.version ? { ...entry, delivered: true } : entry);
  }
  if (event.status !== "received" || !event.text || entries.some((item) => item.version === event.version)) {
    return entries;
  }
  return [...entries, { version: event.version, text: event.text }].sort((a, b) => a.version - b.version);
}

export function promptWithUpdates(prompt, entries) {
  return prompt + entries.map(({ text }) => "\n\nFollow-up: " + text).join("");
}

export function queuedText(item) {
  return item.parts.filter((part) => part.type === "text").map((part) => part.text).join("").trim();
}

export function canSteerDraft(draft) {
  return draft.canSend && !draft.quote && !draft.attachments.length &&
    draft.text.trim().length > 0 && draft.text.trim().length <= 4000;
}

// A retry after a timeout may be looking at a different worker. A missing
// run in that case doesn't prove the first request wasn't accepted.
export function shouldFollowUp(error, target) {
  if (target || error.steeringDeliveryUncertain) return false;
  const response = error.response;
  return response?.status === 404 || (response?.status === 409 &&
    response.data?.detail === "This run can no longer be steered. Send the message as a follow-up.");
}
