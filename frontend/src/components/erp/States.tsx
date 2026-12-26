import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, RefreshCw, SearchX, ShieldOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppError } from '@/types/api';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';

export function LoadingSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4" aria-busy="true">
      <span className="sr-only">Loading content…</span>
      <Skeleton className="h-6 w-48" />
      <div className="space-y-2">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-4 py-10 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-700">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="text-sm font-semibold text-black">{title}</h3>
      {description && <p className="mt-1 max-w-md text-xs text-slate-700">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function FilteredEmptyState({
  onClearFilters,
  description = 'No records match your current search or filters.',
}: {
  onClearFilters?: () => void;
  description?: string;
}) {
  return (
    <EmptyState
      title="No matching records"
      description={description}
      icon={<SearchX className="h-5 w-5" aria-hidden="true" />}
      action={
        onClearFilters ? (
          <Button type="button" variant="secondary" size="sm" onClick={onClearFilters}>
            Clear filters
          </Button>
        ) : undefined
      }
    />
  );
}

export function ErrorState({
  error,
  title = 'Could not load data',
  onRetry,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
}) {
  const message =
    error instanceof Error ? error.message : 'An unexpected error occurred. Please try again.';
  const traceId = error instanceof AppError ? error.traceId : undefined;
  const code = error instanceof AppError ? error.code : undefined;

  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-lg border border-rose-300 bg-rose-50 p-4 text-rose-950 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-semibold text-rose-950">{title}</h3>
          <p className="mt-0.5 text-xs text-rose-900">{message}</p>
          {(code || traceId) && (
            <p className="mt-1 font-mono text-[11px] text-rose-800">
              {code && <span>Code: {code}</span>}
              {code && traceId && <span> · </span>}
              {traceId && <span>Trace ID: {traceId}</span>}
            </p>
          )}
        </div>
      </div>
      {onRetry && (
        <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </Button>
      )}
    </div>
  );
}

export function NoAccessState({
  title = 'No access',
  message = 'You do not have permission to view this page with your current role.',
  homePath = '/',
}: {
  title?: string;
  message?: string;
  homePath?: string;
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
        <ShieldOff className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="text-base font-bold text-black sm:text-lg">{title}</h2>
      <p className="mt-1.5 text-xs text-slate-700 sm:text-sm">{message}</p>
      <div className="mt-5">
        <Button asChild variant="primary" size="md">
          <Link to={homePath}>Go to my workspace</Link>
        </Button>
      </div>
    </div>
  );
}

export function StaleBanner({
  updatedLabel,
  onRefresh,
  refreshing = false,
}: {
  updatedLabel?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950"
    >
      <span>
        Showing cached data{updatedLabel ? ` from ${updatedLabel}` : ''}. Latest refresh failed or
        is pending.
      </span>
      {onRefresh && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={refreshing}
          onClick={onRefresh}
        >
          Refresh
        </Button>
      )}
    </div>
  );
}
