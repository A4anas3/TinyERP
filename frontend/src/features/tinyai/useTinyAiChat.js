import { useCallback, useEffect, useRef, useState } from 'react';
import { generateRequestKey } from '@/lib/requestKey';
import { followRun, tinyAiService } from '@/services/tinyai';
import { loadSessions, saveSessions } from './chatStorage';

const TITLE_LENGTH = 60;
const FINAL_STATUS = {
  'run.completed': 'done',
  'run.cancelled': 'stopped',
  'run.failed': 'failed',
};

const newSessionId = () => generateRequestKey('chat');

// Kept in memory as well, so leaving the page does not lose attached images or a run being started.
let savedChat = null;

export function resetSavedChat() {
  savedChat = null;
}

function initialChat(userId) {
  if (savedChat?.userId === userId) return savedChat;
  return { userId, activeId: newSessionId(), sessions: loadSessions(userId) };
}

function applyStep(message, payload) {
  if (payload.kind === 'todos') return { ...message, todos: payload.todos ?? [] };
  const step = {
    id: payload.step_id,
    kind: payload.kind,
    tool: payload.tool_name,
    title: payload.title,
    detail: payload.detail,
    status: payload.status,
    durationMs: payload.duration_ms,
  };
  const known = message.steps.some((item) => item.id === step.id);
  return {
    ...message,
    steps: known
      ? message.steps.map((item) => (item.id === step.id ? step : item))
      : [...message.steps, step],
  };
}

/** Folds one server event into the assistant message it belongs to. */
export function applyRunEvent(message, { event_type: type, payload = {}, timestamp }) {
  if (type === 'run.started') return { ...message, startedAt: timestamp };
  if (type === 'task.progress') return applyStep(message, payload);
  if (type === 'assistant.message') {
    return { ...message, text: payload.content ?? '', actions: payload.actions ?? null };
  }
  if (!FINAL_STATUS[type]) return message;
  const finished = { ...message, status: FINAL_STATUS[type] };
  if (timestamp && message.startedAt) {
    finished.durationMs = Math.round((timestamp - message.startedAt) * 1000);
  }
  if (type === 'run.failed') {
    finished.error = payload.error || 'TinyAI could not answer. Please try again.';
  }
  return finished;
}

const findRunning = (session) => session?.messages.find((item) => item.status === 'running');

