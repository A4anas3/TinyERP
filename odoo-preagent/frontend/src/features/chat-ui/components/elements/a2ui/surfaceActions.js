export function replyText({ message, context = {} }) {
  const { prompt, label, message: detail, ...fields } = context;
  const heading = [message, prompt, detail, label].find((v) => typeof v === "string" && v.trim());
  const lines = Object.entries(fields)
    .filter(([, value]) => value != null && value !== "")
    .map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : value}`);
  return [heading, ...lines].filter(Boolean).join("\n").trim();
}

export function appendReply(aui, text) {
  const thread = aui.thread();
  if (typeof text !== "string" || !text.trim() || thread.getState().isRunning) return;
  thread.append({
    content: [{ type: "text", text: text.trim() }],
    runConfig: aui.composer().getState().runConfig,
  });
}
