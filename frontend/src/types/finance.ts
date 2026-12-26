import type { UUID } from './api';

export type InvoiceStatus = 'ISSUED' | 'PARTIAL' | 'PAID' | 'CANCELLED' | string;
export type InstalmentStatus = 'OPEN' | 'PARTIAL' | 'PAID' | 'CANCELLED' | string;
export type PaymentEntryType = 'PAYMENT' | 'REFUND' | string;
export type PaymentMode = 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'CHEQUE' | string;

export interface InvoiceLineResponse {
  id: UUID;
  incomeType: string;
  description: string;
  taxCode: string | null;
  quantity: number | null;
  unitPrice: string | null;
  taxableAmount: string | null;
  gstRatePercent: string | null;
  gstAmount: string | null;
  cgstAmount: string | null;
  sgstAmount: string | null;
  lineTotal: string;
  lessonId: UUID | null;
}

export interface InstalmentResponse {
  id: UUID;
  invoiceId: UUID;
  invoiceNo: string;
  instalmentNo: number;
  label: string;
  dueOn: string | null;
  dueBeforeTest: boolean | null;
  amount: string;
  paidAmount: string;
  remainingAmount: string;
  status: InstalmentStatus;
}

export interface InvoiceDetailResponse {
  id: UUID;
  invoiceNo: string;
  learnerId: UUID;
  learnerName: string;
  learnerPhone: string | null;
  learnerEmail: string | null;
  learnerAddress: string | null;
  enrolmentId: UUID | null;
  courseCode: string | null;
  courseName: string | null;
  schoolName: string | null;
  schoolAddress: string | null;
  schoolGstin: string | null;
  issuedOn: string;
  taxableAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  schoolFeeTotal: string;
  governmentFeeTotal: string;
  grandTotal: string;
  paidAmount: string;
  dueAmount: string;
  status: InvoiceStatus;
  cancelReason: string | null;
  sourceRef: string | null;
  replacesInvoiceId: UUID | null;
  creditedAmount: string | null;
  lines: InvoiceLineResponse[];
  governmentFeeLines: InvoiceLineResponse[];
  instalments: InstalmentResponse[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReceiptResponse {
  paymentId: UUID;
  receiptNo: string;
  schoolName: string | null;
  schoolAddress: string | null;
  schoolGstin: string | null;
  invoiceId: UUID;
  invoiceNo: string;
  learnerId: UUID;
  learnerName: string;
  courseCode: string | null;
  entryType: PaymentEntryType;
  amount: string;
  mode: PaymentMode;
  referenceNo: string | null;
  paidAt: string;
  invoiceGrandTotal: string;
  invoicePaidTotal: string;
  invoiceDueRemaining: string;
  note: string | null;
  receivedByEmail: string | null;
}
