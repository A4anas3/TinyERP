import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, FileDown, Receipt, Wallet } from 'lucide-react';
import { formatInr } from '@/lib/money';
import { queryKeys } from '@/lib/queryKeys';
import { triggerBlobDownload } from '@/services/api';
import { useToast } from '@/context/ToastContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Select } from '@/components/ui/field';
import { Tabs } from '@/components/ui/tabs';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { DateTime } from '@/components/erp/DateTime';
import { FilterBar } from '@/components/erp/FilterBar';
import { KpiCard } from '@/components/erp/KpiCard';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { InvoiceView } from '@/components/shared/InvoiceView';
import { ReceiptView } from '@/components/shared/ReceiptView';
import { learnerApi } from '../api';
import { useDebounce } from '../hooks';
import type { InvoiceSummaryResponse, PaymentResponse } from '../types';

export function LearnerAccountPage() {
  const { pushToast } = useToast();
  const [tab, setTab] = useState('invoices');

  const [invSearch, setInvSearch] = useState('');
  const debouncedInvSearch = useDebounce(invSearch, 300);
  const [invStatus, setInvStatus] = useState('');
  const [invPage, setInvPage] = useState(0);
  const [invPageSize, setInvPageSize] = useState(10);

  const [payMode, setPayMode] = useState('');
  const [payPage, setPayPage] = useState(0);
  const [payPageSize, setPayPageSize] = useState(10);

  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);

  const accountQuery = useQuery({
    queryKey: queryKeys.me.account(),
    queryFn: ({ signal }) => learnerApi.getMyAccount(signal),
  });

  const learnerId = accountQuery.data?.learnerId;

  const invoicesQuery = useQuery({
    queryKey: queryKeys.billing.invoices({
      learnerId,
      q: debouncedInvSearch,
      status: invStatus,
      page: invPage,
      size: invPageSize,
    }),
    queryFn: ({ signal }) =>
      learnerApi.listInvoices(
        {
          learnerId: learnerId!,
          q: debouncedInvSearch || undefined,
          status: invStatus || undefined,
          page: invPage,
          size: invPageSize,
          sort: 'issuedOn,desc',
        },
        signal,
      ),
    enabled: Boolean(learnerId) && tab === 'invoices',
  });

  const paymentsQuery = useQuery({
    queryKey: queryKeys.billing.payments({
      learnerId,
      mode: payMode,
      page: payPage,
      size: payPageSize,
    }),
    queryFn: ({ signal }) =>
      learnerApi.listPayments(
        {
          learnerId: learnerId!,
          mode: payMode || undefined,
          page: payPage,
          size: payPageSize,
          sort: 'paidAt,desc',
        },
        signal,
      ),
    enabled: Boolean(learnerId) && tab === 'payments',
  });

  const creditNotesQuery = useQuery({
    queryKey: learnerId ? queryKeys.billing.creditNotes(learnerId) : ['credit-notes', 'none'],
    queryFn: ({ signal }) => learnerApi.listCreditNotes(learnerId!, signal),
    enabled: Boolean(learnerId) && tab === 'credits',
  });

  const invoiceDetailQuery = useQuery({
    queryKey: selectedInvoiceId ? queryKeys.billing.invoiceDetail(selectedInvoiceId) : ['inv', 'none'],
    queryFn: ({ signal }) => learnerApi.getInvoice(selectedInvoiceId!, signal),
    enabled: Boolean(selectedInvoiceId),
  });

  const receiptQuery = useQuery({
    queryKey: selectedPaymentId ? ['receipt', selectedPaymentId] : ['receipt', 'none'],
    queryFn: ({ signal }) => learnerApi.getReceipt(selectedPaymentId!, signal),
    enabled: Boolean(selectedPaymentId),
  });

  const handleDownloadInvoicePdf = async (id: string, invoiceNo: string) => {
    try {
      const file = await learnerApi.downloadInvoicePdf(id);
      triggerBlobDownload(file.blob, file.fileName ?? `${invoiceNo}.pdf`);
    } catch (err) {
      pushToast({
        title: 'Could not download invoice PDF',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    }
  };

  const handleDownloadReceiptPdf = async (id: string, receiptNo: string) => {
    try {
      const file = await learnerApi.downloadReceiptPdf(id);
      triggerBlobDownload(file.blob, file.fileName ?? `${receiptNo}.pdf`);
    } catch (err) {
      pushToast({
        title: 'Could not download receipt PDF',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    }
  };

  if (accountQuery.isLoading) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="My Account & Receipts" />
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (accountQuery.isError) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="My Account & Receipts" />
        <ErrorState error={accountQuery.error} onRetry={() => void accountQuery.refetch()} />
      </div>
    );
  }

  const acc = accountQuery.data;

  const invoiceColumns: DataTableColumn<InvoiceSummaryResponse>[] = [
    {
      key: 'invoiceNo',
      header: 'Invoice',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-black">{r.invoiceNo}</p>
          <p className="text-[11px] text-slate-600">{r.courseName ?? r.courseCode ?? ''}</p>
        </div>
      ),
    },
    {
      key: 'issuedOn',
      header: 'Issued',
      render: (r) => <DateTime value={r.issuedOn} mode="dateOnly" />,
    },
    {
      key: 'total',
      header: 'Grand Total',
      align: 'right',
      render: (r) => <Money value={r.grandTotal} />,
    },
    {
      key: 'due',
      header: 'Due',
      align: 'right',
      render: (r) => (
        <Money
          value={r.dueAmount}
          className={Number(r.dueAmount) > 0 ? 'font-bold text-rose-700' : 'text-emerald-700'}
        />
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge
          tone={
            r.status === 'PAID'
              ? 'success'
              : r.status === 'PARTIAL'
                ? 'warning'
                : r.status === 'CANCELLED'
                  ? 'danger'
                  : 'primary'
          }
        >
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setSelectedInvoiceId(r.id)}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            View
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void handleDownloadInvoicePdf(r.id, r.invoiceNo)}
          >
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            PDF
          </Button>
        </div>
      ),
    },
  ];

  const paymentColumns: DataTableColumn<PaymentResponse>[] = [
    {
      key: 'receiptNo',
      header: 'Receipt',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-black">{r.receiptNo}</p>
          <p className="text-[11px] text-slate-600">{r.invoiceNo}</p>
        </div>
      ),
    },
    {
      key: 'paidAt',
      header: 'Date (IST)',
      render: (r) => <DateTime value={r.paidAt} mode="datetime" showTz />,
    },
    {
      key: 'mode',
      header: 'Mode',
      render: (r) => <Badge tone="neutral">{r.mode}</Badge>,
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (r) => (
        <Money
          value={r.amount}
          className={r.entryType === 'REFUND' ? 'text-rose-700' : 'text-emerald-700'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Receipt',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setSelectedPaymentId(r.id)}
          >
            View
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void handleDownloadReceiptPdf(r.id, r.receiptNo)}
          >
            PDF
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="My Account & Receipts"
        subtitle={acc?.courseName ? `${acc.learnerName} · ${acc.courseName}` : acc?.learnerName}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Total Billed"
          value={formatInr(acc?.totalBilled ?? 0)}
          icon={<Receipt className="h-4 w-4" aria-hidden="true" />}
        />
        <KpiCard
          label="Total Paid"
          value={formatInr(acc?.totalPaid ?? 0)}
          tone="success"
          icon={<Wallet className="h-4 w-4" aria-hidden="true" />}
        />
        <KpiCard
          label="Total Due"
          value={formatInr(acc?.totalDue ?? 0)}
          sublabel={acc?.nextDueOn ? `Next due ${acc.nextDueOn}` : undefined}
          tone={Number(acc?.totalDue ?? 0) > 0 ? 'warning' : 'success'}
        />
        <KpiCard
          label="Overdue"
          value={formatInr(acc?.overdueAmount ?? 0)}
          tone={Number(acc?.overdueAmount ?? 0) > 0 ? 'danger' : 'success'}
        />
      </div>

      {/* Open instalments */}
      {(acc?.openInstalments ?? []).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm sm:text-base">Upcoming Instalments</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0">
            {acc!.openInstalments.map((inst) => (
              <div
                key={inst.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs sm:text-sm"
              >
                <div>
                  <p className="font-semibold text-black">{inst.label}</p>
                  <p className="text-[11px] text-slate-600">
                    {inst.invoiceNo} ·{' '}
                    {inst.dueBeforeTest ? (
                      'Due before RTO test'
                    ) : (
                      <>
                        Due <DateTime value={inst.dueOn} mode="dateOnly" />
                      </>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Money value={inst.remainingAmount} className="font-bold" />
                  <Badge tone="warning">{inst.status}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Tabs
        items={[
          { id: 'invoices', label: 'Invoices' },
          { id: 'payments', label: 'Payments & Receipts' },
          { id: 'credits', label: 'Credit Notes' },
        ]}
        activeId={tab}
        onChange={setTab}
      />

      {tab === 'invoices' && (
        <div className="space-y-3">
          <FilterBar
            search={invSearch}
            onSearchChange={(q) => {
              setInvSearch(q);
              setInvPage(0);
            }}
            searchPlaceholder="Search invoice number…"
          >
            <Select
              value={invStatus}
              onChange={(e) => {
                setInvStatus(e.target.value);
                setInvPage(0);
              }}
              className="w-36"
            >
              <option value="">All statuses</option>
              <option value="ISSUED">Issued</option>
              <option value="PARTIAL">Partial</option>
              <option value="PAID">Paid</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>
            <Select
              value={String(invPageSize)}
              onChange={(e) => {
                setInvPageSize(Number(e.target.value));
                setInvPage(0);
              }}
              className="w-24"
            >
              <option value="10">10 / pg</option>
              <option value="20">20 / pg</option>
              <option value="50">50 / pg</option>
            </Select>
          </FilterBar>
          {invoicesQuery.isError ? (
            <ErrorState error={invoicesQuery.error} onRetry={() => void invoicesQuery.refetch()} />
          ) : (
            <DataTable
              columns={invoiceColumns}
              data={invoicesQuery.data?.items ?? []}
              rowKey={(r) => r.id}
              loading={invoicesQuery.isLoading}
              hasFilters={Boolean(debouncedInvSearch || invStatus)}
              onClearFilters={() => {
                setInvSearch('');
                setInvStatus('');
              }}
              pageInfo={invoicesQuery.data}
              onPageChange={setInvPage}
              emptyTitle="No invoices yet"
            />
          )}
        </div>
      )}

      {tab === 'payments' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5">
            <Select
              value={payMode}
              onChange={(e) => {
                setPayMode(e.target.value);
                setPayPage(0);
              }}
              className="w-40"
            >
              <option value="">All modes</option>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="CHEQUE">Cheque</option>
            </Select>
            <Select
              value={String(payPageSize)}
              onChange={(e) => {
                setPayPageSize(Number(e.target.value));
                setPayPage(0);
              }}
              className="w-24"
            >
              <option value="10">10 / pg</option>
              <option value="20">20 / pg</option>
              <option value="50">50 / pg</option>
            </Select>
          </div>
          {paymentsQuery.isError ? (
            <ErrorState error={paymentsQuery.error} onRetry={() => void paymentsQuery.refetch()} />
          ) : (
            <DataTable
              columns={paymentColumns}
              data={paymentsQuery.data?.items ?? []}
              rowKey={(r) => r.id}
              loading={paymentsQuery.isLoading}
              hasFilters={Boolean(payMode)}
              onClearFilters={() => setPayMode('')}
              pageInfo={paymentsQuery.data}
              onPageChange={setPayPage}
              emptyTitle="No payments recorded yet"
            />
          )}
        </div>
      )}

      {tab === 'credits' && (
        <div className="space-y-3">
          {creditNotesQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : creditNotesQuery.isError ? (
            <ErrorState
              error={creditNotesQuery.error}
              onRetry={() => void creditNotesQuery.refetch()}
            />
          ) : (
            <DataTable
              columns={[
                {
                  key: 'no',
                  header: 'Credit Note',
                  render: (r) => <span className="font-mono font-semibold">{r.creditNoteNo}</span>,
                },
                { key: 'inv', header: 'Invoice', render: (r) => r.invoiceNo },
                {
                  key: 'date',
                  header: 'Date',
                  render: (r) => <DateTime value={r.issuedOn} mode="dateOnly" />,
                },
                {
                  key: 'amount',
                  header: 'Amount',
                  align: 'right',
                  render: (r) => <Money value={r.amount} className="text-emerald-700" />,
                },
                { key: 'reason', header: 'Reason', render: (r) => r.reason ?? '—' },
              ]}
              data={creditNotesQuery.data ?? []}
              rowKey={(r) => r.id}
              emptyTitle="No credit notes"
            />
          )}
        </div>
      )}

      {/* Invoice detail modal */}
      <Dialog
        open={Boolean(selectedInvoiceId)}
        onOpenChange={(open) => !open && setSelectedInvoiceId(null)}
      >
        <DialogContent title="Invoice Details" size="xl">
          {invoiceDetailQuery.isLoading ? (
            <LoadingSkeleton rows={5} />
          ) : invoiceDetailQuery.isError ? (
            <ErrorState
              error={invoiceDetailQuery.error}
              onRetry={() => void invoiceDetailQuery.refetch()}
            />
          ) : invoiceDetailQuery.data ? (
            <InvoiceView
              invoice={invoiceDetailQuery.data}
              onPrint={() => window.print()}
              onDownloadPdf={() =>
                void handleDownloadInvoicePdf(
                  invoiceDetailQuery.data.id,
                  invoiceDetailQuery.data.invoiceNo,
                )
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Receipt modal */}
      <Dialog
        open={Boolean(selectedPaymentId)}
        onOpenChange={(open) => !open && setSelectedPaymentId(null)}
      >
        <DialogContent title="Payment Receipt" size="lg">
          {receiptQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : receiptQuery.isError ? (
            <ErrorState error={receiptQuery.error} onRetry={() => void receiptQuery.refetch()} />
          ) : receiptQuery.data ? (
            <ReceiptView
              receipt={receiptQuery.data}
              onPrint={() => window.print()}
              onDownloadPdf={() =>
                void handleDownloadReceiptPdf(
                  receiptQuery.data.paymentId,
                  receiptQuery.data.receiptNo,
                )
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
