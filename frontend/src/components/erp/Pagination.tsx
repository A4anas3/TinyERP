import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';

export interface PaginationProps {
  /** Zero-based current page index (matches backend PageResponse.page) */
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  /** Number of rows currently rendered on this page (optional; defaults to pageSize) */
  itemCount?: number;
  onPageChange?: (nextPage: number) => void;
  className?: string;
}

/**
 * Reusable zero-indexed pagination bar matching backend PageResponse contracts.
 */
export function Pagination({
  page,
  pageSize,
  totalItems,
  totalPages,
  itemCount,
  onPageChange,
  className,
}: PaginationProps) {
  if (totalItems <= 0) return null;

  const fromIdx = page * pageSize + 1;
  const shownCount = itemCount ?? Math.min(pageSize, Math.max(0, totalItems - page * pageSize));
  const toIdx = Math.min(totalItems, fromIdx + Math.max(0, shownCount) - 1);

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-800',
        className,
      )}
    >
      <span className="tabular-nums">
        Showing <strong className="text-black">{fromIdx}</strong>–
        <strong className="text-black">{toIdx}</strong> of{' '}
        <strong className="text-black">{totalItems.toLocaleString('en-IN')}</strong>
      </span>
      {onPageChange && totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={page <= 0}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Prev
          </Button>
          <span className="px-2 font-medium text-black tabular-nums">
            Page {page + 1} / {totalPages}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={page + 1 >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      )}
    </nav>
  );
}
