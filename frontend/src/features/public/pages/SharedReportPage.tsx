import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertCircle, BarChart3, Clock, Eye, Printer } from 'lucide-react';
import { AppError } from '@/types/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { DateTime } from '@/components/erp/DateTime';
import { Money } from '@/components/erp/Money';
import { LoadingSkeleton } from '@/components/erp/States';
import { publicFeatureApi } from '../api';
import type { SharedReportColumn, SharedReportResponse } from '../types';

function formatLabel(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function isLikelyMoneyKey(key: string): boolean {
  return /(amount|total|income|gst|cgst|sgst|fee|due|overdue|paid|refund|receipt|expense|cost|payroll|net|gross|balance|revenue)/i.test(
    key,
  );
}

function renderValue(key: string, value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') {
    return isLikelyMoneyKey(key) ? (
      <Money value={value} />
    ) : (
      <span className="tabular-nums">{value.toLocaleString('en-IN')}</span>
    );
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (isLikelyMoneyKey(key) && /^-?\d+(\.\d+)?$/.test(trimmed)) {
      return <Money value={trimmed} />;
    }
    return trimmed;
  }
  return JSON.stringify(value);
}

function extractTable(data: Record<string, unknown>): {
  columns: Array<{ key: string; label: string; align?: 'left' | 'right' | 'center' }>;
  rows: Array<Record<string, unknown>>;
} | null {
  const rawRows = Array.isArray(data.rows) ? data.rows : null;
  if (!rawRows || rawRows.length === 0) return null;

  const rawCols = Array.isArray(data.columns) ? data.columns : null;
  const firstRow = rawRows[0];

  if (Array.isArray(firstRow)) {
    const cols = rawCols
      ? rawCols.map((col, idx) => ({
          key: String(idx),
          label:
            typeof col === 'string'
              ? col
              : typeof col === 'object' && col !== null
                ? ((col as SharedReportColumn).label ?? (col as SharedReportColumn).header ?? `Column ${idx + 1}`)
                : `Column ${idx + 1}`,
        }))
      : firstRow.map((_, idx) => ({ key: String(idx), label: `Column ${idx + 1}` }));

    const mappedRows = rawRows.map((r) => {
      const obj: Record<string, unknown> = {};
      if (Array.isArray(r)) {
        r.forEach((cell, idx) => {
          obj[String(idx)] = cell;
        });
      }
      return obj;
    });
    return { columns: cols, rows: mappedRows };
  }

  if (typeof firstRow === 'object' && firstRow !== null) {
    const recordRows = rawRows.filter(
      (r): r is Record<string, unknown> => typeof r === 'object' && r !== null && !Array.isArray(r),
    );
    const cols =
      rawCols && rawCols.length > 0
        ? rawCols.map((col, idx) => {
            if (typeof col === 'string') {
              return { key: col, label: formatLabel(col) };
            }
            const c = col as SharedReportColumn;
            const key = c.key ?? `col_${idx}`;
            return {
              key,
              label: c.label ?? c.header ?? formatLabel(key),
              align: c.align,
            };
          })
        : Object.keys(recordRows[0] ?? {}).map((k) => ({ key: k, label: formatLabel(k) }));
    return { columns: cols, rows: recordRows };
  }

  return null;
}

