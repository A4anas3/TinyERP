import { resolveApiUrl } from '@/config/env';
import { getAccessToken, request } from './api';
import { AppError } from '@/types/api';

const FINISHED = new Set(['run.completed', 'run.failed', 'run.cancelled']);
const MAX_STREAM_ATTEMPTS = 4;

const runPath = (runId) => `/tinyerp/runs/${encodeURIComponent(runId)}`;

export const tinyAiService = {
  health: (signal) => request('/health', { mode: 'tinyai', requireAuth: false, signal }),

  startRun: ({ prompt, conversationId, submissionId, images }) =>
    request('/tinyerp/runs', {
      method: 'POST',
      mode: 'tinyai',
      body: {
        prompt,
        conversation_id: conversationId,
        submission_id: submissionId,
        ...(images?.length ? { images } : {}),
      },
    }),

  sendWhatsApp: (enquiryId, message) =>
    request(`/tinyerp/whatsapp/enquiries/${encodeURIComponent(enquiryId)}/messages`, {
      method: 'POST',
      mode: 'tinyai',
      body: { message },
    }),

  whatsAppStatus: (messageId, signal) =>
    request(`/tinyerp/whatsapp/messages/${encodeURIComponent(messageId)}`, { mode: 'tinyai', signal }),

  cancelRun: (runId) => request(`${runPath(runId)}/cancel`, { method: 'POST', mode: 'tinyai' }),
};

function parseEvent(block) {
  const data = block
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .join('\n');
  if (!data) return null;
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

async function wait(ms, signal) {
  await new Promise((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      window.clearTimeout(timer);
      resolve();
    }, { once: true });
  });
}

/**
 * Reads one run's events until it finishes. A dropped connection resumes after the last event
 * received, so nothing is lost or repeated. Resolves quietly when `signal` is aborted.
 */
export async function followRun(runId, { onEvent, signal }) {
  let lastEventId = '';
  let failures = 0;

  while (!signal.aborted) {
    try {
      const query = lastEventId ? `?last_event_id=${encodeURIComponent(lastEventId)}` : '';
      const response = await fetch(resolveApiUrl(`${runPath(runId)}/events${query}`, 'tinyai'), {
        headers: { Authorization: `Bearer ${getAccessToken()}`, Accept: 'text/event-stream' },
        signal,
      });
      if (response.status === 404) {
        throw new AppError({
          status: 404,
          code: 'RUN_LOST',
          message: 'TinyAI restarted and lost this answer. Please ask again.',
          source: 'tinyai',
        });
      }
      if (!response.ok || !response.body) throw new Error(`Stream failed: ${response.status}`);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() ?? '';
        for (const block of blocks) {
          const event = parseEvent(block);
          if (!event) continue;
          lastEventId = event.id;
          failures = 0;
          onEvent(event);
          if (FINISHED.has(event.event_type)) return;
        }
      }
      throw new Error('Stream ended early');
    } catch (error) {
      if (signal.aborted) return;
      failures += 1;
      if (error instanceof AppError) throw error;
      if (failures >= MAX_STREAM_ATTEMPTS) {
        throw new AppError({
          status: 0,
          code: 'STREAM_LOST',
          message: 'Lost the connection to TinyAI. Check your connection and try again.',
          source: 'network',
        });
      }
      await wait(1000 * failures, signal);
    }
  }
}
