/** TinyAI chat history, kept in this browser per signed-in user. */
const PREFIX = 'fg:tinyai:sessions:';
const MAX_SESSIONS = 30;

const storageKey = (userId) => `${PREFIX}${userId}`;

function restoreMessage(message) {
  // Without a run id there is nothing to reconnect to after a page reload.
  if (message.status === 'running' && !message.runId) {
    return { ...message, status: 'failed', error: 'This answer was interrupted. Please ask again.' };
  }
  return message;
}

export function loadSessions(userId) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey(userId)) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((item) => typeof item?.id === 'string' && Array.isArray(item.messages))
      .map((item) => ({ ...item, messages: item.messages.map(restoreMessage) }));
  } catch {
    return [];
  }
}

export function saveSessions(userId, sessions) {
  // Attached images stay in memory only: they are large and would fill browser storage.
  let recent = sessions.slice(0, MAX_SESSIONS).map((session) => ({
    ...session,
    messages: session.messages.map(({ images: _images, ...message }) => message),
  }));
  while (recent.length > 0) {
    try {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(recent));
      return;
    } catch {
      // Storage full or blocked: keep the newest half.
      recent = recent.slice(0, Math.floor(recent.length / 2));
    }
  }
  try {
    window.localStorage.removeItem(storageKey(userId));
  } catch {
    // Storage blocked: the chat still works for this visit.
  }
}
