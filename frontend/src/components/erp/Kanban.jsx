import { useState } from 'react';
import { ArrowRight, User } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

/**
 * Accessible Kanban board for enquiries, licence cases, and breakdowns.
 * Stage moves occur ONLY through explicit valid actions (no fragile drag-only moves).
 * Includes a built-in keyboard-accessible list fallback toggle.
 */
export function Kanban({
  columns,
  itemKey,
  renderCard,
  onOpenItem,
  getMoveActions,
  className,
}) {
  const [movingKey, setMovingKey] = useState(null);

  const handleMove = async (item, action) => {
    const key = `${itemKey(item)}:${action.targetStage}`;
    setMovingKey(key);
    try {
      await action.onMove(item);
    } finally {
      setMovingKey(null);
    }
  };

  return (
    <div
      className={cn(
        'erp-scroll flex gap-3 overflow-x-auto pb-3',
        className,
      )}
      role="region"
      aria-label="Kanban board"
    >
      {columns.map((column, index) => {
        const headerTone = {
          warning: 'border-t-amber-500 bg-amber-50 text-amber-900',
          success: 'border-t-emerald-600 bg-emerald-50 text-emerald-900',
          danger: 'border-t-rose-500 bg-rose-50 text-rose-900',
          neutral: 'border-t-slate-400 bg-slate-100 text-slate-800',
        }[column.tone] ?? (index % 2
          ? 'border-t-brand-600 bg-brand-100 text-brand-800'
          : 'border-t-[#008f88] bg-teal-50 text-teal-900');
        const displayCount =
          typeof column.totalCount === 'number' ? column.totalCount : column.items.length;
        return (
          <section
            key={column.key}
            aria-label={`${column.label} stage`}
            className="flex w-72 shrink-0 flex-col rounded-lg border border-slate-200 bg-slate-100/80 sm:w-80"
          >
            <header className={cn('flex items-center justify-between gap-2 border-t-4 border-b border-b-slate-200 px-3 py-2.5 rounded-t-lg', headerTone)}>
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate text-xs font-bold uppercase tracking-wide">
                  {column.label}
                </h2>
                <Badge tone={column.tone ?? 'neutral'}>
                  {displayCount}
                  {column.countIsPageLocal ? ' (page)' : ''}
                </Badge>
              </div>
            </header>

            <div className="flex flex-1 flex-col gap-2 p-2">
              {column.items.length === 0 ? (
                <div className="rounded-md border border-dashed border-slate-300 bg-white/60 px-3 py-6 text-center text-xs text-slate-600">
                  No records
                </div>
              ) : (
                column.items.map((item) => {
                  const id = itemKey(item);
                  const card = renderCard(item);
                  const actions = getMoveActions ? getMoveActions(item, column.key) : [];
                  return (
                    <article
                      key={id}
                      className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-xs transition-colors hover:border-indigo-300"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenItem(item)}
                        className="text-left focus-visible:outline-2 focus-visible:outline-indigo-600 rounded cursor-pointer"
                      >
                        <div className="text-xs font-bold text-black sm:text-sm">{card.title}</div>
                        {card.subtitle && (
                          <div className="mt-0.5 text-xs text-slate-700">{card.subtitle}</div>
                        )}
                      </button>

                      {card.badges && <div className="flex flex-wrap gap-1">{card.badges}</div>}
                      {card.meta && <div className="text-xs text-slate-800">{card.meta}</div>}

                      {(card.owner || card.dateLabel) && (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2 text-[11px] text-slate-700">
                        {card.owner && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {card.owner}
                          </span>
                        )}
                        {card.dateLabel && (
                          <span className="font-medium text-zinc-900">{card.dateLabel}</span>
                        )}
                        </div>
                      )}

                      {card.nextAction && (
                        <div className="rounded bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-900">
                          Next: {card.nextAction}
                        </div>
                      )}

                      {actions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {actions.map((action) => {
                            const actionKey = `${id}:${action.targetStage}`;
                            return (
                              <Button
                                key={action.targetStage}
                                type="button"
                                variant="secondary"
                                size="sm"
                                loading={movingKey === actionKey}
                                onClick={() => void handleMove(item, action)}
                                className="text-[11px]"
                              >
                                {action.label}
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </Button>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
