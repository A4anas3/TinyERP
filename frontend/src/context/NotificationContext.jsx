import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { canPerformAction } from '@/permissions/permissions';
import { notificationService, openUrgentNotificationStream } from '@/services/notifications';

const NotificationContext = createContext(null);

const POLL_INTERVAL_MS = 20_000;

function mergeDedupe(
  existing,
  incoming,
) {
  const map = new Map();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const item of incoming) {
    map.set(item.id, item);
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export function NotificationProvider({ children }) {
  const { status, user } = useAuth();
  const { pushToast } = useToast();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const seenUrgentIdsRef = useRef(new Set());

  const isActive = status === 'authenticated' && user !== null;
  const canStreamUrgent = isActive && canPerformAction(user, 'urgentNotificationStream');

  const fetchLatest = useCallback(async () => {
    const [page, unreadPage] = await Promise.all([
      notificationService.list({ unreadOnly: false, page: 0, size: 20 }),
      notificationService.list({ unreadOnly: true, page: 0, size: 1 }),
    ]);
    return { page, unreadPage };
  }, []);

  const refresh = useCallback(async () => {
    if (!isActive) return;
    setLoading(true);
    try {
      const { page, unreadPage } = await fetchLatest();
      setItems((prev) => mergeDedupe(page.items, prev.filter((p) => p.readAt !== null)).slice(0, 40));
      setUnreadCount(unreadPage.totalItems);
      setError(null);
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [fetchLatest, isActive]);

  const markAsRead = useCallback(async (id) => {
    const updated = await notificationService.markRead(id);
    setItems((prev) => {
      const wasUnread = prev.some((item) => item.id === id && !item.readAt);
      const next = prev.map((item) => (item.id === id ? updated : item));
      if (wasUnread) {
        setUnreadCount((count) => Math.max(0, count - 1));
      }
      return next;
    });
  }, []);

  // Poll every 20 seconds while signed in and tab is visible
  useEffect(() => {
    if (!isActive) {
      seenUrgentIdsRef.current.clear();
      return;
    }

    let cancelled = false;
    const runPoll = async () => {
      try {
        const { page, unreadPage } = await fetchLatest();
        if (cancelled) return;
        setItems((prev) => mergeDedupe(page.items, prev.filter((p) => p.readAt !== null)).slice(0, 40));
        setUnreadCount(unreadPage.totalItems);
        setError(null);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load notifications.');
      }
    };

    void runPoll();

    const pollIfVisible = () => {
      if (document.visibilityState === 'visible') {
        void runPoll();
      }
    };

    const timer = window.setInterval(pollIfVisible, POLL_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runPoll();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchLatest, isActive]);

  // Urgent SSE stream for OWNER and STAFF with backoff & dedupe; polling continues if stream fails
  useEffect(() => {
    if (!canStreamUrgent) return;

    const closeStream = openUrgentNotificationStream({
      onNotification: (incoming) => {
        if (seenUrgentIdsRef.current.has(incoming.id)) return;
        seenUrgentIdsRef.current.add(incoming.id);
        setItems((prev) => {
          const isNew = !prev.some((item) => item.id === incoming.id);
          const merged = mergeDedupe(prev, [incoming]);
          if (isNew && !incoming.readAt) {
            setUnreadCount((count) => count + 1);
          }
          return merged;
        });
        pushToast({
          title: incoming.title || 'Urgent alert',
          description: incoming.body,
          tone: 'warning',
        });
      },
    });

    return closeStream;
  }, [canStreamUrgent, pushToast]);

  const value = useMemo(
    () => ({
      items: isActive ? items : [],
      unreadCount: isActive ? unreadCount : 0,
      loading: isActive ? loading : false,
      error: isActive ? error : null,
      lastSyncedAt: isActive ? lastSyncedAt : null,
      refresh,
      markAsRead,
    }),
    [isActive, items, unreadCount, loading, error, lastSyncedAt, refresh, markAsRead],
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within NotificationProvider');
  }
  return ctx;
}
