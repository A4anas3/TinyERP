import { useEffect, useState } from 'react';

/**
 * Reusable debounce hook (default 300ms) for search inputs, filters,
 * autosave drafts, and API triggers.
 */
export function useDebounce<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
