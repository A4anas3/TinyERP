import { useEffect, useState } from 'react';

/**
 * Reusable debounce hook (default 300ms) for search inputs, filters,
 * autosave drafts, and API triggers.
 */
export function useDebounce(value, delayMs = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
