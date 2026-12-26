import Decimal from 'decimal.js';

export type MoneyInput = string | number | Decimal | null | undefined;

export function toDecimal(value: MoneyInput): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0);
  }
  try {
    return new Decimal(value);
  } catch {
    return new Decimal(0);
  }
}

export function addMoney(a: MoneyInput, b: MoneyInput): string {
  return toDecimal(a).plus(toDecimal(b)).toFixed(2);
}

export function subMoney(a: MoneyInput, b: MoneyInput): string {
  return toDecimal(a).minus(toDecimal(b)).toFixed(2);
}

export function mulMoney(a: MoneyInput, b: MoneyInput): string {
  return toDecimal(a).times(toDecimal(b)).toFixed(2);
}

export function compareMoney(a: MoneyInput, b: MoneyInput): number {
  return toDecimal(a).comparedTo(toDecimal(b));
}

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrPlainFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats rupees using Indian digit grouping and exactly 2 decimals.
 * Uses decimal.js rounding first so floats never drift by paise.
 */
export function formatInr(value: MoneyInput, options?: { showSymbol?: boolean }): string {
  const showSymbol = options?.showSymbol ?? true;
  const rounded = toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
  return showSymbol ? inrFormatter.format(rounded) : inrPlainFormatter.format(rounded);
}
