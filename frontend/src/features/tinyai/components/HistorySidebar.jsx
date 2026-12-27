import { useState } from 'react';
import { ThreadListItemPrimitive, ThreadListPrimitive } from '@assistant-ui/react';
import { MessageSquare, Plus, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { cn } from '@/lib/cn';
import { formatIstDateTime } from '@/lib/datetime';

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
    <ThreadListPrimitive.Root className="flex h-full min-h-0 flex-col gap-3">
      <ThreadListPrimitive.New asChild onClick={onSelect}>
        <Button type="button" className="w-full">
          <Plus aria-hidden="true" />
          New session
        </Button>
      </ThreadListPrimitive.New>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-zinc-700" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search sessions"
          aria-label="Search sessions"
          className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-2 pl-9 text-xs text-black focus:ring-2 focus:ring-indigo-500 focus:outline-none"
        />
      </div>
      <h2 className="px-1 text-[11px] font-semibold tracking-wide text-zinc-700 uppercase">Recent sessions</h2>
      <div className="erp-scroll min-h-0 flex-1 space-y-1 overflow-y-auto">
        <ThreadListPrimitive.Items>
          {({ threadListItem }) => {
            const session = shown.find((item) => item.id === threadListItem.id);
            if (!session) return null;
            const active = session.id === activeId;
            return (
              <ThreadListItemPrimitive.Root
                className={cn(
                  'group flex items-center rounded-lg border border-transparent hover:bg-indigo-50',
                  active && 'border-indigo-200 bg-indigo-50',
                )}
              >
                <ThreadListItemPrimitive.Trigger
                  onClick={onSelect}
                  title={session.title}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-left focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
                >
                  <MessageSquare className={cn('size-4 shrink-0 text-zinc-700', active && 'text-indigo-600')} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-black">
                      <ThreadListItemPrimitive.Title />
                    </span>
                    <span className="block text-[10px] text-zinc-700">{formatIstDateTime(session.updatedAt)}</span>
                  </span>
                </ThreadListItemPrimitive.Trigger>
                <button
                  type="button"
                  onClick={() => setDeleting(session)}
                  aria-label={`Delete session ${session.title}`}
                  className="mr-1 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-700 hover:bg-rose-50 hover:text-rose-700 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </ThreadListItemPrimitive.Root>
            );
          }}
        </ThreadListPrimitive.Items>
        {shown.length === 0 && (
          <p className="px-1 py-2 text-xs text-zinc-700">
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