export function SharedReportPage() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<SharedReportResponse | null>(null);
  const [error, setError] = useState<AppError | Error | null>(null);

  const loadReport = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) {
        setError(
          new AppError({
            status: 404,
            code: 'MISSING_TOKEN',
            message: 'Shared report link is invalid or incomplete.',
            source: 'client',
          }),
        );
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await publicFeatureApi.getSharedReport(token, signal);
        setReport(res);
      } catch (err) {
        if (signal?.aborted) return;
        setError(err instanceof Error ? err : new Error('Failed to load shared report.'));
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [token],
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const run = async () => {
      if (!token) {
        if (!active) return;
        setError(
          new AppError({
            status: 404,
            code: 'MISSING_TOKEN',
            message: 'Shared report link is invalid or incomplete.',
            source: 'client',
          }),
        );
        setLoading(false);
        return;
      }
      try {
        const res = await publicFeatureApi.getSharedReport(token, controller.signal);
        if (!active || controller.signal.aborted) return;
        setReport(res);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(err instanceof Error ? err : new Error('Failed to load shared report.'));
      } finally {
        if (active && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    };
    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [token]);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-4xl px-3 py-6 sm:py-10">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (error || !report) {
    const isNotFound = error instanceof AppError && (error.status === 404 || error.status === 410);
    return (
      <div className="mx-auto w-full max-w-lg px-3 py-8 sm:py-12">
        <Card className="border-amber-300">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
              {isNotFound ? (
                <Clock className="h-6 w-6" aria-hidden="true" />
              ) : (
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <CardTitle>
              {isNotFound ? 'Shared report unavailable' : 'Could not load report'}
            </CardTitle>
            <CardDescription>
              {error?.message ??
                'This shared report link may have expired, been revoked by the owner, or does not exist.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <p className="text-xs text-slate-600">
              Please contact FirstGear Driving School if you need a new snapshot link.
            </p>
            {!isNotFound && (
              <Button
                type="button"
                variant="secondary"
                className="mt-3"
                onClick={() => void loadReport()}
              >
                Retry
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const data = report.data ?? {};
  const summaryObject =
    typeof data.summary === 'object' && data.summary !== null && !Array.isArray(data.summary)
      ? (data.summary as Record<string, unknown>)
      : Object.fromEntries(
          Object.entries(data).filter(
            ([k, v]) => k !== 'columns' && k !== 'rows' && (typeof v !== 'object' || v === null),
          ),
        );

  const summaryEntries = Object.entries(summaryObject);
  const table = extractTable(data);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 px-3 py-5 sm:py-8">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-700">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            Shared Snapshot Report · Read Only
          </p>
          <h1 className="mt-1 text-lg font-bold text-black sm:text-2xl">{report.title}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-700">
            <Badge tone="primary">{formatLabel(report.reportType)}</Badge>
            <span>
              Period: <DateTime value={report.periodFrom} mode="dateOnly" /> –{' '}
              <DateTime value={report.periodTo} mode="dateOnly" />
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="no-print"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print
          </Button>
        </div>
      </div>

      {/* Metadata notice */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
          Expires <DateTime value={report.expiresAt} mode="datetime" showTz />
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
          {report.viewCount.toLocaleString('en-IN')} views · Aggregate figures only (no personal
          data)
        </span>
      </div>

      {/* Summary metrics */}
      {summaryEntries.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {summaryEntries.map(([key, value]) => (
            <div
              key={key}
              className="rounded-lg border border-slate-200 border-l-4 border-l-indigo-600 bg-white p-3.5 shadow-xs"
            >
              <p className="text-xs font-semibold text-slate-600">{formatLabel(key)}</p>
              <p className="mt-1.5 text-lg font-bold text-black sm:text-xl">
                {renderValue(key, value)}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Optional tabular data */}
      {table ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm sm:text-base">Report Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="erp-scroll overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50">
                    {table.columns.map((col) => (
                      <th
                        key={col.key}
                        className={`px-3 py-2.5 text-xs font-semibold text-black whitespace-nowrap ${
                          col.align === 'right' ? 'text-right' : ''
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {table.rows.map((row, idx) => (
                    <tr key={idx}>
                      {table.columns.map((col) => (
                        <td
                          key={col.key}
                          className={`px-3 py-2 text-black ${
                            col.align === 'right' || isLikelyMoneyKey(col.key) ? 'text-right tabular-nums' : ''
                          }`}
                        >
                          {renderValue(col.key, row[col.key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : (
        summaryEntries.length === 0 && (
          <Card>
            <CardContent className="py-8 text-center text-xs text-slate-600">
              This snapshot does not contain additional breakdown rows.
            </CardContent>
          </Card>
        )
      )}
    </div>
  );
}
