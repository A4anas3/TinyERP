import { useState } from 'react';
import { ThreadListItemPrimitive, ThreadListPrimitive } from '@assistant-ui/react';
import { AlertCircle, CheckCircle2, CircleStop, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { cn } from '@/lib/cn';
import { formatIstDate, formatIstTime } from '@/lib/datetime';
import { groupSessions, sessionStatus } from '../sessionGroups';

const STATUS = {
  running: { icon: Loader2, label: 'Generating...', iconClass: 'animate-spin text-indigo-600', textClass: 'font-medium text-indigo-700' },
  done: { icon: CheckCircle2, label: 'Done', iconClass: 'text-emerald-600' },
  stopped: { icon: CircleStop, label: 'Stopped', iconClass: 'text-zinc-700' },
  failed: { icon: AlertCircle, label: 'Failed', iconClass: 'text-rose-600', textClass: 'font-medium text-rose-700' },
};

function SessionRow({ session, active, group, onSelect, onDelete }) {
  const status = sessionStatus(session);
  const { icon: Icon, label, iconClass, textClass } = STATUS[status];
  const time = group === 'Older' ? formatIstDate(session.updatedAt) : formatIstTime(session.updatedAt);

  return (
    <ThreadListItemPrimitive.Root
      className={cn(
        'group flex items-center rounded-md border border-transparent hover:bg-indigo-50',
        active && 'border-indigo-200 bg-indigo-50',
      )}
    >
      <ThreadListItemPrimitive.Trigger
        onClick={onSelect}
        title={session.title}
        className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none lg:min-h-0"
      >
        <Icon className={cn('size-3.5 shrink-0', iconClass)} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs leading-4 font-medium text-black">
            <ThreadListItemPrimitive.Title />
          </span>
          <span className={cn('flex items-center gap-1 text-[10px] leading-3.5 text-zinc-700', textClass)}>
            {status === 'running' ? (
              <>
                {label}
                <span className="size-1.5 animate-pulse rounded-full bg-indigo-600" aria-hidden="true" />
              </>
            ) : (
              `${label} · ${time}`
            )}
          </span>
        </span>
      </ThreadListItemPrimitive.Trigger>
      <button
        type="button"
        onClick={() => onDelete(session)}
        aria-label={`Delete session ${session.title}`}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-700 hover:bg-rose-50 hover:text-rose-700 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none lg:size-7 lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100"
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
      </button>
    </ThreadListItemPrimitive.Root>
  );
}

export function HistorySidebar({ sessions, activeId, onSelect, onDelete }) {
  const [query, setQuery] = useState('');
  const [deleting, setDeleting] = useState(null);
  const search = query.trim().toLowerCase();
  const shown = sessions.filter(
    (session) =>
      session.title.toLowerCase().includes(search) ||
      session.messages.some((message) => message.text.toLowerCase().includes(search)),
  );

  return (
    <ThreadListPrimitive.Root className="flex h-full min-h-0 flex-col gap-2">
      <ThreadListPrimitive.New asChild onClick={onSelect}>
        <Button type="button" size="sm" className="w-full">
          <Plus aria-hidden="true" />
          New session
        </Button>
      </ThreadListPrimitive.New>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-zinc-700" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search sessions"
          aria-label="Search sessions"
          className="h-8 w-full rounded-md border border-slate-300 bg-white pr-2 pl-8 text-xs text-black focus:ring-2 focus:ring-indigo-500 focus:outline-none"
        />
      </div>
      <div className="erp-scroll min-h-0 flex-1 space-y-2 overflow-y-auto">
        {groupSessions(shown).map(({ label, items }) => (
          <section key={label} aria-label={label}>
            <h2 className="px-1.5 pb-0.5 text-[10px] font-semibold tracking-wide text-zinc-700 uppercase">{label}</h2>
            {/* Items always walks every thread, so each group draws only its own. */}
            <ThreadListPrimitive.Items>
              {({ threadListItem }) => {
                const session = items.find((item) => item.id === threadListItem.id);
                if (!session) return null;
                return (
                  <SessionRow
                    session={session}
                    active={session.id === activeId}
                    group={label}
                    onSelect={onSelect}
                    onDelete={setDeleting}
                  />
                );
              }}
            </ThreadListPrimitive.Items>
          </section>
        ))}
        {shown.length === 0 && (
          <p className="px-1.5 py-1 text-xs text-zinc-700">
            {search ? 'No sessions match.' : 'Your sessions will appear here.'}
          </p>
        )}
      </div>
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete session?"
        description={deleting?.title}
        confirmLabel="Delete"
        dismissLabel="Keep"
        tone="danger"
        onConfirm={() => {
          onDelete(deleting.id);
          setDeleting(null);
        }}
      />
    </ThreadListPrimitive.Root>
  );
}
