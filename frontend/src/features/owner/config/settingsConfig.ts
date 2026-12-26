export type SettingGroupKey =
  | 'school'
  | 'hours'
  | 'booking'
  | 'fees'
  | 'licence'
  | 'mock'
  | 'alerts'
  | 'other';

export type SettingInputKind = 'text' | 'textarea' | 'time' | 'integer' | 'decimal' | 'boolean' | 'select';

export interface SettingFieldMeta {
  group: SettingGroupKey;
  label: string;
  kind: SettingInputKind;
  min?: number;
  max?: number;
  step?: string;
  options?: string[];
  placeholder?: string;
  maxLength?: number;
}

export const SETTING_GROUPS: Array<{ key: SettingGroupKey; label: string; description: string }> = [
  { key: 'school', label: 'School Profile', description: 'Identity details printed on GST invoices and enrolment forms.' },
  { key: 'hours', label: 'Operating Hours & Grid', description: 'Daily IST hours, holidays, and slot scheduling grid.' },
  { key: 'booking', label: 'Booking & Call Rules', description: 'Online booking limits, cancellations, pick-up buffers, and operator call settings.' },
  { key: 'fees', label: 'Fees & GST', description: 'Tax rates, inclusive pricing, extra lesson charges, and trial fee.' },
  { key: 'licence', label: 'Licence & RTO Rules', description: 'Learner licence checks, waiting periods, validity, and retest gaps.' },
  { key: 'mock', label: 'Mock Tests & Training', description: 'Question counts, pass/readiness thresholds, and lesson defaults.' },
  { key: 'alerts', label: 'Urgent Alerts', description: 'Breakdown alert recipients for urgent operational events.' },
  { key: 'other', label: 'Other Settings', description: 'Additional configuration keys returned by the backend.' },
];

export const SETTING_META: Record<string, SettingFieldMeta> = {
  // School
  school_name: { group: 'school', label: 'School Name', kind: 'text', maxLength: 200, placeholder: 'FirstGear Driving School' },
  school_address: { group: 'school', label: 'Registered Address', kind: 'textarea', maxLength: 500, placeholder: 'Pune, Maharashtra' },
  school_gstin: { group: 'school', label: 'GSTIN', kind: 'text', maxLength: 15, placeholder: '27AAAAA0000A1Z5' },

  // Hours
  open_time: { group: 'hours', label: 'Opening Time (IST)', kind: 'time' },
  close_time: { group: 'hours', label: 'Closing Time (IST)', kind: 'time' },
  slot_step_minutes: { group: 'hours', label: 'Slot Step (minutes)', kind: 'integer', min: 5, max: 120 },
  closed_dates: { group: 'hours', label: 'Closed Holiday Dates', kind: 'text', placeholder: '2027-01-26,2027-08-15' },

  // Booking & Calls
  late_cancel_hours: { group: 'booking', label: 'Late Cancel Threshold (hours)', kind: 'integer', min: 0, max: 72 },
  pickup_buffer_before_min: { group: 'booking', label: 'Pick-up Buffer Before (min)', kind: 'integer', min: 0, max: 180 },
  pickup_buffer_after_min: { group: 'booking', label: 'Pick-up Buffer After (min)', kind: 'integer', min: 0, max: 180 },
  booking_days_ahead: { group: 'booking', label: 'Online Booking Days Ahead', kind: 'integer', min: 1, max: 90 },
  booking_min_notice_minutes: { group: 'booking', label: 'Online Minimum Notice (min)', kind: 'integer', min: 0, max: 1440 },
  max_lessons_per_day: { group: 'booking', label: 'Max Lessons Per Day (online)', kind: 'integer', min: 1, max: 10 },
  max_open_bookings: { group: 'booking', label: 'Max Open Future Bookings', kind: 'integer', min: 1, max: 50 },
  no_show_wait_minutes: { group: 'booking', label: 'No-Show Wait (min)', kind: 'integer', min: 0, max: 120 },
  test_car_hold_minutes: { group: 'booking', label: 'Test Car Hold (min)', kind: 'integer', min: 15, max: 240 },
  test_car_travel_minutes: { group: 'booking', label: 'Test Car Travel Buffer (min)', kind: 'integer', min: 0, max: 120 },
  booking_call_mode: { group: 'booking', label: 'Booking Call Mode', kind: 'select', options: ['OFF', 'ONLINE_ONLY', 'ALL'] },
  next_day_call_mode: { group: 'booking', label: 'Next-Day Call Mode', kind: 'select', options: ['OFF', 'NOT_CONFIRMED', 'ALL'] },
  booking_call_due_minutes: { group: 'booking', label: 'Booking Call Target (min)', kind: 'integer', min: 15, max: 1440 },
  next_day_call_time: { group: 'booking', label: 'Next-Day Call Queue Time (IST)', kind: 'time' },
  call_from_time: { group: 'booking', label: 'Operator Call Start Time (IST)', kind: 'time' },
  call_to_time: { group: 'booking', label: 'Operator Call End Time (IST)', kind: 'time' },
  call_max_attempts: { group: 'booking', label: 'Max Unanswered Attempts', kind: 'integer', min: 1, max: 10 },
  call_retry_minutes: { group: 'booking', label: 'Call Retry Wait (min)', kind: 'integer', min: 5, max: 1440 },
  unconfirmed_reminder_time: { group: 'booking', label: 'Unconfirmed Reminder Time (IST)', kind: 'time' },

  // Fees & GST
  extra_lesson_price: { group: 'fees', label: 'Extra Lesson Price (INR)', kind: 'decimal', min: 0, max: 1000000, step: '0.01' },
  trial_fee: { group: 'fees', label: 'Trial Lesson Fee (INR)', kind: 'decimal', min: 0, max: 1000000, step: '0.01' },
  gst_rate_percent: { group: 'fees', label: 'GST Rate (%)', kind: 'decimal', min: 0, max: 100, step: '0.01' },
  price_includes_gst: { group: 'fees', label: 'Course Prices Include GST', kind: 'boolean' },

  // Licence
  ll_wait_days: { group: 'licence', label: 'LL Wait Before DL Test (days)', kind: 'integer', min: 0, max: 365 },
  ll_valid_months: { group: 'licence', label: 'LL Validity (months)', kind: 'integer', min: 1, max: 60 },
  retest_gap_days: { group: 'licence', label: 'Retest Gap (days)', kind: 'integer', min: 0, max: 365 },
  ll_check_mode: { group: 'licence', label: 'LL Check Mode on Booking', kind: 'select', options: ['OFF', 'WARN', 'BLOCK'] },

  // Mock tests & training
  mock_question_count: { group: 'mock', label: 'Mock Test Question Count', kind: 'integer', min: 1, max: 200 },
  mock_pass_percent: { group: 'mock', label: 'Mock Pass Percent (%)', kind: 'decimal', min: 0, max: 100, step: '0.01' },
  mock_ready_percent: { group: 'mock', label: 'Mock Readiness Threshold (%)', kind: 'decimal', min: 0, max: 100, step: '0.01' },
  mock_ready_attempts: { group: 'mock', label: 'Mock Ready Attempts Required', kind: 'integer', min: 1, max: 20 },
  mock_time_limit_minutes: { group: 'mock', label: 'Mock Time Limit (min)', kind: 'integer', min: 1, max: 120 },
  car_lesson_minutes: { group: 'mock', label: 'Default Car Lesson (min)', kind: 'integer', min: 15, max: 180 },
  scooter_lesson_minutes: { group: 'mock', label: 'Default Scooter Lesson (min)', kind: 'integer', min: 15, max: 180 },
  simulator_minutes: { group: 'mock', label: 'Default Simulator Session (min)', kind: 'integer', min: 10, max: 180 },
  note_edit_hours: { group: 'mock', label: 'Lesson Note Edit Window (hours)', kind: 'integer', min: 1, max: 168 },

  // Alerts
  breakdown_alert_phone: { group: 'alerts', label: 'Breakdown Alert Phone', kind: 'text', placeholder: '+91 9876543210' },
  breakdown_alert_email: { group: 'alerts', label: 'Breakdown Alert Email', kind: 'text', placeholder: 'owner@firstgear.in' },
};

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_RE = /^[+]?[0-9\s-]{7,20}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export function getSettingMeta(key: string): SettingFieldMeta {
  return (
    SETTING_META[key] ?? {
      group: 'other',
      label: key.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      kind: 'text',
      maxLength: 500,
    }
  );
}

