import { resolveApiUrl } from '@/config/env';
import type { PageResponse } from '@/types/api';
import type { NotificationResponse } from '@/types/shared';
import { getAccessToken, schoolApi } from './api';

export const notificationService = {
  list: (params: { unreadOnly?: boolean; page?: number; size?: number; sort?: string }, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<NotificationResponse>>(
      '/api/v1/notifications',
      {
        unreadOnly: params.unreadOnly ?? false,
        page: params.page ?? 0,
        size: params.size ?? 20,
        sort: params.sort,
      },
      signal,
    ),

  markRead: (id: string) =>
    schoolApi.post<NotificationResponse>(`/api/v1/notifications/${encodeURIComponent(id)}/read`),
};

/**
 * Authenticated fetch-based SSE reader for /api/v1/notifications/stream (OWNER/STAFF only).
 * Automatically reconnects with exponential backoff and ignores aborted/stopped sessions.
 */
export function openUrgentNotificationStream(options: {
  onNotification: (item: NotificationResponse) => void;
  onError?: (err: unknown) => void;
}): () => void {
  let stopped = false;
  let attempt = 0;
  let activeController: AbortController | null = null;
  let retryTimer: number | null = null;

  const scheduleReconnect = () => {
    if (stopped) return;
    attempt += 1;
    const delayMs = Math.min(30_000, 2_000 * 2 ** Math.min(attempt - 1, 4));
    retryTimer = window.setTimeout(connect, delayMs);
  };

  const connect = async () => {
    if (stopped) return;
    const token = getAccessToken();
    if (!token) return;

    activeController = new AbortController();
    try {
      const response = await fetch(resolveApiUrl('/api/v1/notifications/stream', 'school'), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
        },
        signal: activeController.signal,
      });

      if (!response.ok || !response.body) {
        if (response.status === 401 || response.status === 403) {
          return;
        }
        throw new Error(`SSE stream failed with ${response.status}`);
      }

      attempt = 0;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!stopped) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          let eventName = 'message';
          const dataLines: string[] = [];
          for (const line of block.split(/\r?\n/)) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }
          if (eventName === 'urgent-notification' && dataLines.length > 0) {
            try {
              const payload = JSON.parse(dataLines.join('\n')) as NotificationResponse;
              if (payload?.id) {
                options.onNotification(payload);
              }
            } catch {
              // Ignore malformed event chunk
            }
          }
        }
      }

      if (!stopped) {
        scheduleReconnect();
      }
    } catch (err) {
      if (stopped || activeController?.signal.aborted) return;
      options.onError?.(err);
      scheduleReconnect();
    }
  };

  void connect();

  return () => {
    stopped = true;
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
    activeController?.abort();
  };
}
