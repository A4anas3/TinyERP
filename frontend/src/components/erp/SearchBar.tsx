import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/lib/cn';

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  debounceMs?: number;
  className?: string;
  'aria-label'?: string;
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search…',
  debounceMs = 300,
  className,
  'aria-label': ariaLabel = 'Search',
}: SearchBarProps) {
  const [draft, setDraft] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  const debouncedDraft = useDebounce(draft, debounceMs);

  if (value !== prevValue) {
    setPrevValue(value);
    setDraft(value);
  }

  useEffect(() => {
    if (debouncedDraft === draft && debouncedDraft !== value) {
      onChange(debouncedDraft);
    }
  }, [debouncedDraft, draft, value, onChange]);

  return (
    <div className={cn('relative flex-1 min-w-44', className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-600"
        aria-hidden="true"
      />
      <input
        type="search"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="min-h-11 sm:min-h-9 w-full rounded-md border border-slate-300 bg-white pr-9 pl-8 text-xs sm:text-sm text-black placeholder:text-slate-500 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
      />
      {draft && (
        <button
          type="button"
          onClick={() => {
            setDraft('');
            onChange('');
          }}
          aria-label="Clear search"
          className="absolute top-1/2 right-1 inline-flex min-h-9 min-w-9 sm:min-h-7 sm:min-w-7 -translate-y-1/2 items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-black"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
