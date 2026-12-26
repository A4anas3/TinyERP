import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Link2,
  Printer,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog, DialogContent } from '@/components/ui/Dialog';
import { Field, Input, Select } from '@/components/ui/Field';
import { Tabs } from '@/components/ui/Tabs';
import { useToast } from '@/context/ToastContext';
import { formatDateOnly, formatIstDateTime, todayIst } from '@/lib/datetime';
import { queryKeys } from '@/lib/queryKeys';
import { AppError } from '@/types/api';
import { ownerApi } from '../api';
import { OwnerGuard } from '../components/OwnerGuard';
import { OwnerSubNav } from '../components/OwnerSubNav';
import { PageSizeBar } from '../components/PageSizeBar';
import { ShareStatusBadge } from '../components/StatusBadges';
import { getMonthStart, getReportLabel, REPORT_CONFIGS } from '../config/reportsConfig';
import { useDebounce } from '../hooks/useDebounce';
import type {
  ReportFormat,
  ReportShareCreatedResponse,
  ReportShareSummaryResponse,
  ReportType,
} from '../types';

function ReportsContent() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const today = todayIst();

  const [activeTab, setActiveTab] = useState<'reports' | 'shares'>(
    searchParams.get('tab') === 'shares' ? 'shares' : 'reports',
  );
  const initialType = searchParams.get('type') as ReportType | null;
  const [reportType, setReportType] = useState<ReportType>(
    initialType && REPORT_CONFIGS.some((c) => c.type === initialType) ? initialType : 'SUMMARY',
  );
  const [from, setFrom] = useState(getMonthStart(today));
  const [to, setTo] = useState(today);
  const [downloading, setDownloading] = useState<ReportFormat | null>(null);

  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [reconcileDays, setReconcileDays] = useState('35');

  const [sharesPage, setSharesPage] = useState(0);
  const [sharesSize, setSharesSize] = useState(20);
  const [createShareOpen, setCreateShareOpen] = useState(false);
  const [shareTitle, setShareTitle] = useState('');
  const [shareType, setShareType] = useState<ReportType>('SUMMARY');
  const [shareFrom, setShareFrom] = useState(getMonthStart(today));
  const [shareTo, setShareTo] = useState(today);
  const [shareDaysValid, setShareDaysValid] = useState('7');
  const [createdShare, setCreatedShare] = useState<ReportShareCreatedResponse | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ReportShareSummaryResponse | null>(null);

  const debFrom = useDebounce(from, 300);
  const debTo = useDebounce(to, 300);
  const rangeInvalid = Boolean(debFrom && debTo && debFrom > debTo);

  const reportQuery = useQuery({
    queryKey: queryKeys.owner.report(reportType, debFrom, debTo),
    queryFn: ({ signal }) => ownerApi.getReportJson(reportType, debFrom, debTo, signal),
    enabled: activeTab === 'reports' && Boolean(debFrom && debTo && !rangeInvalid),
    placeholderData: (prev) => prev,
  });

  const sharesQuery = useQuery({
    queryKey: [...queryKeys.owner.reportShares(sharesPage), sharesSize],
    queryFn: ({ signal }) => ownerApi.listReportShares({ page: sharesPage, size: sharesSize }, signal),
    enabled: activeTab === 'shares',
    placeholderData: (prev) => prev,
  });

  const reconcileMut = useMutation({
    mutationFn: () => ownerApi.reconcileReports(Number(reconcileDays || 35)),
    onSuccess: (res) => {
      pushToast({
        title: `Reconciliation complete`,
        description: `Checked ${res.days} day(s); corrected ${res.correctedDays} day(s).`,
        tone: 'success',
      });
      setReconcileOpen(false);
      void qc.invalidateQueries({ queryKey: ['owner'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Reconciliation failed',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const createShareMut = useMutation({
    mutationFn: () =>
      ownerApi.createReportShare({
        title: shareTitle.trim() || undefined,
        reportType: shareType,
        periodFrom: shareFrom,
        periodTo: shareTo,
        daysValid: Number(shareDaysValid || 7),
      }),
    onSuccess: (created) => {
      setCreatedShare(created);
      setCreateShareOpen(false);
      setShareTitle('');
      pushToast({ title: 'Shareable snapshot link created', tone: 'success' });
      void qc.invalidateQueries({ queryKey: ['owner', 'report-shares'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not create share link',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const revokeShareMut = useMutation({
    mutationFn: (id: string) => ownerApi.revokeReportShare(id),
    onSuccess: () => {
      pushToast({ title: 'Share link revoked', tone: 'success' });
      setRevokeTarget(null);
      void qc.invalidateQueries({ queryKey: ['owner', 'report-shares'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not revoke share link',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const handleDownload = async (format: Exclude<ReportFormat, 'json'>) => {
    if (rangeInvalid) return;
    setDownloading(format);
    try {
      await ownerApi.downloadReport(reportType, debFrom, debTo, format);
      pushToast({ title: `Downloaded ${reportType} (${format.toUpperCase()})`, tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Download failed',
        description: err instanceof AppError ? err.message : 'Could not export report.',
        tone: 'error',
      });
    } finally {
      setDownloading(null);
    }
  };

  const frontendShareUrl = (token: string) => `${window.location.origin}/shared-reports/${token}`;

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({ title: `${label} copied`, tone: 'success' });
    } catch {
      pushToast({ title: 'Copy failed', description: 'Please select and copy manually.', tone: 'warning' });
    }
  };

  const activeConfig = REPORT_CONFIGS.find((c) => c.type === reportType)!;

  const shareColumns: DataTableColumn<ReportShareSummaryResponse>[] = [
    {
      key: 'title',
      header: 'Title',
      render: (r) => (
        <div>
          <p className="font-semibold text-black">{r.title || getReportLabel(r.reportType)}</p>
          <p className="text-xs text-slate-600">{getReportLabel(r.reportType)}</p>
        </div>
      ),
    },
    {
      key: 'period',
      header: 'Period',
      render: (r) => `${formatDateOnly(r.periodFrom)} → ${formatDateOnly(r.periodTo)}`,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <ShareStatusBadge revokedAt={r.revokedAt} expiresAt={r.expiresAt} />,
    },
    { key: 'views', header: 'Views', align: 'right', render: (r) => r.viewCount },
    { key: 'expires', header: 'Expires (IST)', render: (r) => formatIstDateTime(r.expiresAt) },
    { key: 'createdBy', header: 'Created By', render: (r) => r.createdByEmail ?? '—' },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) =>
        !r.revokedAt ? (
          <Button size="sm" variant="danger" onClick={() => setRevokeTarget(r)}>
            <Ban className="h-3.5 w-3.5" />
            Revoke
          </Button>
        ) : (
          <span className="text-xs text-slate-500">Revoked</span>
        ),
    },
  ];

  return (
    <div className="space-y-3">
      <OwnerSubNav />

      <ModuleHeader
        title="Reports & Shared Snapshots"
        subtitle="Preview 8 owner reports, export PDF / Excel / CSV, reconcile daily money totals, and manage public share links."
        actions={
          <>
            <Button type="button" variant="warning" size="sm" onClick={() => setReconcileOpen(true)}>
              <RefreshCw className="h-3.5 w-3.5" />
              Reconcile
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setShareType(reportType);
                setShareFrom(from);
                setShareTo(to);
                setCreateShareOpen(true);
              }}
            >
              <Share2 className="h-3.5 w-3.5" />
              Create Share Link
            </Button>
          </>
        }
      />

      <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <Tabs
          activeId={activeTab}
          onChange={(id) => {
            const next = id === 'shares' ? 'shares' : 'reports';
            setActiveTab(next);
            const params = new URLSearchParams(searchParams);
            params.set('tab', next);
            setSearchParams(params, { replace: true });
          }}
          items={[
            { id: 'reports', label: 'Reports & Exports' },
            { id: 'shares', label: 'Shared Links Manager' },
          ]}
        />

        <div className="p-3 sm:p-4">
          {activeTab === 'reports' ? (
            <div className="space-y-4">
              {/* Controls */}
              <div className="no-print flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
                <div className="flex flex-wrap items-end gap-2">
                  <Field label="Report Type">
                    <Select
                      value={reportType}
                      onChange={(e) => setReportType(e.target.value as ReportType)}
                      className="min-w-48"
                    >
                      {REPORT_CONFIGS.map((cfg) => (
                        <option key={cfg.type} value={cfg.type}>
                          {cfg.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="From">
                    <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto" />
                  </Field>
                  <Field label="To">
                    <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-auto" />
                  </Field>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={downloading === 'pdf'}
                    disabled={rangeInvalid}
                    onClick={() => void handleDownload('pdf')}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={downloading === 'xlsx'}
                    disabled={rangeInvalid}
                    onClick={() => void handleDownload('xlsx')}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    XLSX
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={downloading === 'csv'}
                    disabled={rangeInvalid}
                    onClick={() => void handleDownload('csv')}
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </Button>
                </div>
              </div>

              <p className="text-xs text-slate-700">
                <strong className="text-black">{activeConfig.label}:</strong> {activeConfig.description}
                {activeConfig.containsPersonalData && (
                  <span className="ml-2 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
                    Public shares hide personal row details
                  </span>
                )}
              </p>

              {rangeInvalid ? (
                <div role="alert" className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                  Start date must be on or before end date.
                </div>
              ) : reportQuery.isLoading ? (
                <LoadingSkeleton rows={6} />
              ) : reportQuery.isError ? (
                <ErrorState error={reportQuery.error} onRetry={() => void reportQuery.refetch()} />
              ) : reportQuery.data ? (
                <div className="space-y-4">
                  {/* Summary metrics */}
                  {Object.keys(reportQuery.data.summary).length > 0 && (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                      {Object.entries(reportQuery.data.summary).map(([key, value]) => (
                        <div key={key} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                          <p className="text-[11px] font-medium text-slate-600">
                            {key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}
                          </p>
                          <p className="mt-1 text-sm font-bold text-black tabular-nums">
                            {value === null || value === undefined ? '—' : String(value)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tabular rows */}
                  {reportQuery.data.columns.length > 0 && (
                    <div className="erp-scroll overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full border-collapse text-left text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50">
                            {reportQuery.data.columns.map((col, idx) => (
                              <th key={idx} className="whitespace-nowrap px-3 py-2 font-semibold text-black">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {reportQuery.data.rows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={reportQuery.data.columns.length}
                                className="px-3 py-8 text-center text-xs text-slate-600"
                              >
                                No rows for this period.
                              </td>
                            </tr>
                          ) : (
                            reportQuery.data.rows.map((row, rIdx) => (
                              <tr key={rIdx} className="hover:bg-slate-50/50">
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx} className="px-3 py-2 text-black tabular-nums">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2">
              <PageSizeBar
                pageSize={sharesSize}
                onPageSizeChange={(sz) => {
                  setSharesSize(sz);
                  setSharesPage(0);
                }}
                totalItems={sharesQuery.data?.totalItems}
                isFetching={sharesQuery.isFetching}
                onRefresh={() => void sharesQuery.refetch()}
              />
              {sharesQuery.isError ? (
                <ErrorState error={sharesQuery.error} onRetry={() => void sharesQuery.refetch()} />
              ) : (
                <DataTable
                  columns={shareColumns}
                  data={sharesQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  loading={sharesQuery.isLoading}
                  emptyTitle="No shared report links"
                  emptyDescription="Create a snapshot link to share figures safely without requiring login."
                  pageInfo={sharesQuery.data}
                  onPageChange={setSharesPage}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Reconcile Confirmation */}
      <ConfirmDialog
        open={reconcileOpen}
        onOpenChange={setReconcileOpen}
        title="Reconcile Daily Money Totals?"
        description="Recalculates daily_summary and daily_course_summary money figures from invoices, credit notes, payments, and expenses."
        consequences="This does NOT rebuild enquiry, lesson, breakdown, or RTO test counts. Only drifted money figures are corrected."
        confirmLabel="Run Reconciliation"
        dismissLabel="Cancel"
        tone="warning"
        loading={reconcileMut.isPending}
        onConfirm={() => reconcileMut.mutate()}
      >
        <Field label="Days to Reconcile (1–3660)">
          <Input
            type="number"
            min="1"
            max="3660"
            value={reconcileDays}
            onChange={(e) => setReconcileDays(e.target.value)}
          />
        </Field>
      </ConfirmDialog>

      {/* Create Share Link Modal */}
      <Dialog open={createShareOpen} onOpenChange={setCreateShareOpen}>
        <DialogContent
          title="Create Public Snapshot Link"
          description="Generates an expiring link without requiring sign-in. Personal names and phones are automatically omitted from PAYROLL and DUES snapshots."
          size="md"
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              createShareMut.mutate();
            }}
          >
            <Field label="Title (optional)">
              <Input
                value={shareTitle}
                onChange={(e) => setShareTitle(e.target.value)}
                placeholder="e.g. Monthly Summary - Dec 2026"
                maxLength={200}
              />
            </Field>
            <Field label="Report Type" required>
              <Select value={shareType} onChange={(e) => setShareType(e.target.value as ReportType)}>
                {REPORT_CONFIGS.map((cfg) => (
                  <option key={cfg.type} value={cfg.type}>
                    {cfg.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="From" required>
                <Input type="date" value={shareFrom} onChange={(e) => setShareFrom(e.target.value)} required />
              </Field>
              <Field label="To" required>
                <Input type="date" value={shareTo} onChange={(e) => setShareTo(e.target.value)} required />
              </Field>
            </div>
            <Field label="Valid For (days, 1–90)" required>
              <Input
                type="number"
                min="1"
                max="90"
                value={shareDaysValid}
                onChange={(e) => setShareDaysValid(e.target.value)}
                required
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setCreateShareOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={createShareMut.isPending}>
                Create Link
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Created Share URL Display (shown once!) */}
      <Dialog
        open={Boolean(createdShare)}
        onOpenChange={(open) => {
          if (!open) setCreatedShare(null);
        }}
      >
        <DialogContent
          title="Share Link Created"
          description="Copy this link now. For security, the raw token cannot be viewed again after closing this dialog."
          size="md"
        >
          {createdShare && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-md border border-emerald-300 bg-emerald-50 p-2.5">
                <Link2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <code className="min-w-0 flex-1 break-all text-xs text-emerald-950">
                  {frontendShareUrl(createdShare.token)}
                </code>
              </div>
              <p className="text-xs text-slate-700">
                Expires on <strong>{formatIstDateTime(createdShare.expiresAt)}</strong> (IST).
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => void copyText(frontendShareUrl(createdShare.token), 'Share URL')}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Link
                </Button>
                <Button type="button" variant="secondary" onClick={() => setCreatedShare(null)}>
                  Done
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Revoke Share Confirm */}
      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="Revoke share link?"
        description={`Anyone opening "${revokeTarget?.title || getReportLabel(revokeTarget?.reportType ?? '')}" will immediately see a 404 link-unavailable page.`}
        confirmLabel="Revoke Link"
        dismissLabel="Keep Active"
        tone="danger"
        loading={revokeShareMut.isPending}
        onConfirm={() => revokeShareMut.mutate(revokeTarget!.id)}
      />
    </div>
  );
}

export function ReportsPage() {
  return (
    <OwnerGuard>
      <ReportsContent />
    </OwnerGuard>
  );
}
