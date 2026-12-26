import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Select } from '@/components/ui/field';
import { SearchBar } from './SearchBar';

export interface FilterChip {
  key: string;
  label: string;
  value: string;
  onRemove?: () => void;
}

export interface GroupByOption {
  value: string;
  label: string;
}

export interface FilterBarProps {
  search?: string;
  onSearchChange?: (q: string) => void;
  searchPlaceholder?: string;
  chips?: FilterChip[];
  onClearAll?: () => void;
  groupByOptions?: GroupByOption[];
  groupBy?: string;
  onGroupByChange?: (value: string) => void;
  localGroupingNote?: boolean;
  children?: ReactNode;
  className?: string;
}

export function FilterBar({
  search,
  onSearchChange,
  searchPlaceholder,
  chips = [],
  onClearAll,
  groupByOptions,
  groupBy,
  onGroupByChange,
  localGroupingNote = false,
  children,
  className,
}: FilterBarProps) {
  return (
    <div
      className={cn(
        'mb-3 flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-2.5 shadow-xs',
        className,
      )}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {onSearchChange !== undefined && (
          <SearchBar
            value={search ?? ''}
            onChange={onSearchChange}
            placeholder={searchPlaceholder}
          />
        )}
        {children}
        {groupByOptions && onGroupByChange && (
          <div className="flex items-center gap-1.5 sm:ml-auto">
            <label htmlFor="erp-groupby" className="text-xs font-medium text-slate-700 whitespace-nowrap">
              Group by
            </label>
            <Select
              id="erp-groupby"
              value={groupBy ?? ''}
              onChange={(e) => onGroupByChange(e.target.value)}
              className="w-auto min-w-32"
            >
              <option value="">None</option>
              {groupByOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {(chips.length > 0 || (groupBy && localGroupingNote)) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-900"
            >
              <span className="text-indigo-700">{chip.label}:</span>
              <span>{chip.value}</span>
              {chip.onRemove && (
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Remove ${chip.label} filter`}
                  className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-indigo-200"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </span>
          ))}
          {groupBy && localGroupingNote && (
            <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
              Grouped: This page
            </span>
          )}
          {chips.length > 0 && onClearAll && (
            <button
              type="button"
              onClick={onClearAll}
              className="ml-1 text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>
      )}
    </div>
  );
}
