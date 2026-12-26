import { useState } from 'react';
import { AlertTriangle, Bell, Check, CheckCheck, RefreshCw } from 'lucide-react';
import { useNotifications } from '@/context/NotificationContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DateTime } from '@/components/erp/DateTime';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';

export function NotificationsPage() {
  const { items, unreadCount, loading, error, refresh, markAsRead } = useNotifications();
  const { pushToast } = useToast();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visibleItems = unreadOnly ? items.filter((item) => !item.readAt) : items;

  const handleMarkRead = async (id: string) => {
    setBusyId(id);
    try {
      await markAsRead(id);
    } catch (err) {
      pushToast({
        title: 'Could not mark notification as read',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      <ModuleHeader
        title="Notifications"
        subtitle="Inbox polls automatically every 20 seconds while this tab is visible."
        count={unreadCount}
        countLabel="unread"
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={unreadOnly ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setUnreadOnly((prev) => !prev)}
            >
              {unreadOnly ? 'Showing unread' : 'Filter unread'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={loading}
              onClick={() => void refresh()}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
          </div>
        }
      />

      {error && <ErrorState error={new Error(error)} onRetry={() => void refresh()} />}

      {loading && items.length === 0 ? (
        <LoadingSkeleton rows={5} />
      ) : visibleItems.length === 0 ? (
        <EmptyState
          title={unreadOnly ? 'All caught up!' : 'No notifications yet'}
          description={
            unreadOnly
              ? 'You have no unread notifications.'
              : 'Important alerts, reminders, and updates will appear here.'
          }
          icon={unreadOnly ? <CheckCheck className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
        />
      ) : (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white shadow-xs">
          {visibleItems.map((item) => {
            const isUnread = !item.readAt;
            const isUrgent = item.priority === 'URGENT';
            return (
              <li
                key={item.id}
                className={cn(
                  'flex flex-col gap-2 p-3.5 sm:flex-row sm:items-start sm:justify-between',
                  isUnread && 'bg-indigo-50/35',
                  isUrgent && isUnread && 'border-l-4 border-l-rose-600',
                )}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isUrgent && (
                      <Badge tone="danger" icon={<AlertTriangle className="h-3 w-3" />}>
                        Urgent
                      </Badge>
                    )}
                    {isUnread && <Badge tone="primary">Unread</Badge>}
                    <Badge tone="neutral">{item.channel}</Badge>
                    <span className="text-[11px] text-slate-600">
                      <DateTime value={item.createdAt} mode="datetime" showTz />
                    </span>
                  </div>
                  <h2 className="text-sm font-bold text-black">{item.title}</h2>
                  <p className="text-xs text-slate-800">{item.body}</p>
                </div>

                {isUnread && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={busyId === item.id}
                    onClick={() => void handleMarkRead(item.id)}
                    className="shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark read
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
