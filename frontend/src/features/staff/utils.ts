import { AppError } from '@/types/api';

export function enumLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function statusTone(
  status: string | null | undefined,
): 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' {
  switch (status) {
    case 'PAID':
    case 'COMPLETED':
    case 'VERIFIED':
    case 'CONVERTED':
    case 'ACTIVE':
    case 'PASSED':
    case 'DL_ISSUED':
    case 'CONFIRMED':
    case 'AVAILABLE':
    case 'RESOLVED':
    case 'DONE':
    case 'ATTENDED':
    case 'MATCHED':
    case 'RECEIPT':
      return 'success';
    case 'PART_PAID':
    case 'PARTIAL':
    case 'PENDING':
    case 'AWAITING_SIGNATURE':
    case 'TRIAL_BOOKED':
    case 'LL_TEST_BOOKED':
    case 'DL_TEST_BOOKED':
    case 'CALLBACK':
    case 'NO_ANSWER':
    case 'IN_SERVICE':
    case 'IN_GARAGE':
    case 'IN_REPAIR':
    case 'ACKNOWLEDGED':
    case 'CONTESTED':
    case 'UPLOADED':
    case 'RETEST_NEEDED':
    case 'CALLED':
    case 'RESCHEDULED':
      return 'warning';
    case 'CANCELLED':
    case 'LATE_CANCELLED':
    case 'LOST':
    case 'REJECTED':
    case 'FAILED':
    case 'LL_EXPIRED':
    case 'EXPIRED':
    case 'BREAKDOWN':
    case 'REPORTED':
    case 'NEEDS_REASSIGNMENT':
    case 'UNPAID':
    case 'NO_SHOW':
    case 'ABSENT':
    case 'MISSED':
    case 'DROPPED':
    case 'REFUND':
      return 'danger';
    case 'NEW':
    case 'CONTACTED':
    case 'BOOKED':
    case 'IN_PROGRESS':
    case 'ISSUED':
    case 'LL_ISSUED':
    case 'SCHEDULED':
    case 'PLANNED':
    case 'DOCS_COLLECTED':
    case 'LL_APPLIED':
      return 'primary';
    case 'TRIAL_DONE':
    case 'DRAFT':
    case 'CLOSED':
    case 'RETIRED':
    case 'NOT_FOUND':
    default:
      return 'neutral';
  }
}

export function extractFieldErrors(error: unknown): Record<string, string> {
  if (error instanceof AppError) {
    return error.getFieldErrorMap();
  }
  return {};
}

export function errorDescription(error: unknown): string {
  if (error instanceof AppError) {
    return error.traceId ? `${error.message} (Trace: ${error.traceId})` : error.message;
  }
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function focusFirstInvalidField(container: HTMLElement | null, fieldErrors: Record<string, string>) {
  const firstKey = Object.keys(fieldErrors)[0];
  if (!firstKey || !container) return;
  const target = container.querySelector<HTMLElement>(`[name="${firstKey}"], [id="${firstKey}"]`);
  target?.focus();
}

/**
 * Formats an input type="datetime-local" value (YYYY-MM-DDTHH:mm) interpreted as IST (+05:30).
 */
export function datetimeLocalToIstIso(value: string): string {
  if (!value) return '';
  if (value.includes('+') || value.endsWith('Z')) return value;
  return value.length === 16 ? `${value}:00+05:30` : `${value}+05:30`;
}

/**
 * Converts an ISO instant to YYYY-MM-DDTHH:mm in Asia/Kolkata for datetime-local inputs.
 */
export function isoToIstDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(dt);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}
