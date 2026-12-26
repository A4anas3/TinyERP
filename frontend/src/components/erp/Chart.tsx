import { useState } from 'react';
import { BarChart3, Table as TableIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export interface ChartDatum {
  key: string;
  label: string;
  value: number;
  displayValue?: string;
  color?: string;
  onClick?: () => void;
}

export interface ChartProps {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  variant?: 'bar' | 'donut';
  valueHeader?: string;
  formatValue?: (value: number) => string;
  className?: string;
}

const DEFAULT_COLORS = [
  '#4f46e5', // indigo-600
  '#059669', // emerald-600
  '#0284c7', // sky-600
  '#d97706', // amber-600
  '#e11d48', // rose-600
  '#7c3aed', // violet-600
  '#0d9488', // teal-600
];

/**
 * Accessible SVG chart component with legend, drill-down click support, and shadcn/ui data table toggle.
 */
export function Chart({
  title,
  subtitle,
  data,
  variant = 'bar',
  valueHeader = 'Value',
  formatValue = (v) => v.toLocaleString('en-IN'),
  className,
}: ChartProps) {
  const [showTable, setShowTable] = useState(false);

  const maxVal = Math.max(1, ...data.map((d) => Math.max(0, d.value)));
  const totalVal = data.reduce((sum, d) => sum + Math.max(0, d.value), 0);

  return (
    <section
      aria-label={title}
      className={cn('rounded-lg border border-border bg-card p-4 shadow-xs', className)}
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-foreground">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setShowTable((prev) => !prev)}
          aria-pressed={showTable}
        >
          {showTable ? (
            <>
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              Chart
            </>
          ) : (
            <>
              <TableIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Table
            </>
          )}
        </Button>
      </div>

      {data.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">No data for this period.</p>
      ) : showTable ? (
        <Table className="text-xs">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-2.5 py-2">Item</TableHead>
              <TableHead className="px-2.5 py-2 text-right">{valueHeader}</TableHead>
              {variant === 'donut' && (
                <TableHead className="px-2.5 py-2 text-right">Share</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((item) => (
              <TableRow key={item.key}>
                <TableCell className="px-2.5 py-2 text-xs">{item.label}</TableCell>
                <TableCell className="px-2.5 py-2 text-right text-xs font-medium tabular-nums">
                  {item.displayValue ?? formatValue(item.value)}
                </TableCell>
                {variant === 'donut' && (
                  <TableCell className="px-2.5 py-2 text-right text-xs tabular-nums text-muted-foreground">
                    {totalVal > 0 ? `${((item.value / totalVal) * 100).toFixed(1)}%` : '0.0%'}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : variant === 'donut' ? (
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <svg
            viewBox="0 0 120 120"
            className="h-36 w-36 shrink-0 -rotate-90"
            role="img"
            aria-label={`${title} donut chart`}
          >
            {(() => {
              const radius = 44;
              const circumference = 2 * Math.PI * radius;
              let offset = 0;
              return data.map((item, idx) => {
                const value = Math.max(0, item.value);
                const frac = totalVal > 0 ? value / totalVal : 0;
                const dash = frac * circumference;
                const color = item.color ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length]!;
                const el = (
                  <circle
                    key={item.key}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={color}
                    strokeWidth="20"
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={-offset}
                  >
                    <title>
                      {item.label}: {item.displayValue ?? formatValue(item.value)}
                    </title>
                  </circle>
                );
                offset += dash;
                return el;
              });
            })()}
          </svg>
          <ul className="w-full space-y-1.5 text-xs">
            {data.map((item, idx) => {
              const color = item.color ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length]!;
              const pct = totalVal > 0 ? ((item.value / totalVal) * 100).toFixed(1) : '0.0';
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    disabled={!item.onClick}
                    onClick={item.onClick}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left',
                      item.onClick && 'cursor-pointer hover:bg-muted',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-foreground">{item.label}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {item.displayValue ?? formatValue(item.value)} ({pct}%)
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {data.map((item, idx) => {
            const pct = Math.max(0, Math.min(100, (item.value / maxVal) * 100));
            const color = item.color ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length]!;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  disabled={!item.onClick}
                  onClick={item.onClick}
                  className={cn(
                    'flex w-full flex-col gap-1 rounded px-1 py-0.5 text-left',
                    item.onClick && 'cursor-pointer hover:bg-muted',
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-foreground">{item.label}</span>
                    <span className="shrink-0 font-semibold tabular-nums text-foreground">
                      {item.displayValue ?? formatValue(item.value)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: color }}
                    />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
