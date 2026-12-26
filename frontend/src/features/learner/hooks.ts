import { useEffect, useState } from 'react';

export function useDebounce<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

export function lessonStatusTone(
  status: string,
): 'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'info' {
  switch (status) {
    case 'COMPLETED':
      return 'success';
    case 'IN_PROGRESS':
    case 'BOOKED':
      return 'primary';
    case 'NEEDS_REASSIGNMENT':
      return 'warning';
    case 'LATE_CANCELLED':
    case 'NO_SHOW':
    case 'CANCELLED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export const LICENCE_PIPELINE_STAGES = [
  { key: 'DOCS_PENDING', label: 'Docs Pending' },
  { key: 'DOCS_COLLECTED', label: 'Docs Collected' },
  { key: 'LL_APPLIED', label: 'LL Applied' },
  { key: 'LL_TEST_BOOKED', label: 'LL Test Booked' },
  { key: 'LL_ISSUED', label: 'LL Issued' },
  { key: 'DL_TEST_BOOKED', label: 'DL Test Booked' },
  { key: 'PASSED', label: 'Passed', tone: 'success' as const },
  { key: 'DL_ISSUED', label: 'DL Issued', tone: 'success' as const },
];
