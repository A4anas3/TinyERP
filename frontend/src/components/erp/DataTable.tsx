import { Fragment, type ReactNode } from 'react';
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
import type { PageResponse } from '@/types/api';
import { Pagination } from './Pagination';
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

  return (
    <div className={cn('rounded-lg border border-border bg-card shadow-xs', className)}>
      {groupBy && (
        <div className="flex items-center justify-between border-b border-border bg-amber-50/70 px-3 py-1.5 text-xs text-amber-950">
          <span className="font-semibold">Grouped locally ({groupByLabel})</span>
          <span>Counts reflect only the current page</span>
        </div>
      )}

      {/* Mobile card list (360px friendly) */}
      <div className="divide-y divide-border sm:hidden">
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
      <div className="hidden sm:block">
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
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onRowClick(row);
                              }
                            }
                          : undefined
                      }
                      tabIndex={onRowClick ? 0 : undefined}
                      className={cn(
                        onRowClick && 'cursor-pointer hover:bg-accent/50 focus-visible:bg-accent',
                      )}
                    >
                      {columns.map((col) => (
                        <TableCell
                          key={col.key}
                          className={cn(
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
          page={pageInfo.page}
          pageSize={pageInfo.size}
          totalItems={pageInfo.totalItems}
          totalPages={pageInfo.totalPages}
          itemCount={data.length}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}
