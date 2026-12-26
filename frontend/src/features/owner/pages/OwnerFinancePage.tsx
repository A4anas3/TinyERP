import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Download, Edit3, Eye, Plus, RotateCcw, Scale } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { FilterBar } from '@/components/erp/FilterBar';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { ErrorState } from '@/components/erp/States';
import { StatusPipeline } from '@/components/erp/StatusPipeline';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Tabs } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/context/ToastContext';
import { formatDateOnly, formatIstDateTime, todayIst } from '@/lib/datetime';
import { toDecimal } from '@/lib/money';
import { queryKeys } from '@/lib/queryKeys';
import { generateRequestKey } from '@/lib/requestKey';
import { AppError } from '@/types/api';
import { ownerApi } from '../api';
import { ConfirmReasonDialog } from '../components/ConfirmReasonDialog';
import { OwnerGuard } from '../components/OwnerGuard';
import { OwnerSubNav } from '../components/OwnerSubNav';
import { PageSizeBar } from '../components/PageSizeBar';
import {
  ExpenseCategoryBadge,
  InvoiceStatusBadge,
  PaymentTypeBadge,
} from '../components/StatusBadges';
import { useDebounce } from '../hooks/useDebounce';
import type {
  DueResponse,
  ExpenseCategory,
  ExpenseMode,
  ExpenseResponse,
  InvoiceStatus,
  InvoiceSummaryResponse,
  PaymentEntryType,
  PaymentMode,
  PaymentResponse,
} from '../types';

const INVOICE_STATUS_STAGES = [
  { key: 'ISSUED', label: 'Issued' },
  { key: 'PART_PAID', label: 'Part Paid' },
  { key: 'PAID', label: 'Paid', tone: 'success' as const },
  { key: 'CANCELLED', label: 'Cancelled', tone: 'danger' as const },
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'FUEL',
  'SERVICE',
  'VEHICLE_PAPER',
  'FINE',
  'SALARY',
  'RENT',
  'OTHER',
];

const EXPENSE_MODES: ExpenseMode[] = ['CASH', 'CARD', 'UPI', 'BANK'];
const PAYMENT_MODES: PaymentMode[] = ['CASH', 'CARD', 'UPI'];

