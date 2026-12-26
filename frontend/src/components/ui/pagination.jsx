import { ChevronLeftIcon, ChevronRightIcon, MoreHorizontalIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from './button';

function Pagination({ className, ...props }) {
  return (
    <nav
      role="navigation"
      aria-label="Pagination"
      data-slot="pagination"
      className={cn('flex items-center justify-center', className)}
      {...props}
    />
  );
}

function PaginationContent({ className, ...props }) {
  return (
    <ul
      data-slot="pagination-content"
      className={cn('flex flex-row items-center gap-1', className)}
      {...props}
    />
  );
}

function PaginationItem({ ...props }) {
  return <li data-slot="pagination-item" {...props} />;
}

function PaginationLink({
  className,
  isActive,
  size = 'sm',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      aria-current={isActive ? 'page' : undefined}
      data-slot="pagination-link"
      data-active={isActive}
      className={cn(
        buttonVariants({
          variant: isActive ? 'outline' : 'ghost',
          size,
        }),
        className,
      )}
      {...props}
    />
  );
}

function PaginationPrevious({
  className,
  children,
  ...props
}) {
  return (
    <PaginationLink
      aria-label="Previous page"
      size="sm"
      className={cn(
        'gap-1 px-2.5 border border-slate-300 bg-white text-zinc-950 hover:bg-slate-50',
        className,
      )}
      {...props}
    >
      <ChevronLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
      {children ?? <span>Prev</span>}
    </PaginationLink>
  );
}

function PaginationNext({
  className,
  children,
  ...props
}) {
  return (
    <PaginationLink
      aria-label="Next page"
      size="sm"
      className={cn(
        'gap-1 px-2.5 border border-slate-300 bg-white text-zinc-950 hover:bg-slate-50',
        className,
      )}
      {...props}
    >
      {children ?? <span>Next</span>}
      <ChevronRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
    </PaginationLink>
  );
}

function PaginationEllipsis({ className, ...props }) {
  return (
    <span
      aria-hidden="true"
      data-slot="pagination-ellipsis"
      className={cn('flex size-8 items-center justify-center', className)}
      {...props}
    >
      <MoreHorizontalIcon className="size-4" />
      <span className="sr-only">More pages</span>
    </span>
  );
}

export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
};
