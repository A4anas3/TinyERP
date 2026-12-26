import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';

export interface PageSizeBarProps {
  pageSize: number;
  onPageSizeChange: (nextSize: number) => void;
  totalItems?: number;
  isFetching?: boolean;
  onRefresh?: () => void;
  sizes?: number[];
}

/**
 * Reusable server-side page size selector + refresh control paired with DataTable.
 */
export function PageSizeBar({
  pageSize,
  onPageSizeChange,
  totalItems,
  isFetching = false,
  onRefresh,
  sizes = [10, 20, 50, 100],
}: PageSizeBarProps) {
  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
      <div className="flex items-center gap-2">
        {typeof totalItems === 'number' && (
          <span className="tabular-nums">
            Total: <strong className="text-black">{totalItems.toLocaleString('en-IN')}</strong>
          </span>
        )}
        {isFetching && (
          <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
            Updating…
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor="owner-page-size" className="whitespace-nowrap font-medium text-slate-700">
          Rows per page
        </label>
        <Select
          id="owner-page-size"
          value={String(pageSize)}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          className="w-auto min-w-20"
        >
          {sizes.map((sz) => (
            <option key={sz} value={String(sz)}>
              {sz}
            </option>
          ))}
        </Select>
        {onRefresh && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            disabled={isFetching}
            aria-label="Refresh list"
          >
            <RefreshCw className={isFetching ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} aria-hidden="true" />
            Refresh
          </Button>
        )}
      </div>
    </div>
  );
}
