import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Baby, Eye, FileDown, Receipt, Wallet } from 'lucide-react';
import { formatInr } from '@/lib/money';
import { queryKeys } from '@/lib/queryKeys';
import { triggerBlobDownload } from '@/services/api';
import { useToast } from '@/context/ToastContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Select } from '@/components/ui/Field';
import { Tabs } from '@/components/ui/Tabs';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { DateTime } from '@/components/erp/DateTime';
import { FilterBar } from '@/components/erp/FilterBar';
import { KpiCard } from '@/components/erp/KpiCard';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { InvoiceView } from '@/components/shared/InvoiceView';
import { ReceiptView } from '@/components/shared/ReceiptView';
import { parentApi } from '../api';
import type { ParentInvoiceSummaryResponse, ParentPaymentResponse } from '../types';
import { ChildSelectorBar, useDebounce, useSelectedChild } from '../useSelectedChild';

export function ParentAccountPage() {
  const { pushToast } = useToast();
  const { childrenQuery, children, selectedChild, selectChild } = useSelectedChild();
  const learnerId = selectedChild?.learnerId;

  const [tab, setTab] = useState('invoices');
  const [invSearch, setInvSearch] = useState('');
  const debouncedSearch = useDebounce(invSearch, 300);
  const [invStatus, setInvStatus] = useState('');
  const [invPage, setInvPage] = useState(0);
  const [invPageSize, setInvPageSize] = useState(10);

  const [payMode, setPayMode] = useState('');
  const [payPage, setPayPage] = useState(0);
  const [payPageSize, setPayPageSize] = useState(10);

  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);

  const accountQuery = useQuery({
    queryKey: learnerId ? queryKeys.me.childAccount(learnerId) : ['me', 'children', 'none', 'acc'],
    queryFn: ({ signal }) => parentApi.getChildAccount(learnerId!, signal),
    enabled: Boolean(learnerId),
  });

  const invoicesQuery = useQuery({
    queryKey: queryKeys.billing.invoices({
      learnerId,
      q: debouncedSearch,
      status: invStatus,
      page: invPage,
      size: invPageSize,
    }),
    queryFn: ({ signal }) =>
      parentApi.listInvoices(
        {
          learnerId: learnerId!,
          q: debouncedSearch || undefined,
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
      parentApi.listPayments(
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
    queryFn: ({ signal }) => parentApi.listCreditNotes(learnerId!, signal),
    enabled: Boolean(learnerId) && tab === 'credits',
  });

  const invoiceDetailQuery = useQuery({
    queryKey: selectedInvoiceId ? queryKeys.billing.invoiceDetail(selectedInvoiceId) : ['inv', 'none'],
    queryFn: ({ signal }) => parentApi.getInvoice(selectedInvoiceId!, signal),
    enabled: Boolean(selectedInvoiceId),
  });

  const receiptQuery = useQuery({
    queryKey: selectedPaymentId ? ['receipt', selectedPaymentId] : ['receipt', 'none'],
    queryFn: ({ signal }) => parentApi.getReceipt(selectedPaymentId!, signal),
    enabled: Boolean(selectedPaymentId),
  });

  const handleDownloadInvoicePdf = async (id: string, invoiceNo: string) => {
    try {
      const file = await parentApi.downloadInvoicePdf(id);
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
      const file = await parentApi.downloadReceiptPdf(id);
      triggerBlobDownload(file.blob, file.fileName ?? `${receiptNo}.pdf`);
    } catch (err) {
      pushToast({
        title: 'Could not download receipt PDF',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    }
  };

  if (childrenQuery.isLoading) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="Account & Receipts" />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (children.length === 0) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="Account & Receipts" />
        <EmptyState
          title="No linked child with consent"
          icon={<Baby className="h-5 w-5" aria-hidden="true" />}
        />
      </div>
    );
  }

  const invoiceColumns: DataTableColumn<ParentInvoiceSummaryResponse>[] = [
    {
      key: 'invoiceNo',
      header: 'Invoice',
      render: (r) => <span className="font-mono font-semibold text-black">{r.invoiceNo}</span>,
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
      render: (r) => <Badge tone={r.status === 'PAID' ? 'success' : 'warning'}>{r.status}</Badge>,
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

  const paymentColumns: DataTableColumn<ParentPaymentResponse>[] = [
    {
      key: 'receiptNo',
      header: 'Receipt',
      render: (r) => <span className="font-mono font-semibold text-black">{r.receiptNo}</span>,
    },
    {
      key: 'paidAt',
      header: 'Date (IST)',
      render: (r) => <DateTime value={r.paidAt} mode="datetime" showTz />,
    },
    { key: 'mode', header: 'Mode', render: (r) => <Badge tone="neutral">{r.mode}</Badge> },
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

  const acc = accountQuery.data;

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Account & Receipts"
        subtitle="Read-only fee ledger, invoices, and payment receipts for your child."
      />

      <ChildSelectorBar
        childrenList={children}
        selectedChild={selectedChild}
        onSelect={(id) => {
          setInvPage(0);
          setPayPage(0);
          setSelectedInvoiceId(null);
          setSelectedPaymentId(null);
          selectChild(id);
        }}
      />

      {accountQuery.isError ? (
        <ErrorState error={accountQuery.error} onRetry={() => void accountQuery.refetch()} />
      ) : (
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
            tone={Number(acc?.totalDue ?? 0) > 0 ? 'warning' : 'success'}
          />
          <KpiCard
            label="Overdue"
            value={formatInr(acc?.overdueAmount ?? 0)}
            tone={Number(acc?.overdueAmount ?? 0) > 0 ? 'danger' : 'success'}
          />
        </div>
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
              pageInfo={invoicesQuery.data}
              onPageChange={setInvPage}
              emptyTitle="No invoices yet"
            />
          )}
        </div>
      )}

      {tab === 'payments' && (
        <div className="space-y-3">
          <div className="flex flex-wrap justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5">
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
              pageInfo={paymentsQuery.data}
              onPageChange={setPayPage}
              emptyTitle="No payments yet"
            />
          )}
        </div>
      )}

      {tab === 'credits' && (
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
          loading={creditNotesQuery.isLoading}
          emptyTitle="No credit notes"
        />
      )}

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
