import { cn } from '@/lib/cn';
import { formatInr, type MoneyInput } from '@/lib/money';

export interface MoneyProps {
  value: MoneyInput;
  showSymbol?: boolean;
  className?: string;
  emphasizeNegative?: boolean;
}

export function Money({
  value,
  showSymbol = true,
  className,
  emphasizeNegative = false,
}: MoneyProps) {
  const num = Number(value ?? 0);
  const isNegative = Number.isFinite(num) && num < 0;
  return (
    <span
      className={cn(
        'tabular-nums font-medium text-black',
        emphasizeNegative && isNegative && 'text-rose-700',
        className,
      )}
    >
      {formatInr(value, { showSymbol })}
    </span>
  );
}