function FinanceContent() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') ?? 'invoices';
  const [activeTab, setActiveTab] = useState(
    ['invoices', 'payments', 'dues', 'expenses'].includes(initialTab) ? initialTab : 'invoices',
  );

  const switchTab = (tab: string) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  /* -------------------- INVOICES STATE -------------------- */
  const [invQ, setInvQ] = useState('');
  const [invStatus, setInvStatus] = useState('');
  const [invFrom, setInvFrom] = useState('');
  const [invTo, setInvTo] = useState('');
  const [invPage, setInvPage] = useState(0);
  const [invSize, setInvSize] = useState(20);
  const [invSort, setInvSort] = useState<{ field: string; dir: 'asc' | 'desc' }>({
    field: 'issuedOn',
    dir: 'desc',
  });
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<InvoiceSummaryResponse | null>(null);

  const debInvQ = useDebounce(invQ, 300);
  const debInvFrom = useDebounce(invFrom, 300);
  const debInvTo = useDebounce(invTo, 300);

  const invoicesQuery = useQuery({
    queryKey: queryKeys.billing.invoices({
      scope: 'owner',
      q: debInvQ,
      status: invStatus,
      from: debInvFrom,
      to: debInvTo,
      page: invPage,
      size: invSize,
      sort: `${invSort.field},${invSort.dir}`,
    }),
    queryFn: ({ signal }) =>
      ownerApi.listInvoices(
        {
          q: debInvQ || undefined,
          status: (invStatus || undefined) as InvoiceStatus | undefined,
          from: debInvFrom || undefined,
          to: debInvTo || undefined,
          page: invPage,
          size: invSize,
          sort: `${invSort.field},${invSort.dir}`,
        },
        signal,
      ),
    enabled: activeTab === 'invoices',
    placeholderData: (prev) => prev,
  });

  const invoiceDetailQuery = useQuery({
    queryKey: queryKeys.billing.invoiceDetail(selectedInvoiceId ?? ''),
    queryFn: ({ signal }) => ownerApi.getInvoice(selectedInvoiceId!, signal),
    enabled: Boolean(selectedInvoiceId),
  });

  const cancelInvoiceMut = useMutation({
    mutationFn: ({ id, reason, version }: { id: string; reason: string; version: number }) =>
      ownerApi.cancelInvoice(id, { reason, version }),
    onSuccess: (updated) => {
      pushToast({ title: `Invoice ${updated.invoiceNo} cancelled`, tone: 'success' });
      setCancelTarget(null);
      void qc.invalidateQueries({ queryKey: ['billing', 'invoices'] });
      void qc.invalidateQueries({ queryKey: ['owner', 'dashboard'] });
      if (selectedInvoiceId === updated.id) {
        void qc.invalidateQueries({ queryKey: queryKeys.billing.invoiceDetail(updated.id) });
      }
    },
    onError: (err) => {
      pushToast({
        title: 'Could not cancel invoice',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const reissueInvoiceMut = useMutation({
    mutationFn: (id: string) => ownerApi.reissueInvoice(id),
    onSuccess: (created) => {
      pushToast({
        title: `Invoice reissued as ${created.invoiceNo}`,
        tone: 'success',
      });
      setSelectedInvoiceId(created.id);
      void qc.invalidateQueries({ queryKey: ['billing', 'invoices'] });
      void qc.invalidateQueries({ queryKey: ['owner', 'dashboard'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not reissue invoice',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  /* -------------------- PAYMENTS & REFUNDS STATE -------------------- */
  const [payEntryType, setPayEntryType] = useState(searchParams.get('entryType') ?? '');
  const [payMode, setPayMode] = useState(searchParams.get('mode') ?? '');
  const [payFrom, setPayFrom] = useState('');
  const [payTo, setPayTo] = useState('');
  const [payPage, setPayPage] = useState(0);
  const [paySize, setPaySize] = useState(20);
  const [paySort, setPaySort] = useState<{ field: string; dir: 'asc' | 'desc' }>({
    field: 'paidAt',
    dir: 'desc',
  });
  const [refundTarget, setRefundTarget] = useState<PaymentResponse | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundMode, setRefundMode] = useState<PaymentMode>('UPI');
  const [refundRef, setRefundRef] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundKey, setRefundKey] = useState('');

  const debPayFrom = useDebounce(payFrom, 300);
  const debPayTo = useDebounce(payTo, 300);

  const paymentsQuery = useQuery({
    queryKey: queryKeys.billing.payments({
      scope: 'owner',
      entryType: payEntryType,
      mode: payMode,
      from: debPayFrom,
      to: debPayTo,
      page: payPage,
      size: paySize,
      sort: `${paySort.field},${paySort.dir}`,
    }),
    queryFn: ({ signal }) =>
      ownerApi.listPayments(
        {
          entryType: (payEntryType || undefined) as PaymentEntryType | undefined,
          mode: (payMode || undefined) as PaymentMode | undefined,
          from: debPayFrom || undefined,
          to: debPayTo || undefined,
          page: payPage,
          size: paySize,
          sort: `${paySort.field},${paySort.dir}`,
        },
        signal,
      ),
    enabled: activeTab === 'payments',
    placeholderData: (prev) => prev,
  });

  const refundMut = useMutation({
    mutationFn: () =>
      ownerApi.refundPayment(refundTarget!.id, {
        amount: Number(refundAmount),
        mode: refundMode,
        referenceNo: refundMode === 'CASH' ? undefined : refundRef.trim() || undefined,
        reason: refundReason.trim(),
        requestKey: refundKey,
      }),
    onSuccess: (res) => {
      pushToast({
        title: `Refund recorded (${res.receiptNo})`,
        tone: 'success',
      });
      setRefundTarget(null);
      void qc.invalidateQueries({ queryKey: ['billing', 'payments'] });
      void qc.invalidateQueries({ queryKey: ['billing', 'invoices'] });
      void qc.invalidateQueries({ queryKey: ['billing', 'dues'] });
      void qc.invalidateQueries({ queryKey: ['owner', 'dashboard'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Refund failed',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  /* -------------------- DUES & SETTLEMENT STATE -------------------- */
  const [dueQ, setDueQ] = useState('');
  const [duePage, setDuePage] = useState(0);
  const [dueSize, setDueSize] = useState(20);
  const [dueSort, setDueSort] = useState<{ field: string; dir: 'asc' | 'desc' }>({
    field: 'overdueAmount',
    dir: 'desc',
  });
  const [settleTarget, setSettleTarget] = useState<DueResponse | null>(null);
  const [keepAmount, setKeepAmount] = useState('0');
  const [creditNotesLearnerId, setCreditNotesLearnerId] = useState<string | null>(null);

  const debDueQ = useDebounce(dueQ, 300);

  const duesQuery = useQuery({
    queryKey: queryKeys.billing.dues({
      q: debDueQ,
      page: duePage,
      size: dueSize,
      sort: `${dueSort.field},${dueSort.dir}`,
    }),
    queryFn: ({ signal }) =>
      ownerApi.listDues(
        {
          q: debDueQ || undefined,
          page: duePage,
          size: dueSize,
          sort: `${dueSort.field},${dueSort.dir}`,
        },
        signal,
      ),
    enabled: activeTab === 'dues',
    placeholderData: (prev) => prev,
  });

  const creditNotesQuery = useQuery({
    queryKey: queryKeys.billing.creditNotes(creditNotesLearnerId ?? ''),
    queryFn: ({ signal }) => ownerApi.listCreditNotes(creditNotesLearnerId!, signal),
    enabled: Boolean(creditNotesLearnerId),
  });

  const settleMut = useMutation({
    mutationFn: ({ learnerId, reason }: { learnerId: string; reason: string }) =>
      ownerApi.settleAccount(learnerId, {
        keepAmount: keepAmount !== '' ? Number(keepAmount) : undefined,
        reason: reason || undefined,
      }),
    onSuccess: (res) => {
      pushToast({
        title: `Account settled (${res.creditNotes.length} credit note${res.creditNotes.length === 1 ? '' : 's'})`,
        tone: 'success',
      });
      setSettleTarget(null);
      void qc.invalidateQueries({ queryKey: ['billing', 'dues'] });
      void qc.invalidateQueries({ queryKey: ['billing', 'invoices'] });
      void qc.invalidateQueries({ queryKey: ['owner', 'dashboard'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Settlement failed',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  /* -------------------- EXPENSES STATE (INCL. SALARY) -------------------- */
  const [expCategory, setExpCategory] = useState('');
  const [expFrom, setExpFrom] = useState('');
  const [expTo, setExpTo] = useState('');
  const [expPage, setExpPage] = useState(0);
  const [expSize, setExpSize] = useState(20);
  const [expSort, setExpSort] = useState<{ field: string; dir: 'asc' | 'desc' }>({
    field: 'expenseOn',
    dir: 'desc',
  });
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseResponse | null>(null);
  const [expDraft, setExpDraft] = useState({
    expenseOn: todayIst(),
    category: 'RENT' as ExpenseCategory,
    amount: '',
    description: '',
    vehicleCode: '',
    mode: 'UPI' as ExpenseMode,
  });

  const debExpFrom = useDebounce(expFrom, 300);
  const debExpTo = useDebounce(expTo, 300);

  const expensesQuery = useQuery({
    queryKey: queryKeys.billing.expenses({
      scope: 'owner',
      category: expCategory,
      from: debExpFrom,
      to: debExpTo,
      page: expPage,
      size: expSize,
      sort: `${expSort.field},${expSort.dir}`,
    }),
    queryFn: ({ signal }) =>
      ownerApi.listExpenses(
        {
          category: (expCategory || undefined) as ExpenseCategory | undefined,
          from: debExpFrom || undefined,
          to: debExpTo || undefined,
          page: expPage,
          size: expSize,
          sort: `${expSort.field},${expSort.dir}`,
        },
        signal,
      ),
    enabled: activeTab === 'expenses',
    placeholderData: (prev) => prev,
  });

  const saveExpenseMut = useMutation({
    mutationFn: () => {
      const amount = Number(expDraft.amount);
      if (editingExpense) {
        return ownerApi.updateExpense(editingExpense.id, {
          version: editingExpense.version,
          expenseOn: expDraft.expenseOn,
          category: expDraft.category,
          amount,
          description: expDraft.description.trim() || undefined,
          vehicleCode: expDraft.vehicleCode.trim() || undefined,
          mode: expDraft.mode,
        });
      }
      return ownerApi.createExpense({
        expenseOn: expDraft.expenseOn,
        category: expDraft.category,
        amount,
        description: expDraft.description.trim() || undefined,
        vehicleCode: expDraft.vehicleCode.trim() || undefined,
        mode: expDraft.mode,
      });
    },
    onSuccess: () => {
      pushToast({
        title: editingExpense ? 'Expense updated' : 'Expense recorded',
        tone: 'success',
      });
      setExpenseModalOpen(false);
      setEditingExpense(null);
      void qc.invalidateQueries({ queryKey: ['billing', 'expenses'] });
      void qc.invalidateQueries({ queryKey: ['owner', 'dashboard'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not save expense',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const openCreateExpense = () => {
    setEditingExpense(null);
    setExpDraft({
      expenseOn: todayIst(),
      category: 'RENT',
      amount: '',
      description: '',
      vehicleCode: '',
      mode: 'UPI',
    });
    setExpenseModalOpen(true);
  };

  const openEditExpense = (row: ExpenseResponse) => {
    setEditingExpense(row);
    setExpDraft({
      expenseOn: row.expenseOn,
      category: row.category,
      amount: row.amount,
      description: row.description ?? '',
      vehicleCode: row.vehicleCode ?? '',
      mode: row.mode ?? 'UPI',
    });
    setExpenseModalOpen(true);
  };

  const invoiceColumns: DataTableColumn<InvoiceSummaryResponse>[] = [
    { key: 'invoiceNo', header: 'Invoice #', sortField: 'invoiceNo', render: (r) => <span className="font-semibold">{r.invoiceNo}</span> },
    { key: 'learnerName', header: 'Learner', render: (r) => r.learnerName },
    { key: 'course', header: 'Course', render: (r) => r.courseName ?? r.courseCode ?? '—' },
    { key: 'issuedOn', header: 'Issued On', sortField: 'issuedOn', render: (r) => formatDateOnly(r.issuedOn) },
    { key: 'grandTotal', header: 'Total', align: 'right', sortField: 'grandTotal', render: (r) => <Money value={r.grandTotal} /> },
    { key: 'dueAmount', header: 'Due', align: 'right', sortField: 'dueAmount', render: (r) => <Money value={r.dueAmount} /> },
    { key: 'status', header: 'Status', sortField: 'status', render: (r) => <InvoiceStatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => setSelectedInvoiceId(r.id)}>
            <Eye className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              void ownerApi.downloadInvoicePdf(r.id, r.invoiceNo).catch((err: unknown) =>
                pushToast({
                  title: 'PDF download failed',
                  description: err instanceof Error ? err.message : 'Try again.',
                  tone: 'error',
                }),
              )
            }
            aria-label={`Download PDF ${r.invoiceNo}`}
          >
            <Download className="h-3.5 w-3.5" />
          </Button>
          {r.status !== 'CANCELLED' && toDecimal(r.paidAmount).eq(0) && (
            <Button size="sm" variant="danger" onClick={() => setCancelTarget(r)}>
              <Ban className="h-3.5 w-3.5" />
              Cancel
            </Button>
          )}
          {r.status === 'CANCELLED' && (
            <Button
              size="sm"
              variant="secondary"
              loading={reissueInvoiceMut.isPending}
              onClick={() => reissueInvoiceMut.mutate(r.id)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reissue
            </Button>
          )}
        </div>
      ),
    },
  ];

  const paymentColumns: DataTableColumn<PaymentResponse>[] = [
    { key: 'receiptNo', header: 'Receipt #', sortField: 'receiptNo', render: (r) => <span className="font-semibold">{r.receiptNo}</span> },
    { key: 'invoiceNo', header: 'Invoice #', render: (r) => r.invoiceNo },
    { key: 'learnerName', header: 'Learner', render: (r) => r.learnerName },
    { key: 'entryType', header: 'Type', render: (r) => <PaymentTypeBadge entryType={r.entryType} /> },
    { key: 'mode', header: 'Mode', render: (r) => <Badge tone="neutral">{r.mode}</Badge> },
    { key: 'amount', header: 'Amount', align: 'right', sortField: 'amount', render: (r) => <Money value={r.amount} /> },
    { key: 'paidAt', header: 'Paid At (IST)', sortField: 'paidAt', render: (r) => formatIstDateTime(r.paidAt) },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              void ownerApi.downloadReceiptPdf(r.id, r.receiptNo).catch((err: unknown) =>
                pushToast({
                  title: 'Receipt PDF failed',
                  description: err instanceof Error ? err.message : 'Try again.',
                  tone: 'error',
                }),
              )
            }
          >
            <Download className="h-3.5 w-3.5" />
            PDF
          </Button>
          {r.entryType === 'RECEIPT' && (
            <Button
              size="sm"
              variant="warning"
              onClick={() => {
                setRefundTarget(r);
                setRefundAmount(r.amount);
                setRefundMode(r.mode);
                setRefundRef('');
                setRefundReason('');
                setRefundKey(generateRequestKey('refund'));
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Refund
            </Button>
          )}
        </div>
      ),
    },
  ];

  const duesColumns: DataTableColumn<DueResponse>[] = [
    {
      key: 'learner',
      header: 'Learner',
      render: (r) => (
        <div>
          <p className="font-semibold text-black">{r.learnerName}</p>
          <p className="text-xs text-slate-600">{r.learnerPhone ?? '—'}</p>
        </div>
      ),
    },
    { key: 'course', header: 'Course', render: (r) => r.courseName ?? '—' },
    { key: 'totalBilled', header: 'Billed', align: 'right', render: (r) => <Money value={r.totalBilled} /> },
    { key: 'totalPaid', header: 'Paid', align: 'right', render: (r) => <Money value={r.totalPaid} /> },
    { key: 'totalDue', header: 'Due', align: 'right', sortField: 'totalDue', render: (r) => <Money value={r.totalDue} className="font-semibold" /> },
    {
      key: 'overdueAmount',
      header: 'Overdue',
      align: 'right',
      sortField: 'overdueAmount',
      render: (r) => (
        <Money
          value={r.overdueAmount}
          className={toDecimal(r.overdueAmount).gt(0) ? 'font-semibold text-rose-700' : undefined}
        />
      ),
    },
    {
      key: 'status',
      header: 'Flag',
      render: (r) =>
        r.needsSettlement ? <Badge tone="warning">Needs Settlement</Badge> : <Badge tone="neutral">Open</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setCreditNotesLearnerId(r.learnerId)}
          >
            Credit Notes
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              setSettleTarget(r);
              setKeepAmount('0');
            }}
          >
            <Scale className="h-3.5 w-3.5" />
            Settle
          </Button>
        </div>
      ),
    },
  ];

  const expenseColumns: DataTableColumn<ExpenseResponse>[] = [
    { key: 'expenseOn', header: 'Date', sortField: 'expenseOn', render: (r) => formatDateOnly(r.expenseOn) },
    { key: 'category', header: 'Category', sortField: 'category', render: (r) => <ExpenseCategoryBadge category={r.category} /> },
    {
      key: 'description',
      header: 'Description',
      render: (r) => (
        <div>
          <p className="text-black">{r.description ?? '—'}</p>
          {r.sourceRef && (
            <p className="font-mono text-[11px] text-slate-600">System: {r.sourceRef}</p>
          )}
        </div>
      ),
    },
    { key: 'vehicle', header: 'Vehicle', render: (r) => r.vehicleCode ?? '—' },
    { key: 'mode', header: 'Mode', render: (r) => r.mode ?? '—' },
    { key: 'amount', header: 'Amount', align: 'right', sortField: 'amount', render: (r) => <Money value={r.amount} className="font-semibold" /> },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) =>
        r.sourceRef ? (
          <Badge tone="neutral">Auto-posted</Badge>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => openEditExpense(r)}>
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </Button>
        ),
    },
  ];

  return (
    <div className="space-y-3">
      <OwnerSubNav />

      <ModuleHeader
        title="Owner Finance Control"
        subtitle="Cancel or reissue invoices, issue refunds, settle cancelled accounts, view credit notes, and manage all expenses including SALARY."
        onNew={activeTab === 'expenses' ? openCreateExpense : undefined}
        newLabel="New Expense"
      />

      <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <Tabs
          activeId={activeTab}
          onChange={switchTab}
          items={[
            { id: 'invoices', label: 'Invoices' },
            { id: 'payments', label: 'Payments & Refunds' },
            { id: 'dues', label: 'Dues & Settlement' },
            { id: 'expenses', label: 'Expenses (incl. Salary)' },
          ]}
        />

        <div className="p-3 sm:p-4">
          {activeTab === 'invoices' && (
            <>
              <FilterBar
                search={invQ}
                onSearchChange={(q) => {
                  setInvQ(q);
                  setInvPage(0);
                }}
                searchPlaceholder="Search invoice #, learner name…"
              >
                <Select
                  value={invStatus}
                  onChange={(e) => {
                    setInvStatus(e.target.value);
                    setInvPage(0);
                  }}
                  aria-label="Invoice status"
                  className="w-auto min-w-36"
                >
                  <option value="">All statuses</option>
                  <option value="ISSUED">Issued</option>
                  <option value="PART_PAID">Part Paid</option>
                  <option value="PAID">Paid</option>
                  <option value="CANCELLED">Cancelled</option>
                </Select>
                <Input
                  type="date"
                  value={invFrom}
                  onChange={(e) => {
                    setInvFrom(e.target.value);
                    setInvPage(0);
                  }}
                  aria-label="Invoices from date"
                  className="w-auto"
                />
                <Input
                  type="date"
                  value={invTo}
                  onChange={(e) => {
                    setInvTo(e.target.value);
                    setInvPage(0);
                  }}
                  aria-label="Invoices to date"
                  className="w-auto"
                />
              </FilterBar>
              <PageSizeBar
                pageSize={invSize}
                onPageSizeChange={(sz) => {
                  setInvSize(sz);
                  setInvPage(0);
                }}
                totalItems={invoicesQuery.data?.totalItems}
                isFetching={invoicesQuery.isFetching}
                onRefresh={() => void invoicesQuery.refetch()}
              />
              {invoicesQuery.isError ? (
                <ErrorState error={invoicesQuery.error} onRetry={() => void invoicesQuery.refetch()} />
              ) : (
                <DataTable
                  columns={invoiceColumns}
                  data={invoicesQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  loading={invoicesQuery.isLoading}
                  hasFilters={Boolean(invQ || invStatus || invFrom || invTo)}
                  onClearFilters={() => {
                    setInvQ('');
                    setInvStatus('');
                    setInvFrom('');
                    setInvTo('');
                    setInvPage(0);
                  }}
                  onRowClick={(r) => setSelectedInvoiceId(r.id)}
                  sortField={invSort.field}
                  sortDir={invSort.dir}
                  onSortChange={(field, dir) => {
                    setInvSort({ field, dir });
                    setInvPage(0);
                  }}
                  pageInfo={invoicesQuery.data}
                  onPageChange={setInvPage}
                />
              )}
            </>
          )}

          {activeTab === 'payments' && (
            <>
              <FilterBar>
                <Select
                  value={payEntryType}
                  onChange={(e) => {
                    setPayEntryType(e.target.value);
                    setPayPage(0);
                  }}
                  aria-label="Payment entry type"
                  className="w-auto min-w-36"
                >
                  <option value="">Receipts & Refunds</option>
                  <option value="RECEIPT">Receipts only</option>
                  <option value="REFUND">Refunds only</option>
                </Select>
                <Select
                  value={payMode}
                  onChange={(e) => {
                    setPayMode(e.target.value);
                    setPayPage(0);
                  }}
                  aria-label="Payment mode"
                  className="w-auto min-w-32"
                >
                  <option value="">All modes</option>
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
                <Input
                  type="date"
                  value={payFrom}
                  onChange={(e) => {
                    setPayFrom(e.target.value);
                    setPayPage(0);
                  }}
                  aria-label="Payments from date"
                  className="w-auto"
                />
                <Input
                  type="date"
                  value={payTo}
                  onChange={(e) => {
                    setPayTo(e.target.value);
                    setPayPage(0);
                  }}
                  aria-label="Payments to date"
                  className="w-auto"
                />
              </FilterBar>
              <PageSizeBar
                pageSize={paySize}
                onPageSizeChange={(sz) => {
                  setPaySize(sz);
                  setPayPage(0);
                }}
                totalItems={paymentsQuery.data?.totalItems}
                isFetching={paymentsQuery.isFetching}
                onRefresh={() => void paymentsQuery.refetch()}
              />
              {paymentsQuery.isError ? (
                <ErrorState error={paymentsQuery.error} onRetry={() => void paymentsQuery.refetch()} />
              ) : (
                <DataTable
                  columns={paymentColumns}
                  data={paymentsQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  loading={paymentsQuery.isLoading}
                  hasFilters={Boolean(payEntryType || payMode || payFrom || payTo)}
                  onClearFilters={() => {
                    setPayEntryType('');
                    setPayMode('');
                    setPayFrom('');
                    setPayTo('');
                    setPayPage(0);
                  }}
                  sortField={paySort.field}
                  sortDir={paySort.dir}
                  onSortChange={(field, dir) => {
                    setPaySort({ field, dir });
                    setPayPage(0);
                  }}
                  pageInfo={paymentsQuery.data}
                  onPageChange={setPayPage}
                />
              )}
            </>
          )}

          {activeTab === 'dues' && (
            <>
              <FilterBar
                search={dueQ}
                onSearchChange={(q) => {
                  setDueQ(q);
                  setDuePage(0);
                }}
                searchPlaceholder="Search learner name, phone, course…"
              />
              <PageSizeBar
                pageSize={dueSize}
                onPageSizeChange={(sz) => {
                  setDueSize(sz);
                  setDuePage(0);
                }}
                totalItems={duesQuery.data?.totalItems}
                isFetching={duesQuery.isFetching}
                onRefresh={() => void duesQuery.refetch()}
              />
              {duesQuery.isError ? (
                <ErrorState error={duesQuery.error} onRetry={() => void duesQuery.refetch()} />
              ) : (
                <DataTable
                  columns={duesColumns}
                  data={duesQuery.data?.items ?? []}
                  rowKey={(r) => r.learnerId}
                  loading={duesQuery.isLoading}
                  hasFilters={Boolean(dueQ)}
                  onClearFilters={() => {
                    setDueQ('');
                    setDuePage(0);
                  }}
                  sortField={dueSort.field}
                  sortDir={dueSort.dir}
                  onSortChange={(field, dir) => {
                    setDueSort({ field, dir });
                    setDuePage(0);
                  }}
                  pageInfo={duesQuery.data}
                  onPageChange={setDuePage}
                  emptyTitle="No outstanding dues"
                  emptyDescription="Every learner account currently has a zero balance."
                />
              )}
            </>
          )}

          {activeTab === 'expenses' && (
            <>
              <div className="mb-2 flex justify-end">
                <Button type="button" variant="primary" size="sm" onClick={openCreateExpense}>
                  <Plus className="h-3.5 w-3.5" />
                  Record Expense
                </Button>
              </div>
              <FilterBar>
                <Select
                  value={expCategory}
                  onChange={(e) => {
                    setExpCategory(e.target.value);
                    setExpPage(0);
                  }}
                  aria-label="Expense category"
                  className="w-auto min-w-36"
                >
                  <option value="">All categories</option>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c.replaceAll('_', ' ')}
                    </option>
                  ))}
                </Select>
                <Input
                  type="date"
                  value={expFrom}
                  onChange={(e) => {
                    setExpFrom(e.target.value);
                    setExpPage(0);
                  }}
                  aria-label="Expenses from date"
                  className="w-auto"
                />
                <Input
                  type="date"
                  value={expTo}
                  onChange={(e) => {
                    setExpTo(e.target.value);
                    setExpPage(0);
                  }}
                  aria-label="Expenses to date"
                  className="w-auto"
                />
              </FilterBar>
              <PageSizeBar
                pageSize={expSize}
                onPageSizeChange={(sz) => {
                  setExpSize(sz);
                  setExpPage(0);
                }}
                totalItems={expensesQuery.data?.totalItems}
                isFetching={expensesQuery.isFetching}
                onRefresh={() => void expensesQuery.refetch()}
              />
              {expensesQuery.isError ? (
                <ErrorState error={expensesQuery.error} onRetry={() => void expensesQuery.refetch()} />
              ) : (
                <DataTable
                  columns={expenseColumns}
                  data={expensesQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  loading={expensesQuery.isLoading}
                  hasFilters={Boolean(expCategory || expFrom || expTo)}
                  onClearFilters={() => {
                    setExpCategory('');
                    setExpFrom('');
                    setExpTo('');
                    setExpPage(0);
                  }}
                  sortField={expSort.field}
                  sortDir={expSort.dir}
                  onSortChange={(field, dir) => {
                    setExpSort({ field, dir });
                    setExpPage(0);
                  }}
                  pageInfo={expensesQuery.data}
                  onPageChange={setExpPage}
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* Invoice Detail Dialog */}
      <Dialog
        open={Boolean(selectedInvoiceId)}
        onOpenChange={(open) => {
          if (!open) setSelectedInvoiceId(null);
        }}
      >
        <DialogContent
          title={invoiceDetailQuery.data ? `Invoice ${invoiceDetailQuery.data.invoiceNo}` : 'Invoice Details'}
          size="xl"
        >
          {invoiceDetailQuery.isLoading ? (
            <p className="text-xs text-slate-600">Loading invoice…</p>
          ) : invoiceDetailQuery.isError ? (
            <ErrorState error={invoiceDetailQuery.error} onRetry={() => void invoiceDetailQuery.refetch()} />
          ) : invoiceDetailQuery.data ? (
            <div className="space-y-4 text-xs sm:text-sm">
              <StatusPipeline stages={INVOICE_STATUS_STAGES} currentStage={invoiceDetailQuery.data.status} />
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-medium text-slate-600">Learner</p>
                  <p className="font-semibold text-black">{invoiceDetailQuery.data.learnerName}</p>
                  <p className="text-xs text-slate-700">{invoiceDetailQuery.data.learnerPhone ?? '—'}</p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-600">GST Split</p>
                  <p className="tabular-nums">
                    Taxable: <Money value={invoiceDetailQuery.data.taxableAmount} />
                  </p>
                  <p className="text-xs tabular-nums text-slate-700">
                    CGST <Money value={invoiceDetailQuery.data.cgstAmount} /> · SGST{' '}
                    <Money value={invoiceDetailQuery.data.sgstAmount} />
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-600">Totals</p>
                  <p className="font-bold tabular-nums">
                    Grand Total: <Money value={invoiceDetailQuery.data.grandTotal} />
                  </p>
                  <p className="text-xs tabular-nums">
                    Paid: <Money value={invoiceDetailQuery.data.paidAmount} /> · Due:{' '}
                    <Money value={invoiceDetailQuery.data.dueAmount} />
                  </p>
                </div>
              </div>
              {invoiceDetailQuery.data.cancelReason && (
                <p className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                  <strong>Cancel Reason:</strong> {invoiceDetailQuery.data.cancelReason}
                </p>
              )}
              <Table className="text-xs">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="px-2 py-1.5">Line</TableHead>
                    <TableHead className="px-2 py-1.5">Type</TableHead>
                    <TableHead className="px-2 py-1.5 text-right">Taxable</TableHead>
                    <TableHead className="px-2 py-1.5 text-right">GST</TableHead>
                    <TableHead className="px-2 py-1.5 text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...invoiceDetailQuery.data.lines, ...invoiceDetailQuery.data.governmentFeeLines].map((line) => (
                    <TableRow key={line.id}>
                      <TableCell className="px-2 py-1.5 text-xs">{line.description}</TableCell>
                      <TableCell className="px-2 py-1.5 text-xs">{line.incomeType}</TableCell>
                      <TableCell className="px-2 py-1.5 text-right text-xs tabular-nums"><Money value={line.taxableAmount} /></TableCell>
                      <TableCell className="px-2 py-1.5 text-right text-xs tabular-nums"><Money value={line.gstAmount} /></TableCell>
                      <TableCell className="px-2 py-1.5 text-right text-xs font-semibold tabular-nums"><Money value={line.lineTotal} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    void ownerApi.downloadInvoicePdf(
                      invoiceDetailQuery.data!.id,
                      invoiceDetailQuery.data!.invoiceNo,
                    )
                  }
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </Button>
                {invoiceDetailQuery.data.status === 'CANCELLED' && (
                  <Button
                    variant="primary"
                    size="sm"
                    loading={reissueInvoiceMut.isPending}
                    onClick={() => reissueInvoiceMut.mutate(invoiceDetailQuery.data!.id)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reissue Invoice
                  </Button>
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Cancel Invoice Dialog */}
      <ConfirmReasonDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
        title={`Cancel invoice ${cancelTarget?.invoiceNo ?? ''}?`}
        description="Cancelling marks this invoice void. Only unpaid invoices can be cancelled."
        consequences={
          <span>
            You can reissue a replacement invoice later using <strong>Reissue</strong>, which links back to this invoice.
          </span>
        }
        reasonRequired
        confirmLabel="Cancel Invoice"
        dismissLabel="Keep Invoice"
        loading={cancelInvoiceMut.isPending}
        onConfirm={(reason) =>
          cancelInvoiceMut.mutate({
            id: cancelTarget!.id,
            reason,
            version: cancelTarget!.version,
          })
        }
      />

      {/* Refund Payment Dialog */}
      <Dialog
        open={Boolean(refundTarget)}
        onOpenChange={(open) => {
          if (!open) setRefundTarget(null);
        }}
      >
        <DialogContent
          title={`Refund receipt ${refundTarget?.receiptNo ?? ''}`}
          description="Refunds always append a new REFUND ledger row; original receipts are never deleted."
          size="md"
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!refundReason.trim() || !refundAmount || Number(refundAmount) <= 0) return;
              refundMut.mutate();
            }}
          >
            <Field label="Refund Amount (INR)" required>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                max={refundTarget?.amount}
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                required
              />
            </Field>
            <Field label="Refund Mode" required>
              <Select value={refundMode} onChange={(e) => setRefundMode(e.target.value as PaymentMode)}>
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </Field>
            {refundMode !== 'CASH' && (
              <Field label="Reference Number" required>
                <Input
                  value={refundRef}
                  onChange={(e) => setRefundRef(e.target.value)}
                  placeholder="UTR / card reversal ref"
                  required
                />
              </Field>
            )}
            <Field label="Reason" required>
              <Textarea
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Reason for refund…"
                required
              />
            </Field>
            <p className="font-mono text-[11px] text-slate-500">Idempotency key: {refundKey}</p>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setRefundTarget(null)}>
                Dismiss
              </Button>
              <Button type="submit" variant="danger" loading={refundMut.isPending}>
                Confirm Refund
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Settle Account Dialog */}
      <ConfirmReasonDialog
        open={Boolean(settleTarget)}
        onOpenChange={(open) => {
          if (!open) setSettleTarget(null);
        }}
        title={`Settle account for ${settleTarget?.learnerName ?? ''}?`}
        description="Issues credit notes for the remaining balance, cancels open instalments, sets due to ₹0.00, and clears needs_settlement."
        consequences={
          <span>
            Current due: <strong><Money value={settleTarget?.totalDue ?? '0'} /></strong>. Fee reminders stop after settlement.
          </span>
        }
        extraFields={
          <Field
            label="Amount to Keep (INR)"
            hint="Leave 0 to credit the entire remaining balance."
          >
            <Input
              type="number"
              step="0.01"
              min="0"
              value={keepAmount}
              onChange={(e) => setKeepAmount(e.target.value)}
            />
          </Field>
        }
        reasonLabel="Settlement Reason"
        confirmLabel="Settle Account"
        dismissLabel="Keep Open"
        tone="warning"
        loading={settleMut.isPending}
        onConfirm={(reason) =>
          settleMut.mutate({ learnerId: settleTarget!.learnerId, reason })
        }
      />

      {/* Credit Notes Dialog */}
      <Dialog
        open={Boolean(creditNotesLearnerId)}
        onOpenChange={(open) => {
          if (!open) setCreditNotesLearnerId(null);
        }}
      >
        <DialogContent title="Credit Notes" size="lg">
          {creditNotesQuery.isLoading ? (
            <p className="text-xs text-slate-600">Loading credit notes…</p>
          ) : creditNotesQuery.isError ? (
            <ErrorState error={creditNotesQuery.error} onRetry={() => void creditNotesQuery.refetch()} />
          ) : (creditNotesQuery.data ?? []).length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-600">No credit notes issued for this learner.</p>
          ) : (
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-2 py-2">Credit Note #</TableHead>
                  <TableHead className="px-2 py-2">Invoice #</TableHead>
                  <TableHead className="px-2 py-2">Date</TableHead>
                  <TableHead className="px-2 py-2 text-right">Amount</TableHead>
                  <TableHead className="px-2 py-2">Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {creditNotesQuery.data!.map((cn) => (
                  <TableRow key={cn.id}>
                    <TableCell className="px-2 py-2 text-xs font-semibold">{cn.creditNoteNo}</TableCell>
                    <TableCell className="px-2 py-2 text-xs">{cn.invoiceNo}</TableCell>
                    <TableCell className="px-2 py-2 text-xs">{formatDateOnly(cn.issuedOn)}</TableCell>
                    <TableCell className="px-2 py-2 text-right text-xs tabular-nums"><Money value={cn.amount} /></TableCell>
                    <TableCell className="px-2 py-2 text-xs">{cn.reason ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
      </Dialog>

      {/* Expense Create / Edit Dialog */}
      <Dialog
        open={expenseModalOpen}
        onOpenChange={(open) => {
          setExpenseModalOpen(open);
          if (!open) setEditingExpense(null);
        }}
      >
        <DialogContent
          title={editingExpense ? 'Edit Expense' : 'Record Expense'}
          description="Owners can record and view all categories including SALARY."
          size="md"
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              saveExpenseMut.mutate();
            }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Date" required>
                <Input
                  type="date"
                  value={expDraft.expenseOn}
                  onChange={(e) => setExpDraft((p) => ({ ...p, expenseOn: e.target.value }))}
                  required
                />
              </Field>
              <Field label="Category" required>
                <Select
                  value={expDraft.category}
                  onChange={(e) => setExpDraft((p) => ({ ...p, category: e.target.value as ExpenseCategory }))}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c.replaceAll('_', ' ')}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Amount (INR)" required>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={expDraft.amount}
                  onChange={(e) => setExpDraft((p) => ({ ...p, amount: e.target.value }))}
                  required
                />
              </Field>
              <Field label="Payment Mode">
                <Select
                  value={expDraft.mode}
                  onChange={(e) => setExpDraft((p) => ({ ...p, mode: e.target.value as ExpenseMode }))}
                >
                  {EXPENSE_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Vehicle Code (optional)">
              <Input
                value={expDraft.vehicleCode}
                onChange={(e) => setExpDraft((p) => ({ ...p, vehicleCode: e.target.value }))}
                placeholder="e.g. CAR-01"
              />
            </Field>
            <Field label="Description">
              <Textarea
                value={expDraft.description}
                onChange={(e) => setExpDraft((p) => ({ ...p, description: e.target.value }))}
                rows={2}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setExpenseModalOpen(false)}>
                Discard
              </Button>
              <Button type="submit" variant="success" loading={saveExpenseMut.isPending}>
                Save Expense
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function OwnerFinancePage() {
  return (
    <OwnerGuard>
      <FinanceContent />
    </OwnerGuard>
  );
}
