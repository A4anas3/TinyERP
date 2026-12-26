export const practiceExpiredNotice = "This timed practice window has expired. Please ask the model to generate the test again.";
export const capacityNotice = "TinyERP Copilot is at capacity right now. Please try again in a few minutes.";

// Older responses may still be in a session or a replay buffer.
export function isCapacityFallback(text) {
  if (typeof text !== "string") return false;
  const value = text.trim();
  return value === capacityNotice ||
    (value.startsWith("## TinyERP Operations Guidance") &&
      value.includes("Our detailed multi-agent evaluation pipeline experienced a momentary"));
}

export function chatErrorNotice(message, status) {
  const text = typeof message === "string" ? message.trim() : "";
  if (status === 400 && text === "Attach an image file or base64 image to use Strands.") {
    return "The image link couldn’t be read. Attach the image as a file and send a new message.";
  }
  if (text === "Please upload clearer, numbered photos of your answers and try again.") return text;
  if (status === 410) return practiceExpiredNotice;
  if (status === 401) return "Please sign in again to continue.";
  if (status === 403) return "You don’t have access to this request.";
  if (status === 404) return "This request is no longer available.";
  if (/^Your daily token limit/i.test(text)) return "You’ve reached your daily limit. Please try again in 24 hours.";
  if (/^The AI service has reached its daily capacity/i.test(text)) return "Daily capacity reached. Please try again tomorrow.";
  if (/^Too many (?:agent runs started|requests)\./i.test(text)) {
    return "Too many requests. Please wait a minute and try again.";
  }
  if (status === 429 || status >= 500) return capacityNotice;
  if (status === 408 || /timed out|run time limit/i.test(text)) {
    return "This request timed out. Please try again in a few minutes.";
  }
  if (/was interrupted/i.test(text)) return "This request was interrupted. Please try again.";
  if (/failed to fetch|network error|couldn.t reconnect|unable to connect/i.test(text)) {
    return "Connection lost. Check your connection and try again.";
  }
  // Keep actionable input errors, but never display raw execution failures.
  if ([400, 409, 413, 415, 422].includes(status) && text && !/strands|agent|litellm/i.test(text)) {
    return text;
  }
  return capacityNotice;
}
