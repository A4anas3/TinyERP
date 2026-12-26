// "offline", "slow" (2G only) or "ok". Uses the browser's own estimate; never
// download a test file to measure bandwidth.
export function connectionState({ onLine, connection } = {}) {
  if (onLine === false) return "offline";
  return ["slow-2g", "2g"].includes(connection?.effectiveType) ? "slow" : "ok";
}

// Static image only on 2G or offline. Every other connection plays video.
export function canPlayVideo(device) {
  return connectionState(device) === "ok";
}
