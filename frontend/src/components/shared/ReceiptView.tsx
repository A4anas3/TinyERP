import { Printer } from 'lucide-react';
import type { ReceiptResponse } from '@/types/finance';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DateTime } from '@/components/erp/DateTime';
import { Money } from '@/components/erp/Money';

export interface ReceiptViewProps {
  receipt: ReceiptResponse;
  onPrint?: () => void;
  onDownloadPdf?: () => void;
}

export function ReceiptView({ receipt, onPrint, onDownloadPdf }: ReceiptViewProps) {
  const isRefund = receipt.entryType === 'REFUND';
  return (
    <article className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
            {isRefund ? 'Refund Receipt' : 'Payment Receipt'}
          </p>
          <h2 className="text-lg font-bold text-black">{receipt.receiptNo}</h2>
          <p className="text-xs text-slate-700">
            <DateTime value={receipt.paidAt} mode="datetime" showTz />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={isRefund ? 'danger' : 'success'}>{receipt.entryType}</Badge>
          <div className="no-print flex gap-1.5">
            {onDownloadPdf && (
              <Button type="button" variant="secondary" size="sm" onClick={onDownloadPdf}>
                PDF
              </Button>
            )}
            {onPrint && (
              <Button type="button" variant="secondary" size="sm" onClick={onPrint}>
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print
              </Button>
            )}
          </div>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
        <div>
          <dt className="text-slate-600">Learner</dt>
          <dd className="font-semibold text-black">{receipt.learnerName}</dd>
        </div>
        <div>
          <dt className="text-slate-600">Invoice</dt>
          <dd className="font-mono font-semibold text-black">{receipt.invoiceNo}</dd>
        </div>
        <div>
          <dt className="text-slate-600">Amount</dt>
          <dd className="text-base font-bold">
            <Money value={receipt.amount} className={isRefund ? 'text-rose-700' : 'text-emerald-700'} />
          </dd>
        </div>
        <div>
          <dt className="text-slate-600">Mode & Reference</dt>
          <dd className="font-medium text-black">
            {receipt.mode}
            {receipt.referenceNo ? ` · ${receipt.referenceNo}` : ''}
          </dd>
        </div>
        <div>
          <dt className="text-slate-600">Remaining Invoice Due</dt>
          <dd><Money value={receipt.invoiceDueRemaining} className="font-semibold" /></dd>
        </div>
        {receipt.schoolGstin && (
          <div>
            <dt className="text-slate-600">School GSTIN</dt>
            <dd className="font-mono text-black">{receipt.schoolGstin}</dd>
          </div>
        )}
      </dl>

      {receipt.note && (
        <p className="mt-4 rounded-md bg-slate-50 p-2.5 text-xs text-slate-800">
          <strong>Note:</strong> {receipt.note}
        </p>
      )}
    </article>
  );
}
