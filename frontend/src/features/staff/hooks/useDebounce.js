import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { readViewPref, writeViewPref } from '@/lib/viewPrefs';

/**
 * Reusable debounce hook (default 300ms) for search inputs, filters, autosave, and API calls.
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

/**
 * Manages URL-synced pagination, page size (saved as non-sensitive pref), sorting, and search.
 * Preserves safe filters in the URL across Back/Forward navigation.
 */
export function useListParams(prefKey, defaults) {
  const [searchParams, setSearchParams] = useSearchParams();
  const savedSize = readViewPref(`${prefKey}:size`, defaults?.size ?? 20);
  const clampedSavedSize = [10, 20, 50, 100].includes(savedSize) ? savedSize : 20;

  const page = Math.max(0, Number(searchParams.get('page') ?? 0) || 0);
  const rawSize = Number(searchParams.get('size') ?? clampedSavedSize) || clampedSavedSize;
  const size = Math.min(100, Math.max(1, rawSize));
  const sortField = searchParams.get('sortField') ?? defaults?.sortField ?? '';
  const sortDirParam = searchParams.get('sortDir');
  const sortDir =
    sortDirParam === 'asc' || sortDirParam === 'desc'
      ? sortDirParam
      : (defaults?.sortDir ?? 'desc');
  const q = searchParams.get('q') ?? '';

  const updateParams = useCallback(
    (patch, resetPage = false) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (resetPage) next.set('page', '0');
          for (const [key, val] of Object.entries(patch)) {
            if (val === undefined || val === null || val === '') {
              next.delete(key);
            } else {
              next.set(key, String(val));
            }
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const setPage = useCallback((nextPage) => updateParams({ page: nextPage }), [updateParams]);
  const setSize = useCallback(
    (nextSize) => {
      writeViewPref(`${prefKey}:size`, nextSize);
      updateParams({ size: nextSize, page: 0 });
    },
    [prefKey, updateParams],
  );
  const setSort = useCallback(
    (field, dir) => updateParams({ sortField: field, sortDir: dir, page: 0 }),
    [updateParams],
  );
  const setQuery = useCallback(
    (nextQ) => updateParams({ q: nextQ.trim() || null, page: 0 }),
    [updateParams],
  );
  const getParam = useCallback((key) => searchParams.get(key) ?? '', [searchParams]);

  const sortParam = sortField ? `${sortField},${sortDir}` : undefined;

  return {
    page,
    size,
    sortField,
    sortDir,
    sortParam,
    q,
    searchParams,
    getParam,
    setPage,
    setSize,
    setSort,
    setQuery,
    updateParams,
  };
}