export function useTinyAiChat(userId) {
  const [chat, setChat] = useState(() => initialChat(userId));
  const streamsRef = useRef(new Map());
  const busyRef = useRef(new Set());
  const mountedRef = useRef(false);

  useEffect(() => {
    savedChat = chat;
    saveSessions(chat.userId, chat.sessions);
  }, [chat]);

  const updateMessage = useCallback((sessionId, messageId, change) => {
    setChat((prev) => ({
      ...prev,
      sessions: prev.sessions.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              messages: session.messages.map((item) => (item.id === messageId ? change(item) : item)),
            }
          : session,
      ),
    }));
  }, []);

  const follow = useCallback(
    async (sessionId, messageId, runId) => {
      const controller = new AbortController();
      streamsRef.current.set(sessionId, controller);
      busyRef.current.add(sessionId);
      try {
        await followRun(runId, {
          signal: controller.signal,
          onEvent: (event) => updateMessage(sessionId, messageId, (item) => applyRunEvent(item, event)),
        });
      } catch (error) {
        updateMessage(sessionId, messageId, (item) => ({ ...item, status: 'failed', error: error.message }));
      } finally {
        if (streamsRef.current.get(sessionId) === controller) {
          streamsRef.current.delete(sessionId);
          busyRef.current.delete(sessionId);
        }
      }
    },
    [updateMessage],
  );

  const startAndFollow = useCallback(
    async (sessionId, message) => {
      busyRef.current.add(sessionId);
      try {
        // The message id is the submission id, so repeating this call returns the same run.
        const run = await tinyAiService.startRun({
          prompt: message.prompt,
          images: message.images,
          conversationId: sessionId,
          submissionId: message.id,
        });
        if (!mountedRef.current) return;
        if (!busyRef.current.has(sessionId)) {
          // The session was deleted while its run was starting.
          await tinyAiService.cancelRun(run.run_id);
          return;
        }
        updateMessage(sessionId, message.id, (item) => ({ ...item, runId: run.run_id }));
        await follow(sessionId, message.id, run.run_id);
      } catch (error) {
        busyRef.current.delete(sessionId);
        updateMessage(sessionId, message.id, (item) => ({ ...item, status: 'failed', error: error.message }));
      }
    },
    [follow, updateMessage],
  );

  // Reconnect to answers that were still running when the user left or reloaded this page.
  useEffect(() => {
    const streams = streamsRef.current;
    mountedRef.current = true;
    for (const session of savedChat?.sessions ?? []) {
      const pending = findRunning(session);
      if (pending?.runId) void follow(session.id, pending.id, pending.runId);
      else if (pending) void startAndFollow(session.id, pending);
    }
    return () => {
      mountedRef.current = false;
      for (const controller of streams.values()) controller.abort();
    };
  }, [follow, startAndFollow]);

  const { activeId } = chat;

  const send = useCallback(
    async (text, images = []) => {
      const prompt = text.trim();
      if (!prompt || busyRef.current.has(activeId)) return;
      const question = {
        id: generateRequestKey('question'),
        role: 'user',
        text: prompt,
        images,
        imageCount: images.length,
      };
      const answer = {
        id: generateRequestKey('answer'),
        role: 'assistant',
        text: '',
        steps: [],
        todos: [],
        status: 'running',
        prompt,
        images,
      };
      setChat((prev) => {
        const current = prev.sessions.find((item) => item.id === activeId) ?? {
          id: activeId,
          title: prompt.slice(0, TITLE_LENGTH),
          messages: [],
        };
        const updated = {
          ...current,
          updatedAt: new Date().toISOString(),
          messages: [...current.messages, question, answer],
        };
        return { ...prev, sessions: [updated, ...prev.sessions.filter((item) => item.id !== activeId)] };
      });
      await startAndFollow(activeId, answer);
    },
    [activeId, startAndFollow],
  );

  const active = chat.sessions.find((item) => item.id === activeId);
  const running = findRunning(active);

  const stop = useCallback(async () => {
    if (running?.runId) await tinyAiService.cancelRun(running.runId);
  }, [running?.runId]);

  const openSession = useCallback((id) => setChat((prev) => ({ ...prev, activeId: id })), []);
  const startNew = useCallback(() => openSession(newSessionId()), [openSession]);

  const deleteSession = useCallback(
    async (id) => {
      const runId = findRunning(chat.sessions.find((item) => item.id === id))?.runId;
      streamsRef.current.get(id)?.abort();
      streamsRef.current.delete(id);
      busyRef.current.delete(id);
      setChat((prev) => ({
        ...prev,
        activeId: prev.activeId === id ? newSessionId() : prev.activeId,
        sessions: prev.sessions.filter((item) => item.id !== id),
      }));
      if (runId) await tinyAiService.cancelRun(runId);
    },
    [chat.sessions],
  );

  const markActionDone = useCallback(
    (messageId, key) =>
      updateMessage(activeId, messageId, (item) => ({
        ...item,
        doneActions: [...(item.doneActions ?? []), key],
      })),
    [activeId, updateMessage],
  );

  const setWhatsAppResult = useCallback(
    (messageId, rowId, result) =>
      updateMessage(activeId, messageId, (item) => ({
        ...item,
        whatsAppResults: { ...item.whatsAppResults, [rowId]: result },
      })),
    [activeId, updateMessage],
  );

  return {
    sessions: chat.sessions,
    activeId,
    title: active?.title,
    messages: active?.messages ?? [],
    running,
    send,
    stop,
    startNew,
    openSession,
    deleteSession,
    markActionDone,
    setWhatsAppResult,
  };
}
