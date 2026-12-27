export const IST_TIMEZONE = 'Asia/Kolkata';

const istDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const istTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const istDateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const istDateOnlyInputFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseInstant(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Formats a date-only string (YYYY-MM-DD) without timezone shifting.
 */
export function formatDateOnly(value) {
  if (!value) return '—';
  const match = DATE_ONLY_RE.exec(value.trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const safeUtc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    return istDateFormatter.format(safeUtc);
  }
  const parsed = parseInstant(value);
  return parsed ? istDateFormatter.format(parsed) : value;
}

export function formatIstTime(value) {
  const date = parseInstant(value);
  return date ? istTimeFormatter.format(date) : '—';
}

export function formatIstDateTime(value) {
  const date = parseInstant(value);
  return date ? istDateTimeFormatter.format(date) : '—';
}

export function formatIstDate(value) {
  if (typeof value === 'string' && DATE_ONLY_RE.test(value.trim())) {
    return formatDateOnly(value);
  }
  const date = parseInstant(value);
  return date ? istDateFormatter.format(date) : '—';
}

/**
 * Returns the Asia/Kolkata calendar day of an instant as YYYY-MM-DD, or '' if it is not valid.
 */
export function istDateOnly(value) {
  const date = parseInstant(value);
  return date ? istDateOnlyInputFormatter.format(date) : '';
}

/**
 * Returns today's date in Asia/Kolkata as YYYY-MM-DD.
 */
export function todayIst() {
  return istDateOnlyInputFormatter.format(new Date());
}

/**
 * Shifts a YYYY-MM-DD date by N days purely on the calendar.
 */
export function addDaysDateOnly(dateStr, days) {
  const match = DATE_ONLY_RE.exec(dateStr.trim());
  if (!match) return dateStr;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  dt.setUTCDate(dt.getUTCDate() + days);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Converts a local IST date + HH:mm into an ISO-8601 instant with +05:30 offset.
 */
export function toIstOffsetIso(dateStr, timeHHmm) {
  const timePart = timeHHmm.length === 5 ? `${timeHHmm}:00` : timeHHmm;
  return `${dateStr}T${timePart}+05:30`;
}

export function isOverdue(value) {
  const date = parseInstant(value);
  return date ? date.getTime() < Date.now() : false;
}
