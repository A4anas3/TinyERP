import { downloadProtectedFile, schoolApi } from '@/services/api';

/**
 * Strictly read-only PARENT endpoints scoped to consented children returned by GET /api/v1/me/children.
 */
export const parentApi = {
  getChildren: (signal) =>
    schoolApi.get('/api/v1/me/children', undefined, signal),

  getChildLessons: (
    learnerId,
    params,
    signal,
  ) =>
    schoolApi.get(
      `/api/v1/me/children/${encodeURIComponent(learnerId)}/lessons`,
      params,
      signal,
    ),

  getChildProgress: (
    learnerId,
    vehicleType,
    signal,
  ) =>
    schoolApi.get(
      `/api/v1/me/children/${encodeURIComponent(learnerId)}/progress`,
      vehicleType ? { vehicleType } : undefined,
      signal,
    ),

  getChildAccount: (learnerId, signal) =>
    schoolApi.get(
      `/api/v1/me/children/${encodeURIComponent(learnerId)}/account`,
      undefined,
      signal,
    ),

  listInvoices: (
    params,
    signal,
  ) =>
    schoolApi.get('/api/v1/invoices', params, signal),

  getInvoice: (id, signal) =>
    schoolApi.get(
      `/api/v1/invoices/${encodeURIComponent(id)}`,
      undefined,
      signal,
    ),

  downloadInvoicePdf: (id) =>
    downloadProtectedFile(`/api/v1/invoices/${encodeURIComponent(id)}/pdf`, undefined, {
      expectedMimePrefix: 'pdf',
    }),

  listPayments: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/payments', params, signal),

  getReceipt: (paymentId, signal) =>
    schoolApi.get(
      `/api/v1/payments/${encodeURIComponent(paymentId)}/receipt`,
      { format: 'json' },
      signal,
    ),

  downloadReceiptPdf: (paymentId) =>
    downloadProtectedFile(
      `/api/v1/payments/${encodeURIComponent(paymentId)}/receipt`,
      { format: 'pdf' },
      { expectedMimePrefix: 'pdf' },
    ),

  listCreditNotes: (learnerId, signal) =>
    schoolApi.get(
      `/api/v1/accounts/${encodeURIComponent(learnerId)}/credit-notes`,
      undefined,
      signal,
    ),
};
