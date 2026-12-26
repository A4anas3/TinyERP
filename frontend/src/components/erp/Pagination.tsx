import { cn } from '@/lib/utils';
import {
  Pagination as ShadcnPagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';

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
 * Built on shadcn/ui Pagination primitives.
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
    <ShadcnPagination
      aria-label="Pagination"
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/40 px-3 py-2 text-xs text-foreground',
        className,
      )}
    >
      <span className="tabular-nums text-muted-foreground">
        Showing <strong className="text-foreground">{fromIdx}</strong>–
        <strong className="text-foreground">{toIdx}</strong> of{' '}
        <strong className="text-foreground">{totalItems.toLocaleString('en-IN')}</strong>
      </span>
      {onPageChange && totalPages > 1 && (
        <PaginationContent className="gap-1.5">
          <PaginationItem>
            <PaginationPrevious
              disabled={page <= 0}
              onClick={() => onPageChange(page - 1)}
            />
          </PaginationItem>
          <PaginationItem>
            <span className="px-2 font-medium text-foreground tabular-nums">
              Page {page + 1} / {totalPages}
            </span>
          </PaginationItem>
          <PaginationItem>
            <PaginationNext
              disabled={page + 1 >= totalPages}
              onClick={() => onPageChange(page + 1)}
            />
          </PaginationItem>
        </PaginationContent>
      )}
    </ShadcnPagination>
  );
}