/**
 * Mirrors backend SettingService validation rules so invalid values
 * display inline before making a request.
 */
export function validateSettingValue(key: string, rawValue: string): string | null {
  const value = rawValue.trim();
  const meta = getSettingMeta(key);

  if (key === 'school_gstin') {
    if (!value) return null;
    return GSTIN_RE.test(value.toUpperCase())
      ? null
      : 'Must be blank or a valid 15-character GSTIN.';
  }
  if (key === 'breakdown_alert_email') {
    if (!value) return null;
    return EMAIL_RE.test(value) ? null : 'Must be blank or a valid email address.';
  }
  if (key === 'breakdown_alert_phone') {
    if (!value) return null;
    return PHONE_RE.test(value) ? null : 'Must be blank or a valid phone number (7–20 digits).';
  }
  if (meta.kind === 'time') {
    if (!TIME_RE.test(value)) return 'Use 24-hour HH:mm format (e.g. 06:00).';
    const [hh, mm] = value.split(':').map(Number);
    if (hh! > 23 || mm! > 59) return 'Enter a valid time between 00:00 and 23:59.';
    return null;
  }
  if (meta.kind === 'integer') {
    if (!/^-?\d+$/.test(value)) {
      return `Must be an integer${meta.min !== undefined ? ` (${meta.min}–${meta.max})` : ''}.`;
    }
    const parsed = Number(value);
    if (meta.min !== undefined && parsed < meta.min) return `Must be at least ${meta.min}.`;
    if (meta.max !== undefined && parsed > meta.max) return `Must be at most ${meta.max}.`;
    return null;
  }
  if (meta.kind === 'decimal') {
    if (!value || Number.isNaN(Number(value))) {
      return `Must be a number${meta.min !== undefined ? ` (${meta.min}–${meta.max})` : ''}.`;
    }
    const parsed = Number(value);
    if (meta.min !== undefined && parsed < meta.min) return `Must be at least ${meta.min}.`;
    if (meta.max !== undefined && parsed > meta.max) return `Must be at most ${meta.max}.`;
    return null;
  }
  if (meta.kind === 'boolean') {
    if (!['true', 'false'].includes(value.toLowerCase())) return "Must be 'true' or 'false'.";
    return null;
  }
  if (meta.kind === 'select' && meta.options) {
    if (!meta.options.includes(value.toUpperCase())) {
      return `Must be one of: ${meta.options.join(', ')}.`;
    }
    return null;
  }
  if (meta.maxLength && value.length > meta.maxLength) {
    return `Must be at most ${meta.maxLength} characters.`;
  }
  return null;
}
