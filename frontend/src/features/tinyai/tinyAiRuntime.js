import { useMemo } from 'react';
import { SimpleImageAttachmentAdapter, useExternalStoreRuntime } from '@assistant-ui/react';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const MESSAGE_STATUS = {
  running: { type: 'running' },
  done: { type: 'complete', reason: 'stop' },
  stopped: { type: 'incomplete', reason: 'cancelled' },
  failed: { type: 'incomplete', reason: 'error' },
};

class ImageAdapter extends SimpleImageAttachmentAdapter {
  accept = 'image/jpeg,image/png,image/webp';

  async add({ file }) {
    if (file.size > MAX_IMAGE_BYTES) throw new Error('Images must be 5 MB or less.');
    return super.add({ file });
  }
}

/**
 * Describes a saved TinyAI message as assistant-ui parts: steps are tool calls, and the task
 * checklist and action buttons are data parts. The page reads the original from `custom.source`.
 */
export function toThreadMessage(message) {
  const base = { id: message.id, role: message.role, metadata: { custom: { source: message } } };
  if (message.role === 'user') return { ...base, content: [{ type: 'text', text: message.text }] };

  const content = [];
  if (message.todos?.length) content.push({ type: 'data', name: 'todos', data: message.todos });
  for (const step of message.steps) {
    content.push({
      type: 'tool-call',
      toolCallId: `${message.id}:${step.id}`,
      toolName: step.tool || 'tool',
      args: {},
      artifact: step,
      isError: step.status === 'failed',
      ...(step.status === 'running' ? {} : { result: step.status }),
    });
  }
  if (message.text) content.push({ type: 'text', text: message.text });
  if (message.status === 'done' && message.actions) {
    content.push({ type: 'data', name: 'actions', data: message.actions });
  }
  return { ...base, content, status: MESSAGE_STATUS[message.status] };
}

/** Connects assistant-ui to the /tinyerp/runs chat state held by useTinyAiChat. */
export function useTinyAiRuntime(chat, { onStopError }) {
  const { sessions, activeId } = chat;
  const attachments = useMemo(() => new ImageAdapter(), []);
  const threads = useMemo(
    () => sessions.map(({ id, title }) => ({ id, title, status: 'regular' })),
    [sessions],
  );

  return useExternalStoreRuntime({
    messages: chat.messages,
    convertMessage: toThreadMessage,
    isRunning: Boolean(chat.running),
    onNew: async ({ content, attachments: files = [] }) => {
      const text = content.filter((part) => part.type === 'text').map((part) => part.text).join('\n');
      const images = files
        .flatMap((file) => file.content)
        .filter((part) => part.type === 'image')
        .map((part) => part.image);
      // Not awaited: the answer keeps running after the composer is free again.
      void chat.send(text, images);
    },
    onCancel: () => chat.stop().catch(onStopError),
    adapters: {
      attachments,
      threadList: {
        threadId: activeId,
        threads,
        onSwitchToNewThread: chat.startNew,
        onSwitchToThread: chat.openSession,
        onDelete: chat.deleteSession,
      },
    },
  });
}
