import { describe, expect, it } from 'vitest';
import { addMoney, formatInr, mulMoney, subMoney } from '@/lib/money';

describe('money utilities', () => {
  it('formats INR with Indian grouping and 2 decimals', () => {
    expect(formatInr('10500')).toBe('₹10,500.00');
    expect(formatInr(123456.7)).toBe('₹1,23,456.70');
    expect(formatInr('0', { showSymbol: false })).toBe('0.00');
  });

  it('performs decimal-safe arithmetic without float drift', () => {
    expect(addMoney('0.1', '0.2')).toBe('0.30');
    expect(subMoney('10500', '8898.31')).toBe('1601.69');
    expect(mulMoney('700', '10')).toBe('7000.00');
  });
});
