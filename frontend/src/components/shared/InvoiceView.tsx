import type { ReactNode } from 'react';
import { Printer } from 'lucide-react';
import type { InvoiceDetailResponse } from '@/types/finance';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
    <article className="rounded-lg border border-border bg-card p-4 shadow-xs sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Tax Invoice</p>
          <h2 className="mt-0.5 text-lg font-bold text-foreground sm:text-xl">{invoice.invoiceNo}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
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

      <Separator />

      {/* Parties */}
      <div className="grid grid-cols-1 gap-4 py-4 text-xs sm:grid-cols-2">
        <div>
          <p className="font-semibold uppercase text-muted-foreground">From</p>
          <p className="mt-1 text-sm font-bold text-foreground">
            {invoice.schoolName || 'FirstGear Driving School'}
          </p>
          {invoice.schoolAddress && <p className="text-muted-foreground">{invoice.schoolAddress}</p>}
          {invoice.schoolGstin && (
            <p className="mt-0.5 font-mono text-foreground">GSTIN: {invoice.schoolGstin}</p>
          )}
        </div>
        <div>
          <p className="font-semibold uppercase text-muted-foreground">Billed To</p>
          <p className="mt-1 text-sm font-bold text-foreground">{invoice.learnerName}</p>
          {invoice.learnerPhone && <p className="text-foreground">{invoice.learnerPhone}</p>}
          {invoice.learnerEmail && <p className="text-foreground">{invoice.learnerEmail}</p>}
          {invoice.learnerAddress && <p className="text-muted-foreground">{invoice.learnerAddress}</p>}
        </div>
      </div>

      <Separator />

      {/* School fee lines */}
      <div className="mt-4">
        <h3 className="mb-2 text-xs font-bold uppercase text-foreground">School Fees</h3>
        <Table className="min-w-[540px] text-xs">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-2.5 py-2">Description</TableHead>
              <TableHead className="px-2.5 py-2">SAC</TableHead>
              <TableHead className="px-2.5 py-2 text-right">Taxable</TableHead>
              <TableHead className="px-2.5 py-2 text-right">CGST</TableHead>
              <TableHead className="px-2.5 py-2 text-right">SGST</TableHead>
              <TableHead className="px-2.5 py-2 text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoice.lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell className="px-2.5 py-2 text-xs">{line.description}</TableCell>
                <TableCell className="px-2.5 py-2 font-mono text-xs text-muted-foreground">
                  {line.taxCode || '—'}
                </TableCell>
                <TableCell className="px-2.5 py-2 text-right text-xs">
                  <Money value={line.taxableAmount ?? line.lineTotal} />
                </TableCell>
                <TableCell className="px-2.5 py-2 text-right text-xs">
                  <Money value={line.cgstAmount ?? 0} />
                </TableCell>
                <TableCell className="px-2.5 py-2 text-right text-xs">
                  <Money value={line.sgstAmount ?? 0} />
                </TableCell>
                <TableCell className="px-2.5 py-2 text-right text-xs font-semibold">
                  <Money value={line.lineTotal} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Government fees (non-GST) */}
      {invoice.governmentFeeLines.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-xs font-bold uppercase text-foreground">
            Government Fees (Non-GST Pass-Through)
          </h3>
          <Table className="min-w-[380px] border-t border-border text-xs">
            <TableBody>
              {invoice.governmentFeeLines.map((line) => (
                <TableRow key={line.id}>
                  <TableCell className="px-2.5 py-2 text-xs">{line.description}</TableCell>
                  <TableCell className="px-2.5 py-2 text-right text-xs font-semibold">
                    <Money value={line.lineTotal} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Totals */}
      <div className="mt-4 flex justify-end border-t border-border pt-4">
        <dl className="w-full max-w-xs space-y-1.5 text-xs">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Taxable Subtotal</dt>
            <dd><Money value={invoice.taxableAmount} /></dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">CGST</dt>
            <dd><Money value={invoice.cgstAmount} /></dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">SGST</dt>
            <dd><Money value={invoice.sgstAmount} /></dd>
          </div>
          {Number(invoice.governmentFeeTotal) > 0 && (
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Government Fees</dt>
              <dd><Money value={invoice.governmentFeeTotal} /></dd>
            </div>
          )}
          <div className="flex justify-between border-t border-border pt-1.5 text-sm font-bold text-foreground">
            <dt>Grand Total</dt>
            <dd><Money value={invoice.grandTotal} className="font-bold" /></dd>
          </div>
          <div className="flex justify-between">
            <dt className="font-medium text-emerald-800">Paid</dt>
            <dd><Money value={invoice.paidAmount} className="text-emerald-800" /></dd>
          </div>
          <div className="flex justify-between">
            <dt className="font-bold text-foreground">Due Balance</dt>
            <dd>
              <Money
                value={invoice.dueAmount}
                className={
                  Number(invoice.dueAmount) > 0
                    ? 'font-bold text-rose-700'
                    : 'font-bold text-emerald-700'
                }
              />
            </dd>
          </div>
        </dl>
      </div>

      {/* Instalments */}
      {invoice.instalments.length > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="mb-2 text-xs font-bold uppercase text-foreground">Instalments</h3>
          <Table className="min-w-[460px] text-xs">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="px-2.5 py-2">#</TableHead>
                <TableHead className="px-2.5 py-2">Label</TableHead>
                <TableHead className="px-2.5 py-2">Due</TableHead>
                <TableHead className="px-2.5 py-2 text-right">Amount</TableHead>
                <TableHead className="px-2.5 py-2 text-right">Remaining</TableHead>
                <TableHead className="px-2.5 py-2">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoice.instalments.map((inst) => (
                <TableRow key={inst.id}>
                  <TableCell className="px-2.5 py-2 text-xs tabular-nums">{inst.instalmentNo}</TableCell>
                  <TableCell className="px-2.5 py-2 text-xs font-medium">{inst.label}</TableCell>
                  <TableCell className="px-2.5 py-2 text-xs">
                    {inst.dueBeforeTest ? 'Before test' : <DateTime value={inst.dueOn} mode="dateOnly" />}
                  </TableCell>
                  <TableCell className="px-2.5 py-2 text-right text-xs">
                    <Money value={inst.amount} />
                  </TableCell>
                  <TableCell className="px-2.5 py-2 text-right text-xs">
                    <Money value={inst.remainingAmount} />
                  </TableCell>
                  <TableCell className="px-2.5 py-2 text-xs">
                    <Badge tone={statusTone(inst.status)}>{inst.status}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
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
