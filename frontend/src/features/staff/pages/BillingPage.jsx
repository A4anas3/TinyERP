import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Plus } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { todayIst } from '@/lib/datetime';
import { generateRequestKey } from '@/lib/requestKey';
import { useAuth } from '@/context/AuthContext';
import { canPerformAction } from '@/permissions/permissions';
import { useToast } from '@/context/ToastContext';
import {
  DataTable,
  DateTime,
  ErrorState,
  FilterBar,
  LoadingSkeleton,
  ModuleHeader,
  Money,
} from '@/components/erp';
import { InvoiceView, ReceiptView } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Tabs } from '@/components/ui/tabs';
import { staffApi } from '../api';
import { useDebounce, useListParams } from '../hooks/useDebounce';
import { DetailToggle, ListSummary, PageSizeSelector, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription } from '../utils';
import {
  NON_SALARY_EXPENSE_CATEGORIES,
} from '../types';

export function BillingPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const canOwnerFinance = canPerformAction(user, 'cancelOrReissueInvoice');

  const list = useListParams('billing', { size: 10 });
  const detailed = list.getParam('details') === 'all';
  const detailToggle = <DetailToggle expanded={detailed} onChange={show => list.updateParams({ details: show ? 'all' : null })} />;
  const activeTab = list.getParam('tab') || 'invoices';
  const debouncedQ = useDebounce(list.q, 300);

  const [selectedInvoiceId, setSelectedInvoiceId] = useState(
    list.getParam('invoiceId') || null,
  );
  const [selectedReceiptId, setSelectedReceiptId] = useState(null);

  // Record payment state — requestKey reused for retries of the same attempt!
  const [payOpen, setPayOpen] = useState(false);
  const [payKey, setPayKey] = useState(() => generateRequestKey('pay'));
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('UPI');
  const [payRef, setPayRef] = useState('');
  const [payAt, setPayAt] = useState('');
  const [payNote, setPayNote] = useState('');

  // Non-salary expense state (SALARY strictly forbidden on staff screens!)
  const [expOpen, setExpOpen] = useState(false);
  const [editExp, setEditExp] = useState(null);
  const [expDate, setExpDate] = useState(todayIst());
  const [expCategory, setExpCategory] = useState('OTHER');
  const [expAmount, setExpAmount] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expMode, setExpMode] = useState('CASH');

  const invParams = useMemo(
    () => ({
      status: list.getParam('status') || undefined,
      q: debouncedQ || undefined,
      page: list.page,
      size: list.size,
      sort: list.sortParam,
    }),
    [list, debouncedQ],
  );

  const invoicesQuery = useQuery({
    queryKey: queryKeys.billing.invoices(invParams),
    queryFn: ({ signal }) => staffApi.listInvoices(invParams, signal),
    enabled: activeTab === 'invoices',
    placeholderData: (prev) => prev,
  });

  const invoiceDetailQuery = useQuery({
    queryKey: queryKeys.billing.invoiceDetail(selectedInvoiceId ?? ''),
    queryFn: ({ signal }) => staffApi.getInvoice(selectedInvoiceId, signal),
    enabled: Boolean(selectedInvoiceId),
  });

  const paymentsQuery = useQuery({
    queryKey: queryKeys.billing.payments({ page: list.page, size: list.size, mode: list.getParam('mode') }),
    queryFn: ({ signal }) =>
      staffApi.listPayments(
        { mode: list.getParam('mode') || undefined, page: list.page, size: list.size },
        signal,
      ),
    enabled: activeTab === 'payments',
    placeholderData: (prev) => prev,
  });

  const receiptQuery = useQuery({
    queryKey: ['billing', 'receipt', selectedReceiptId],
    queryFn: ({ signal }) => staffApi.getReceipt(selectedReceiptId, signal),
    enabled: Boolean(selectedReceiptId),
  });

  const duesQuery = useQuery({
    queryKey: queryKeys.billing.dues({ q: debouncedQ, page: list.page, size: list.size }),
    queryFn: ({ signal }) =>
      staffApi.listDues({ q: debouncedQ || undefined, page: list.page, size: list.size }, signal),
    enabled: activeTab === 'dues',
    placeholderData: (prev) => prev,
  });

  const expParams = useMemo(
    () => ({
      category: list.getParam('category') || undefined,
      page: list.page,
      size: list.size,
    }),
    [list],
  );

  const expensesQuery = useQuery({
    queryKey: queryKeys.billing.expenses(expParams),
    queryFn: ({ signal }) => staffApi.listExpenses(expParams, signal),
    enabled: activeTab === 'expenses',
    placeholderData: (prev) => prev,
  });

  const refreshBilling = () => {
    void queryClient.invalidateQueries({ queryKey: ['billing'] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.learners.all() });
  };

  const recordPaymentMutation = useMutation({
    mutationFn: () => {
      if (!selectedInvoiceId) throw new Error('No invoice selected.');
      return staffApi.recordPayment({
        invoiceId: selectedInvoiceId,
        amount: payAmount,
        mode: payMode,
        referenceNo: payMode === 'CASH' ? null : payRef.trim() || null,
        paidAt: payAt ? datetimeLocalToIstIso(payAt) : null,
        requestKey: payKey,
        note: payNote.trim() || null,
      });
    },
    onSuccess: (payment) => {
      pushToast({ tone: 'success', title: `Payment recorded: ${payment.receiptNo}` });
      setPayOpen(false);
      setPayAmount('');
      setPayRef('');
      setPayNote('');
      setPayKey(generateRequestKey('pay'));
      setSelectedReceiptId(payment.id);
      refreshBilling();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Payment failed', description: errorDescription(err) }),
  });

  const saveExpenseMutation = useMutation({
    mutationFn: () => {
      if (editExp) {
        return staffApi.updateExpense(editExp.id, {
          version: editExp.version,
          expenseOn: expDate,
          category: expCategory,
          amount: expAmount,
          description: expDesc.trim() || null,
          mode: expMode,
        });
      }
      return staffApi.createExpense({
        expenseOn: expDate,
        category: expCategory,
        amount: expAmount,
        description: expDesc.trim() || null,
        mode: expMode,
      });
    },
    onSuccess: () => {
      pushToast({ tone: 'success', title: editExp ? 'Expense updated' : 'Expense recorded' });
      setExpOpen(false);
      setEditExp(null);
      refreshBilling();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Expense save failed', description: errorDescription(err) }),
  });

  const invoiceCols = [
    { key: 'invoiceNo', header: 'Invoice #', render: (r) => <span className="font-mono font-semibold text-indigo-800">{r.invoiceNo}</span> },
    { key: 'learnerName', header: 'Learner', render: (r) => r.learnerName },
    { key: 'courseName', header: 'Course', render: (r) => r.courseName || r.courseCode || '—' },
    { key: 'issuedOn', header: 'Issued', render: (r) => <DateTime value={r.issuedOn} mode="dateOnly" /> },
    { key: 'grandTotal', header: 'Total', align: 'right', render: (r) => <Money value={r.grandTotal} /> },
    { key: 'dueAmount', header: 'Due', align: 'right', render: (r) => <Money value={r.dueAmount} className={Number(r.dueAmount) > 0 ? 'font-semibold text-rose-700' : 'text-emerald-700'} /> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
  ];

  const paymentCols = [
    { key: 'receiptNo', header: 'Receipt #', render: (r) => <span className="font-mono font-semibold text-indigo-800">{r.receiptNo}</span> },
    { key: 'invoiceNo', header: 'Invoice #', render: (r) => <span className="font-mono">{r.invoiceNo}</span> },
    { key: 'learnerName', header: 'Learner', render: (r) => r.learnerName },
    { key: 'entryType', header: 'Type', render: (r) => <StatusBadge status={r.entryType} /> },
    { key: 'mode', header: 'Mode', render: (r) => enumLabel(r.mode) },
    { key: 'paidAt', header: 'Date', render: (r) => <DateTime value={r.paidAt} mode="datetime" /> },
    { key: 'amount', header: 'Amount', align: 'right', render: (r) => <Money value={r.amount} className={r.entryType === 'REFUND' ? 'text-rose-700' : 'text-emerald-700 font-semibold'} /> },
  ];

  const duesCols = [
    { key: 'learnerName', header: 'Learner', render: (r) => <Link to={`/staff/learners/${r.learnerId}?tab=billing`} className="font-semibold text-indigo-800 hover:underline">{r.learnerName}</Link> },
    { key: 'learnerPhone', header: 'Phone', render: (r) => r.learnerPhone || '—' },
    { key: 'courseName', header: 'Course', render: (r) => r.courseName || '—' },
    { key: 'totalDue', header: 'Total Due', align: 'right', render: (r) => <Money value={r.totalDue} className="font-semibold text-rose-700" /> },
    { key: 'overdueAmount', header: 'Overdue', align: 'right', render: (r) => <Money value={r.overdueAmount} className={Number(r.overdueAmount) > 0 ? 'font-bold text-rose-700' : ''} /> },
    { key: 'nextDueOn', header: 'Next Due', render: (r) => <DateTime value={r.nextDueOn} mode="dateOnly" /> },
    { key: 'needsSettlement', header: 'Flag', render: (r) => r.needsSettlement ? <Badge tone="warning">Needs Settlement</Badge> : null },
  ];

  // Defense-in-depth: exclude SALARY from staff expense rows client-side as well
  const safeExpenses = (expensesQuery.data?.items ?? []).filter((e) => e.category !== 'SALARY');
  const expenseCols = [
    { key: 'expenseOn', header: 'Date', render: (r) => <DateTime value={r.expenseOn} mode="dateOnly" /> },
    { key: 'category', header: 'Category', render: (r) => enumLabel(r.category) },
    { key: 'description', header: 'Description', render: (r) => r.description || '—' },
    { key: 'vehicleCode', header: 'Vehicle', render: (r) => r.vehicleCode || '—' },
    { key: 'mode', header: 'Mode', render: (r) => enumLabel(r.mode) },
    { key: 'amount', header: 'Amount', align: 'right', render: (r) => <Money value={r.amount} className="font-semibold" /> },
    { key: 'source', header: 'Origin', render: (r) => r.sourceRef ? <Badge tone="neutral">Auto</Badge> : <Badge tone="info">Manual</Badge> },
  ];

  const invDetail = invoiceDetailQuery.data;

  return (
    <div className="space-y-4">
      <ModuleHeader compact
        title="Billing & Collections"
        actions={
          <div className="flex flex-wrap gap-2">
            {canOwnerFinance && (
              <>
                <Button asChild variant="secondary" size="sm">
                  <Link to="/owner/finance" state={{ returnSearch: list.searchParams.toString() }}>Owner Finance</Link>
                </Button>
                <Button asChild variant="secondary" size="sm">
                  <Link to="/owner/payroll">Payroll</Link>
                </Button>
              </>
            )}
            {activeTab === 'expenses' && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditExp(null);
                  setExpDate(todayIst());
                  setExpCategory('OTHER');
                  setExpAmount('');
                  setExpDesc('');
                  setExpOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Expense
              </Button>
            )}
          </div>
        }
      />

      <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <Tabs
          activeId={activeTab}
          onChange={(tab) => list.updateParams({ tab, page: 0 })}
          items={[
            { id: 'invoices', label: 'Invoices' },
            { id: 'payments', label: 'Payments & Receipts' },
            { id: 'dues', label: 'Dues & Overdue' },
            { id: 'expenses', label: 'Expenses (Non-Salary)' },
          ]}
        />

        <div className="p-3">
          {activeTab === 'invoices' && (
            <>
              <FilterBar compact search={list.q} onSearchChange={list.setQuery} searchPlaceholder="Search invoice # or learner">
                <Select value={list.getParam('status')} onChange={(e) => list.updateParams({ status: e.target.value || null }, true)} className="w-auto min-w-36">
                  <option value="">All statuses</option>
                  {(['ISSUED', 'PART_PAID', 'PAID', 'CANCELLED']).map((s) => <option key={s} value={s}>{enumLabel(s)}</option>)}
                </Select>
                {detailToggle}
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {invoicesQuery.isError && !invoicesQuery.data ? <ErrorState error={invoicesQuery.error} onRetry={() => void invoicesQuery.refetch()} /> : (
                <DataTable compact
                  columns={detailed ? invoiceCols : invoiceCols.filter(col => !['courseName', 'issuedOn'].includes(col.key))}
                  mobileCardRender={detailed ? undefined : r => (
                    <ListSummary title={r.learnerName} subtitle={r.invoiceNo} status={r.status}>
                      <span>Total <Money value={r.grandTotal} /></span>
                      <span>Due <Money value={r.dueAmount} className={Number(r.dueAmount) > 0 ? 'font-semibold text-rose-700' : ''} /></span>
                    </ListSummary>
                  )}
                  data={invoicesQuery.data?.items ?? []} rowKey={(r) => r.id} loading={invoicesQuery.isLoading || invoicesQuery.isFetching} onRowClick={(r) => setSelectedInvoiceId(r.id)} pageInfo={invoicesQuery.data} onPageChange={list.setPage} />
              )}
            </>
          )}

          {activeTab === 'payments' && (
            <>
              <FilterBar compact>
                <Select value={list.getParam('mode')} onChange={(e) => list.updateParams({ mode: e.target.value || null }, true)} className="w-auto min-w-32">
                  <option value="">All modes</option>
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                </Select>
                {detailToggle}
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {paymentsQuery.isError && !paymentsQuery.data ? <ErrorState error={paymentsQuery.error} onRetry={() => void paymentsQuery.refetch()} /> : (
                <DataTable compact
                  columns={detailed ? paymentCols : paymentCols.filter(col => !['invoiceNo', 'mode'].includes(col.key))}
                  mobileCardRender={detailed ? undefined : r => (
                    <ListSummary title={r.learnerName} subtitle={r.receiptNo} status={r.entryType}>
                      <DateTime value={r.paidAt} mode="datetime" />
                      <Money value={r.amount} className={r.entryType === 'REFUND' ? 'font-semibold text-rose-700' : 'font-semibold text-emerald-700'} />
                    </ListSummary>
                  )}
                  data={paymentsQuery.data?.items ?? []} rowKey={(r) => r.id} loading={paymentsQuery.isLoading || paymentsQuery.isFetching} onRowClick={(r) => setSelectedReceiptId(r.id)} pageInfo={paymentsQuery.data} onPageChange={list.setPage} />
              )}
            </>
          )}

          {activeTab === 'dues' && (
            <>
              <FilterBar search={list.q} onSearchChange={list.setQuery} searchPlaceholder="Search learner name or phone">
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {duesQuery.isError && !duesQuery.data ? <ErrorState error={duesQuery.error} onRetry={() => void duesQuery.refetch()} /> : (
                <DataTable columns={duesCols} data={duesQuery.data?.items ?? []} rowKey={(r) => r.learnerId} loading={duesQuery.isLoading || duesQuery.isFetching} emptyTitle="No outstanding dues" pageInfo={duesQuery.data} onPageChange={list.setPage} />
              )}
            </>
          )}

          {activeTab === 'expenses' && (
            <>
              <FilterBar>
                <Select value={list.getParam('category')} onChange={(e) => list.updateParams({ category: e.target.value || null }, true)} className="w-auto min-w-40">
                  <option value="">All non-salary categories</option>
                  {NON_SALARY_EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{enumLabel(c)}</option>)}
                </Select>
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {expensesQuery.isError && !expensesQuery.data ? <ErrorState error={expensesQuery.error} onRetry={() => void expensesQuery.refetch()} /> : (
                <DataTable
                  columns={expenseCols}
                  data={safeExpenses}
                  rowKey={(r) => r.id}
                  loading={expensesQuery.isLoading || expensesQuery.isFetching}
                  onRowClick={(r) => {
                    if (r.sourceRef) {
                      pushToast({ tone: 'info', title: 'Read-only auto expense', description: 'Generated by Fleet or Payroll; cannot be edited here.' });
                      return;
                    }
                    setEditExp(r);
                    setExpDate(r.expenseOn);
                    setExpCategory(r.category);
                    setExpAmount(r.amount);
                    setExpDesc(r.description ?? '');
                    setExpMode(r.mode ?? 'CASH');
                    setExpOpen(true);
                  }}
                  pageInfo={expensesQuery.data}
                  onPageChange={list.setPage}
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* Invoice Detail Dialog */}
      <Dialog open={Boolean(selectedInvoiceId)} onOpenChange={(o) => !o && setSelectedInvoiceId(null)}>
        <DialogContent title={invDetail ? `Invoice ${invDetail.invoiceNo}` : 'Invoice'} size="xl">
          {invoiceDetailQuery.isLoading || !invDetail ? <LoadingSkeleton rows={5} /> : (
            <InvoiceView
              invoice={invDetail}
              onPrint={() => window.print()}
              onDownloadPdf={() => void staffApi.downloadInvoicePdf(invDetail.id, invDetail.invoiceNo)}
              actions={
                <>
                  {Number(invDetail.dueAmount) > 0 && invDetail.status !== 'CANCELLED' && (
                    <Button
                      size="sm"
                      variant="success"
                      onClick={() => {
                        setPayKey(generateRequestKey('pay'));
                        setPayAmount(invDetail.dueAmount);
                        setPayOpen(true);
                      }}
                    >
                      <CreditCard className="h-3.5 w-3.5" /> Collect Payment
                    </Button>
                  )}
                  {canOwnerFinance && (
                    <Button asChild size="sm" variant="secondary">
                      <Link to={`/owner/finance?invoiceId=${invDetail.id}`} state={{ returnSearch: list.searchParams.toString() }}>Owner Actions</Link>
                    </Button>
                  )}
                </>
              }
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Record Payment Dialog */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent title="Record Payment" description="Reuses an idempotency key to prevent duplicate charges." size="sm">
          <div className="space-y-3">
            <Field label="Amount (₹)" required><Input type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} /></Field>
            <Field label="Mode" required>
              <Select value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
              </Select>
            </Field>
            {payMode !== 'CASH' && (
              <Field label="Reference No" required><Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="UPI / Card txn ref" /></Field>
            )}
            <Field label="Paid At (IST, optional — max 7d back for staff)"><Input type="datetime-local" value={payAt} onChange={(e) => setPayAt(e.target.value)} /></Field>
            <Field label="Note"><Textarea value={payNote} onChange={(e) => setPayNote(e.target.value)} rows={2} /></Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setPayOpen(false)}>Cancel</Button>
              <Button
                variant="success"
                disabled={!payAmount || (payMode !== 'CASH' && !payRef.trim())}
                loading={recordPaymentMutation.isPending}
                onClick={() => recordPaymentMutation.mutate()}
              >
                Save Payment
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Receipt Preview Dialog */}
      <Dialog open={Boolean(selectedReceiptId)} onOpenChange={(o) => !o && setSelectedReceiptId(null)}>
        <DialogContent title="Payment Receipt" size="lg">
          {receiptQuery.isLoading || !receiptQuery.data ? <LoadingSkeleton rows={4} /> : (
            <ReceiptView
              receipt={receiptQuery.data}
              onPrint={() => window.print()}
              onDownloadPdf={() => void staffApi.downloadReceiptPdf(receiptQuery.data.paymentId, receiptQuery.data.receiptNo)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Non-Salary Expense Dialog */}
      <Dialog open={expOpen} onOpenChange={setExpOpen}>
        <DialogContent title={editExp ? 'Edit Expense' : 'Add Non-Salary Expense'} size="sm">
          <div className="space-y-3">
            <Field label="Date" required><Input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} /></Field>
            <Field label="Category" required>
              <Select value={expCategory} onChange={(e) => setExpCategory(e.target.value)}>
                {NON_SALARY_EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{enumLabel(c)}</option>)}
              </Select>
            </Field>
            <Field label="Amount (₹)" required><Input type="number" step="0.01" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} /></Field>
            <Field label="Mode"><Select value={expMode} onChange={(e) => setExpMode(e.target.value)}><option value="CASH">Cash</option><option value="UPI">UPI</option><option value="CARD">Card</option><option value="BANK">Bank</option></Select></Field>
            <Field label="Description"><Textarea value={expDesc} onChange={(e) => setExpDesc(e.target.value)} rows={2} /></Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setExpOpen(false)}>Cancel</Button>
              <Button variant="primary" disabled={!expAmount} loading={saveExpenseMutation.isPending} onClick={() => saveExpenseMutation.mutate()}>Save Expense</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
