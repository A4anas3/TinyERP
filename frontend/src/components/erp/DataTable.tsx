import { Fragment, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { PageResponse } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { EmptyState, FilteredEmptyState, LoadingSkeleton } from './States';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortField?: string;
  align?: 'left' | 'right' | 'center';
  className?: string;
  render: (row: T) => ReactNode;
  hideOnCard?: boolean;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  hasFilters?: boolean;
  onClearFilters?: () => void;
  onRowClick?: (row: T) => void;
  sortField?: string;
  sortDir?: 'asc' | 'desc';
  onSortChange?: (field: string, dir: 'asc' | 'desc') => void;
  pageInfo?: Pick<PageResponse<T>, 'page' | 'size' | 'totalItems' | 'totalPages'>;
  onPageChange?: (nextPage: number) => void;
  groupBy?: (row: T) => string;
  groupByLabel?: string;
  mobileCardRender?: (row: T) => ReactNode;
  className?: string;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  loading = false,
  emptyTitle = 'No records yet',
  emptyDescription = 'Records will appear here once created.',
  hasFilters = false,
  onClearFilters,
  onRowClick,
  sortField,
  sortDir = 'asc',
  onSortChange,
  pageInfo,
  onPageChange,
  groupBy,
  groupByLabel = 'This page',
  mobileCardRender,
  className,
}: DataTableProps<T>) {
  if (loading && data.length === 0) {
    return <LoadingSkeleton rows={6} />;
  }

  if (!loading && data.length === 0) {
    return hasFilters ? (
      <FilteredEmptyState onClearFilters={onClearFilters} />
    ) : (
      <EmptyState title={emptyTitle} description={emptyDescription} />
    );
  }

  const toggleSort = (field: string) => {
    if (!onSortChange) return;
    if (sortField === field) {
      onSortChange(field, sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      onSortChange(field, 'asc');
    }
  };

  const groups: Array<{ label: string; rows: T[] }> = (() => {
    if (!groupBy) return [{ label: '', rows: data }];
    const map = new Map<string, T[]>();
    for (const row of data) {
      const label = groupBy(row) || 'Unspecified';
      const bucket = map.get(label);
      if (bucket) {
        bucket.push(row);
      } else {
        map.set(label, [row]);
      }
    }
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  })();

  const fromIdx = pageInfo ? pageInfo.page * pageInfo.size + 1 : 1;
  const toIdx = pageInfo ? Math.min(pageInfo.totalItems, fromIdx + data.length - 1) : data.length;

  return (
    <div className={cn('rounded-lg border border-slate-200 bg-white shadow-xs', className)}>
      {groupBy && (
        <div className="flex items-center justify-between border-b border-slate-200 bg-amber-50/70 px-3 py-1.5 text-xs text-amber-950">
          <span className="font-semibold">Grouped locally ({groupByLabel})</span>
          <span>Counts reflect only the current page</span>
        </div>
      )}

      {/* Mobile card list (360px friendly) */}
      <div className="divide-y divide-slate-200 sm:hidden">
        {groups.map((group) => (
          <Fragment key={group.label || '__all'}>
            {group.label && (
              <div className="bg-slate-100 px-3 py-1.5 text-xs font-bold text-black">
                {group.label}{' '}
                <span className="font-normal text-slate-700">({group.rows.length} this page)</span>
              </div>
            )}
            {group.rows.map((row) => {
              const key = rowKey(row);
              return (
                <div
                  key={key}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  role={onRowClick ? 'button' : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  className={cn(
                    'p-3 text-xs',
                    onRowClick && 'cursor-pointer active:bg-indigo-50/50',
                  )}
                >
                  {mobileCardRender ? (
                    mobileCardRender(row)
                  ) : (
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                      {columns
                        .filter((col) => !col.hideOnCard)
                        .map((col) => (
                          <div key={col.key} className="min-w-0">
                            <dt className="text-[11px] font-medium text-slate-600">{col.header}</dt>
                            <dd className="truncate text-xs font-medium text-black">
                              {col.render(row)}
                            </dd>
                          </div>
                        ))}
                    </dl>
                  )}
                </div>
              );
            })}
          </Fragment>
        ))}
      </div>

      {/* Desktop dense ERP table inside its own horizontal scroll area */}
      <div className="erp-scroll hidden overflow-x-auto sm:block">
        <table className="w-full border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              {columns.map((col) => {
                const isSorted = col.sortField && sortField === col.sortField;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      'px-3 py-2.5 text-xs font-semibold text-zinc-900 whitespace-nowrap',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center',
                      col.className,
                    )}
                    aria-sort={
                      isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined
                    }
                  >
                    {col.sortField && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.sortField!)}
                        className={cn(
                          'inline-flex items-center gap-1 hover:text-indigo-700 cursor-pointer',
                          col.align === 'right' && 'ml-auto flex-row-reverse',
                        )}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {groups.map((group) => (
              <Fragment key={group.label || '__all'}>
                {group.label && (
                  <tr className="bg-slate-100">
                    <td
                      colSpan={columns.length}
                      className="px-3 py-1.5 text-xs font-bold text-black"
                    >
                      {group.label}{' '}
                      <span className="font-normal text-slate-700">
                        ({group.rows.length} this page)
                      </span>
                    </td>
                  </tr>
                )}
                {group.rows.map((row) => {
                  const key = rowKey(row);
                  return (
                    <tr
                      key={key}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      onKeyDown={
                        onRowClick
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onRowClick(row);
                              }
                            }
                          : undefined
                      }
                      tabIndex={onRowClick ? 0 : undefined}
                      className={cn(
                        'transition-colors',
                        onRowClick && 'cursor-pointer hover:bg-indigo-50/40 focus-visible:bg-indigo-50',
                      )}
                    >
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={cn(
                            'px-3 py-2.5 text-xs sm:text-sm text-black',
                            col.align === 'right' && 'text-right tabular-nums',
                            col.align === 'center' && 'text-center',
                            col.className,
                          )}
                        >
                          {col.render(row)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination bar */}
      {pageInfo && pageInfo.totalItems > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-800">
          <span className="tabular-nums">
            Showing <strong className="text-black">{fromIdx}</strong>–
            <strong className="text-black">{toIdx}</strong> of{' '}
            <strong className="text-black">{pageInfo.totalItems.toLocaleString('en-IN')}</strong>
          </span>
          {onPageChange && pageInfo.totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pageInfo.page <= 0}
                onClick={() => onPageChange(pageInfo.page - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Prev
              </Button>
              <span className="px-2 font-medium text-black tabular-nums">
                Page {pageInfo.page + 1} / {pageInfo.totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pageInfo.page + 1 >= pageInfo.totalPages}
                onClick={() => onPageChange(pageInfo.page + 1)}
                aria-label="Next page"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
