import type { ReactNode } from 'react';
import { Printer } from 'lucide-react';
import type { InvoiceDetailResponse } from '@/types/finance';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DateTime } from '@/components/erp/DateTime';
import { Money } from '@/components/erp/Money';

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'primary' | 'neutral' {
  switch (status) {
    case 'PAID':
      return 'success';
    case 'PARTIAL':
      return 'warning';
    case 'CANCELLED':
      return 'danger';
    case 'ISSUED':
      return 'primary';
    default:
      return 'neutral';
  }
}

export interface InvoiceViewProps {
  invoice: InvoiceDetailResponse;
  onPrint?: () => void;
  onDownloadPdf?: () => void;
  actions?: ReactNode;
}

export function InvoiceView({ invoice, onPrint, onDownloadPdf, actions }: InvoiceViewProps) {
  return (
    <article className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Tax Invoice</p>
          <h2 className="mt-0.5 text-lg font-bold text-black sm:text-xl">{invoice.invoiceNo}</h2>
          <p className="mt-0.5 text-xs text-slate-700">
            Issued <DateTime value={invoice.issuedOn} mode="dateOnly" />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusTone(invoice.status)}>{invoice.status}</Badge>
          <div className="no-print flex flex-wrap gap-1.5">
            {actions}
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

      {/* Parties */}
      <div className="grid grid-cols-1 gap-4 border-b border-slate-200 py-4 text-xs sm:grid-cols-2">
        <div>
          <p className="font-semibold uppercase text-slate-600">From</p>
          <p className="mt-1 text-sm font-bold text-black">
            {invoice.schoolName || 'FirstGear Driving School'}
          </p>
          {invoice.schoolAddress && <p className="text-slate-700">{invoice.schoolAddress}</p>}
          {invoice.schoolGstin && <p className="mt-0.5 font-mono text-black">GSTIN: {invoice.schoolGstin}</p>}
        </div>
        <div>
          <p className="font-semibold uppercase text-slate-600">Billed To</p>
          <p className="mt-1 text-sm font-bold text-black">{invoice.learnerName}</p>
          {invoice.learnerPhone && <p className="text-slate-800">{invoice.learnerPhone}</p>}
          {invoice.learnerEmail && <p className="text-slate-800">{invoice.learnerEmail}</p>}
          {invoice.learnerAddress && <p className="text-slate-700">{invoice.learnerAddress}</p>}
        </div>
      </div>

      {/* School fee lines */}
      <div className="erp-scroll mt-4 overflow-x-auto">
        <h3 className="mb-2 text-xs font-bold uppercase text-black">School Fees</h3>
        <table className="w-full min-w-[540px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="px-2.5 py-2 font-semibold text-black">Description</th>
              <th className="px-2.5 py-2 font-semibold text-black">SAC</th>
              <th className="px-2.5 py-2 text-right font-semibold text-black">Taxable</th>
              <th className="px-2.5 py-2 text-right font-semibold text-black">CGST</th>
              <th className="px-2.5 py-2 text-right font-semibold text-black">SGST</th>
              <th className="px-2.5 py-2 text-right font-semibold text-black">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoice.lines.map((line) => (
              <tr key={line.id}>
                <td className="px-2.5 py-2 text-black">{line.description}</td>
                <td className="px-2.5 py-2 font-mono text-slate-700">{line.taxCode || '—'}</td>
                <td className="px-2.5 py-2 text-right">
                  <Money value={line.taxableAmount ?? line.lineTotal} />
                </td>
                <td className="px-2.5 py-2 text-right">
                  <Money value={line.cgstAmount ?? 0} />
                </td>
                <td className="px-2.5 py-2 text-right">
                  <Money value={line.sgstAmount ?? 0} />
                </td>
                <td className="px-2.5 py-2 text-right font-semibold">
                  <Money value={line.lineTotal} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Government fees (non-GST) */}
      {invoice.governmentFeeLines.length > 0 && (
        <div className="erp-scroll mt-4 overflow-x-auto">
          <h3 className="mb-2 text-xs font-bold uppercase text-black">
            Government Fees (Non-GST Pass-Through)
          </h3>
          <table className="w-full min-w-[380px] border-collapse text-left text-xs">
            <tbody className="divide-y divide-slate-100 border-t border-slate-200">
              {invoice.governmentFeeLines.map((line) => (
                <tr key={line.id}>
                  <td className="px-2.5 py-2 text-black">{line.description}</td>
                  <td className="px-2.5 py-2 text-right font-semibold">
                    <Money value={line.lineTotal} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Totals */}
      <div className="mt-4 flex justify-end border-t border-slate-200 pt-4">
        <dl className="w-full max-w-xs space-y-1.5 text-xs">
          <div className="flex justify-between">
            <dt className="text-slate-700">Taxable Subtotal</dt>
            <dd><Money value={invoice.taxableAmount} /></dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-700">CGST</dt>
            <dd><Money value={invoice.cgstAmount} /></dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-700">SGST</dt>
            <dd><Money value={invoice.sgstAmount} /></dd>
          </div>
          {Number(invoice.governmentFeeTotal) > 0 && (
            <div className="flex justify-between">
              <dt className="text-slate-700">Government Fees</dt>
              <dd><Money value={invoice.governmentFeeTotal} /></dd>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-black">
            <dt>Grand Total</dt>
            <dd><Money value={invoice.grandTotal} className="font-bold" /></dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-emerald-800 font-medium">Paid</dt>
            <dd><Money value={invoice.paidAmount} className="text-emerald-800" /></dd>
          </div>
          <div className="flex justify-between">
            <dt className="font-bold text-black">Due Balance</dt>
            <dd>
              <Money
                value={invoice.dueAmount}
                className={Number(invoice.dueAmount) > 0 ? 'font-bold text-rose-700' : 'font-bold text-emerald-700'}
              />
            </dd>
          </div>
        </dl>
      </div>

      {/* Instalments */}
      {invoice.instalments.length > 0 && (
        <div className="erp-scroll mt-5 overflow-x-auto border-t border-slate-200 pt-4">
          <h3 className="mb-2 text-xs font-bold uppercase text-black">Instalments</h3>
          <table className="w-full min-w-[460px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="px-2.5 py-2 font-semibold text-black">#</th>
                <th className="px-2.5 py-2 font-semibold text-black">Label</th>
                <th className="px-2.5 py-2 font-semibold text-black">Due</th>
                <th className="px-2.5 py-2 text-right font-semibold text-black">Amount</th>
                <th className="px-2.5 py-2 text-right font-semibold text-black">Remaining</th>
                <th className="px-2.5 py-2 font-semibold text-black">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.instalments.map((inst) => (
                <tr key={inst.id}>
                  <td className="px-2.5 py-2 tabular-nums">{inst.instalmentNo}</td>
                  <td className="px-2.5 py-2 font-medium text-black">{inst.label}</td>
                  <td className="px-2.5 py-2">
                    {inst.dueBeforeTest ? 'Before test' : <DateTime value={inst.dueOn} mode="dateOnly" />}
                  </td>
                  <td className="px-2.5 py-2 text-right"><Money value={inst.amount} /></td>
                  <td className="px-2.5 py-2 text-right"><Money value={inst.remainingAmount} /></td>
                  <td className="px-2.5 py-2"><Badge tone={statusTone(inst.status)}>{inst.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {invoice.cancelReason && (
        <div className="mt-4 rounded-md border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
          <strong>Cancelled:</strong> {invoice.cancelReason}
        </div>
      )}
    </article>
  );
}
