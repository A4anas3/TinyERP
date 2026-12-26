import { useCallback, useEffect, useRef, useState } from 'react';
import { generateRequestKey } from '@/lib/requestKey';
import { followRun, tinyAiService } from '@/services/tinyai';

const emptyChat = (userId) => ({
  userId,
  conversationId: generateRequestKey('chat'),
  messages: [],
});

// Memory only, so the chat survives page changes but school data is never written to browser storage.
let savedChat = null;

export function resetSavedChat() {
  savedChat = null;
}

/** Folds one server event into the assistant message it belongs to. */
export function applyRunEvent(message, { event_type: type, payload = {} }) {
  switch (type) {
    case 'task.progress': {
      const step = { id: payload.step_id, title: payload.title, status: payload.status };
      const known = message.steps.some((item) => item.id === step.id);
      return {
        ...message,
        steps: known
          ? message.steps.map((item) => (item.id === step.id ? step : item))
          : [...message.steps, step],
      };
    }
    case 'assistant.message':
      return { ...message, text: payload.content ?? '' };
    case 'run.completed':
      return { ...message, status: 'done' };
    case 'run.cancelled':
      return { ...message, status: 'stopped' };
    case 'run.failed':
      return {
        ...message,
        status: 'failed',
        error: payload.error || 'TinyAI could not answer. Please try again.',
      };
    default:
      return message;
  }
}

export function useTinyAiChat(userId) {
  const [chat, setChat] = useState(() =>
    savedChat?.userId === userId ? savedChat : emptyChat(userId),
  );
  const streamRef = useRef(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(false);

  useEffect(() => {
    savedChat = chat;
  }, [chat]);

  const updateMessage = useCallback((id, change) => {
    setChat((prev) => ({
      ...prev,
      messages: prev.messages.map((item) => (item.id === id ? change(item) : item)),
    }));
  }, []);

  const follow = useCallback(
    async (messageId, runId) => {
      const controller = new AbortController();
      streamRef.current = controller;
      busyRef.current = true;
      try {
        await followRun(runId, {
          signal: controller.signal,
          onEvent: (event) => updateMessage(messageId, (item) => applyRunEvent(item, event)),
        });
      } catch (error) {
        updateMessage(messageId, (item) => ({ ...item, status: 'failed', error: error.message }));
      } finally {
        if (streamRef.current === controller) {
          streamRef.current = null;
          busyRef.current = false;
        }
      }
    },
    [updateMessage],
  );

  const startAndFollow = useCallback(
    async (message, conversationId) => {
      busyRef.current = true;
      try {
        // The message id is the submission id, so repeating this call returns the same run.
        const run = await tinyAiService.startRun({
          prompt: message.prompt,
          conversationId,
          submissionId: message.id,
        });
        if (!mountedRef.current) return;
        updateMessage(message.id, (item) => ({ ...item, runId: run.run_id }));
        await follow(message.id, run.run_id);
      } catch (error) {
        busyRef.current = false;
        updateMessage(message.id, (item) => ({ ...item, status: 'failed', error: error.message }));
      }
    },
    [follow, updateMessage],
  );

  // Reconnect to an answer that was still running when the user left this page.
  useEffect(() => {
    mountedRef.current = true;
    const pending = savedChat?.messages.find((item) => item.status === 'running');
    if (pending?.runId) void follow(pending.id, pending.runId);
    else if (pending) void startAndFollow(pending, savedChat.conversationId);
    return () => {
      mountedRef.current = false;
      streamRef.current?.abort();
    };
  }, [follow, startAndFollow]);

  const send = useCallback(
    async (text) => {
      const prompt = text.trim();
      if (!prompt || busyRef.current) return false;
      const answer = {
        id: generateRequestKey('answer'),
        role: 'assistant',
        text: '',
        steps: [],
        status: 'running',
        prompt,
      };
      setChat((prev) => ({
        ...prev,
        messages: [
          ...prev.messages,
          { id: generateRequestKey('question'), role: 'user', text: prompt },
          answer,
        ],
      }));
      await startAndFollow(answer, chat.conversationId);
      return true;
    },
    [chat.conversationId, startAndFollow],
  );

  const running = chat.messages.find((item) => item.status === 'running');

  const stop = useCallback(async () => {
    if (running?.runId) await tinyAiService.cancelRun(running.runId);
  }, [running?.runId]);

  const startNew = useCallback(() => {
    streamRef.current?.abort();
    streamRef.current = null;
    busyRef.current = false;
    setChat(emptyChat(userId));
  }, [userId]);

  return { messages: chat.messages, running, send, stop, startNew };
}
