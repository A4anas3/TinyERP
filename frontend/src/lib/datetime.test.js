import { describe, expect, it } from 'vitest';
import { addDaysDateOnly, formatDateOnly, formatIstTime, toIstOffsetIso } from '@/lib/datetime';

describe('datetime utilities (Asia/Kolkata)', () => {
  it('preserves date-only values without shifting across timezone', () => {
    expect(formatDateOnly('2027-01-01')).toContain('2027');
    expect(formatDateOnly('2027-01-01')).toMatch(/01|1/);
    expect(addDaysDateOnly('2027-01-01', 30)).toBe('2027-01-31');
  });

  it('formats UTC instants in IST (+05:30)', () => {
    // 04:30 UTC == 10:00 IST
    expect(formatIstTime('2026-12-26T04:30:00Z').toLowerCase()).toContain('10:00');
  });

  it('builds IST offset ISO strings', () => {
    expect(toIstOffsetIso('2026-12-26', '07:30')).toBe('2026-12-26T07:30:00+05:30');
  });
});
