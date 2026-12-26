import { downloadProtectedFile, schoolApi } from '@/services/api';
import type { PageResponse, UUID } from '@/types/api';
import type { InvoiceDetailResponse, ReceiptResponse } from '@/types/finance';
import type {
  ChildLessonResponse,
  ChildProgressResponse,
  ChildSummaryResponse,
  ParentAccountResponse,
  ParentCreditNoteResponse,
  ParentInvoiceSummaryResponse,
  ParentPaymentResponse,
  ProgressVehicleType,
} from './types';

/**
 * Strictly read-only PARENT endpoints scoped to consented children returned by GET /api/v1/me/children.
 */
export const parentApi = {
  getChildren: (signal?: AbortSignal) =>
    schoolApi.get<ChildSummaryResponse[]>('/api/v1/me/children', undefined, signal),

  getChildLessons: (
    learnerId: UUID,
    params: { page: number; size: number; sort?: string },
    signal?: AbortSignal,
  ) =>
    schoolApi.get<PageResponse<ChildLessonResponse>>(
      `/api/v1/me/children/${encodeURIComponent(learnerId)}/lessons`,
      params,
      signal,
    ),

  getChildProgress: (
    learnerId: UUID,
    vehicleType?: ProgressVehicleType,
    signal?: AbortSignal,
  ) =>
    schoolApi.get<ChildProgressResponse>(
      `/api/v1/me/children/${encodeURIComponent(learnerId)}/progress`,
      vehicleType ? { vehicleType } : undefined,
      signal,
    ),

  getChildAccount: (learnerId: UUID, signal?: AbortSignal) =>
    schoolApi.get<ParentAccountResponse>(
      `/api/v1/me/children/${encodeURIComponent(learnerId)}/account`,
      undefined,
      signal,
    ),

  listInvoices: (
    params: {
      learnerId: UUID;
      status?: string;
      q?: string;
      page: number;
      size: number;
      sort?: string;
    },
    signal?: AbortSignal,
  ) =>
    schoolApi.get<PageResponse<ParentInvoiceSummaryResponse>>('/api/v1/invoices', params, signal),

  getInvoice: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<InvoiceDetailResponse>(
      `/api/v1/invoices/${encodeURIComponent(id)}`,
      undefined,
      signal,
    ),

  downloadInvoicePdf: (id: UUID) =>
    downloadProtectedFile(`/api/v1/invoices/${encodeURIComponent(id)}/pdf`, undefined, {
      expectedMimePrefix: 'pdf',
    }),

  listPayments: (
    params: {
      learnerId: UUID;
      mode?: string;
      page: number;
      size: number;
      sort?: string;
    },
    signal?: AbortSignal,
  ) => schoolApi.get<PageResponse<ParentPaymentResponse>>('/api/v1/payments', params, signal),

  getReceipt: (paymentId: UUID, signal?: AbortSignal) =>
    schoolApi.get<ReceiptResponse>(
      `/api/v1/payments/${encodeURIComponent(paymentId)}/receipt`,
      { format: 'json' },
      signal,
    ),

  downloadReceiptPdf: (paymentId: UUID) =>
    downloadProtectedFile(
      `/api/v1/payments/${encodeURIComponent(paymentId)}/receipt`,
      { format: 'pdf' },
      { expectedMimePrefix: 'pdf' },
    ),

  listCreditNotes: (learnerId: UUID, signal?: AbortSignal) =>
    schoolApi.get<ParentCreditNoteResponse[]>(
      `/api/v1/accounts/${encodeURIComponent(learnerId)}/credit-notes`,
      undefined,
      signal,
    ),
};
