import { Fragment } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Pagination } from './Pagination';
import { EmptyState, FilteredEmptyState, LoadingSkeleton } from './States';

export function DataTable({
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
  pageSizeControl,
  groupBy,
  groupByLabel = 'This page',
  mobileCardRender,
  compact = false,
  className,
}) {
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

  const toggleSort = (field) => {
    if (!onSortChange) return;
    if (sortField === field) {
      onSortChange(field, sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      onSortChange(field, 'asc');
    }
  };

  const groups = (() => {
    if (!groupBy) return [{ label: '', rows: data }];
    const map = new Map();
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

  return (
    <div className={cn(
      'border-border bg-card',
      compact ? '@container/list border-t' : 'rounded-lg border shadow-xs',
      className,
    )}>
      {groupBy && (
        <div className="flex items-center justify-between border-b border-border bg-amber-50/70 px-3 py-1.5 text-xs text-amber-950">
          <span className="font-semibold">Grouped locally ({groupByLabel})</span>
          <span>Counts reflect only the current page</span>
        </div>
      )}

      {/* Mobile card list (360px friendly) */}
      <div className={cn('divide-y divide-border', compact ? '@min-[44rem]/list:hidden' : 'sm:hidden')}>
        {groups.map((group) => (
          <Fragment key={group.label || '__all'}>
            {group.label && (
              <div className="bg-muted px-3 py-1.5 text-xs font-bold text-foreground">
                {group.label}{' '}
                <span className="font-normal text-muted-foreground">({group.rows.length} this page)</span>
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
                          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  role={onRowClick ? 'button' : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  className={cn(
                    'text-xs',
                    compact ? 'px-2.5 py-2' : 'p-3',
                    onRowClick && 'cursor-pointer active:bg-accent/60',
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
                            <dt className="text-[11px] font-medium text-muted-foreground">{col.header}</dt>
                            <dd className="truncate text-xs font-medium text-foreground">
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

      {/* Desktop dense ERP table using shadcn/ui Table primitives */}
      <div className={cn('hidden', compact ? '@min-[44rem]/list:block' : 'sm:block')}>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((col) => {
                const isSorted = col.sortField && sortField === col.sortField;
                return (
                  <TableHead
                    key={col.key}
                    scope="col"
                    className={cn(
                      compact && 'px-2.5 py-1.5 text-muted-foreground @max-[58rem]/list:px-1.5',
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
                        onClick={() => toggleSort(col.sortField)}
                        className={cn(
                          'inline-flex items-center gap-1 hover:text-primary cursor-pointer',
                          col.align === 'right' && 'ml-auto flex-row-reverse',
                        )}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((group) => (
              <Fragment key={group.label || '__all'}>
                {group.label && (
                  <TableRow className="bg-muted hover:bg-muted">
                    <TableCell colSpan={columns.length} className="py-1.5 text-xs font-bold">
                      {group.label}{' '}
                      <span className="font-normal text-muted-foreground">
                        ({group.rows.length} this page)
                      </span>
                    </TableCell>
                  </TableRow>
                )}
                {group.rows.map((row) => {
                  const key = rowKey(row);
                  return (
                    <TableRow
                      key={key}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      onKeyDown={
                        onRowClick
                          ? (e) => {
                              if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                                e.preventDefault();
                                onRowClick(row);
                              }
                            }
                          : undefined
                      }
                      tabIndex={onRowClick ? 0 : undefined}
                      className={cn(
                        compact && 'h-9',
                        onRowClick && 'cursor-pointer hover:bg-accent/50 focus-visible:bg-accent',
                      )}
                    >
                      {columns.map((col) => (
                        <TableCell
                          key={col.key}
                          className={cn(
                            compact && 'px-2.5 py-1 sm:text-[13px] sm:leading-4 @max-[58rem]/list:px-1.5',
                            col.align === 'right' && 'text-right tabular-nums',
                            col.align === 'center' && 'text-center',
                            col.className,
                          )}
                        >
                          {col.render(row)}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Pagination bar */}
      {pageInfo && (
        <Pagination
          className={compact ? 'px-2.5 py-1.5' : undefined}
          page={pageInfo.page}
          pageSize={pageInfo.size}
          totalItems={pageInfo.totalItems}
          totalPages={pageInfo.totalPages}
          itemCount={data.length}
          pageSizeControl={pageSizeControl}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}
