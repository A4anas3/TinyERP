import type { ReactNode } from 'react';
import { AlertCircle, Clock, MessageSquarePlus, PhoneCall, StickyNote, History } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DateTime } from './DateTime';

export type ActivityType = 'follow_up' | 'history' | 'call' | 'lesson_note' | 'event';

export interface ActivityEntry {
  id: string;
  type: ActivityType;
  title: string;
  body?: string;
  author?: string | null;
  occurredAt: string;
  nextActivityAt?: string | null;
  isOverdue?: boolean;
  isPrivateNote?: boolean;
}

export interface ActivityPanelProps {
  title?: string;
  items: ActivityEntry[];
  onAddFollowUp?: () => void;
  addFollowUpLabel?: string;
  emptyText?: string;
  headerExtra?: ReactNode;
  className?: string;
}

function getActivityIcon(type: ActivityType) {
  switch (type) {
    case 'call':
      return <PhoneCall className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />;
    case 'lesson_note':
      return <StickyNote className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />;
    case 'history':
      return <History className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />;
    case 'follow_up':
    case 'event':
    default:
      return <Clock className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />;
  }
}

/**
 * Chatter panel built strictly from real follow-ups, history, call logs, lesson notes, and events.
 * Offers only supported actions (e.g., Add follow-up). There is no generic comment API.
 */
export function ActivityPanel({
  title = 'Activity & History',
  items,
  onAddFollowUp,
  addFollowUpLabel = 'Add follow-up',
  emptyText = 'No activity recorded yet.',
  headerExtra,
  className,
}: ActivityPanelProps) {
  return (
    <div className={cn('rounded-lg border border-slate-200 bg-white shadow-xs', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wide text-black">{title}</h2>
        <div className="flex items-center gap-1.5">
          {headerExtra}
          {onAddFollowUp && (
            <Button type="button" variant="secondary" size="sm" onClick={onAddFollowUp}>
              <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
              {addFollowUpLabel}
            </Button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-slate-600">{emptyText}</p>
      ) : (
        <ol className="divide-y divide-slate-100">
          {items.map((item) => (
            <li
              key={item.id}
              data-private-note={item.isPrivateNote ? 'true' : undefined}
              className={cn(
                'flex gap-2.5 px-3.5 py-3 text-xs',
                item.isPrivateNote && 'bg-amber-50/50',
              )}
            >
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50">
                {getActivityIcon(item.type)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <span className="font-semibold text-black">{item.title}</span>
                  <DateTime value={item.occurredAt} mode="datetime" className="text-[11px] text-slate-600" />
                </div>
                {item.author && (
                  <p className="text-[11px] text-slate-600">By {item.author}</p>
                )}
                {item.body && (
                  <p className="mt-1 whitespace-pre-wrap text-xs text-zinc-900">{item.body}</p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {item.isPrivateNote && <Badge tone="warning">Internal staff note</Badge>}
                  {item.isOverdue && (
                    <Badge tone="danger" icon={<AlertCircle className="h-3 w-3" />}>
                      Overdue
                    </Badge>
                  )}
                  {item.nextActivityAt && (
                    <span className="text-[11px] font-medium text-indigo-800">
                      Next: <DateTime value={item.nextActivityAt} mode="datetime" highlightOverdue />
                    </span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
