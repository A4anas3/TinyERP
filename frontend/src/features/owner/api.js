import {
  downloadProtectedFile,
  request,
  schoolApi,
  triggerBlobDownload,
} from '@/services/api';

function enc(id) {
  return encodeURIComponent(id);
}

/**
 * Exact API adapter for WP9 (OWNER) endpoints.
 * Every GET accepts an AbortSignal so stale requests are cancelled automatically.
 */
export const ownerApi = {
  /* Dashboard */
  getDashboard: (from, to, signal) =>
    schoolApi.get('/api/v1/dashboard', { from, to }, signal),

  /* Reports & Shares */
  getReportJson: (type, from, to, signal) =>
    schoolApi.get(
      `/api/v1/reports/${enc(type)}`,
      { from, to, format: 'json' },
      signal,
    ),

  downloadReport: async (
    type,
    from,
    to,
    format,
    signal,
  ) => {
    const file = await downloadProtectedFile(
      `/api/v1/reports/${enc(type)}`,
      { from, to, format },
      { signal },
    );
    const fallback = `${type.toLowerCase()}-${from}-to-${to}.${format}`;
    triggerBlobDownload(file.blob, file.fileName ?? fallback);
    return file;
  },

  reconcileReports: (days = 35) =>
    schoolApi.post('/api/v1/reports/reconcile', undefined, { days }),

  listReportShares: (
    params,
    signal,
  ) =>
    schoolApi.get(
      '/api/v1/report-shares',
      params,
      signal,
    ),

  createReportShare: (body) =>
    schoolApi.post('/api/v1/report-shares', body),

  revokeReportShare: (id) =>
    schoolApi.delete(`/api/v1/report-shares/${enc(id)}`),

  /* Invoices */
  listInvoices: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/invoices', params, signal),

  getInvoice: (id, signal) =>
    schoolApi.get(`/api/v1/invoices/${enc(id)}`, undefined, signal),

  downloadInvoicePdf: async (id, invoiceNo) => {
    const file = await downloadProtectedFile(`/api/v1/invoices/${enc(id)}/pdf`, undefined, {
      expectedMimePrefix: 'pdf',
    });
    const safeName = invoiceNo ? `${invoiceNo.replaceAll('/', '-')}.pdf` : `invoice-${id}.pdf`;
    triggerBlobDownload(file.blob, file.fileName ?? safeName);
  },

  cancelInvoice: (id, body) =>
    schoolApi.post(`/api/v1/invoices/${enc(id)}/cancel`, body),

  reissueInvoice: (id) =>
    schoolApi.post(`/api/v1/invoices/${enc(id)}/reissue`),

  /* Payments & Refunds */
  listPayments: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/payments', params, signal),

  downloadReceiptPdf: async (id, receiptNo) => {
    const file = await downloadProtectedFile(
      `/api/v1/payments/${enc(id)}/receipt`,
      { format: 'pdf' },
      { expectedMimePrefix: 'pdf' },
    );
    const safeName = receiptNo ? `${receiptNo.replaceAll('/', '-')}.pdf` : `receipt-${id}.pdf`;
    triggerBlobDownload(file.blob, file.fileName ?? safeName);
  },

  refundPayment: (id, body) =>
    schoolApi.post(`/api/v1/payments/${enc(id)}/refund`, body),

  /* Dues, Settlement & Credit Notes */
  listDues: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/dues', params, signal),

  settleAccount: (learnerId, body) =>
    schoolApi.post(`/api/v1/accounts/${enc(learnerId)}/settle`, body),

  listCreditNotes: (learnerId, signal) =>
    schoolApi.get(
      `/api/v1/accounts/${enc(learnerId)}/credit-notes`,
      undefined,
      signal,
    ),

  /* Expenses (includes SALARY for OWNER) */
  listExpenses: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/expenses', params, signal),

  createExpense: (body) =>
    schoolApi.post('/api/v1/expenses', body),

  updateExpense: (id, body) =>
    schoolApi.patch(`/api/v1/expenses/${enc(id)}`, body),

  /* Payroll */
  listPayroll: (month, signal) =>
    schoolApi.get('/api/v1/payroll', month ? { month } : undefined, signal),

  payrollHistory: (params, signal) =>
    schoolApi.get('/api/v1/payroll/history', params, signal),

  generatePayroll: (month) =>
    schoolApi.post('/api/v1/payroll/generate', { month }),

  adjustPayroll: (id, body) =>
    schoolApi.post(`/api/v1/payroll/${enc(id)}/adjust`, body),

  approvePayroll: (id) =>
    schoolApi.post(`/api/v1/payroll/${enc(id)}/approve`),

  approveAndPayPayroll: (id, body) =>
    schoolApi.post(`/api/v1/payroll/${enc(id)}/approve-and-pay`, body),

  payPayroll: (id, body) =>
    schoolApi.post(`/api/v1/payroll/${enc(id)}/pay`, body),

  /* Courses */
  listCourses: (activeOnly = false, signal) =>
    schoolApi.get('/api/v1/courses', { activeOnly }, signal),

  createCourse: (body) =>
    schoolApi.post('/api/v1/courses', body),

  updateCourse: (id, body) =>
    schoolApi.patch(`/api/v1/courses/${enc(id)}`, body),

  /* Training Skills */
  listSkills: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/skills', params, signal),

  createSkill: (body) =>
    schoolApi.post('/api/v1/skills', body),

  updateSkill: (id, body) =>
    schoolApi.patch(`/api/v1/skills/${enc(id)}`, body),

  /* Instructors & OWNER-only Pay Rates */
  listInstructors: (
    params,
    signal,
  ) =>
    schoolApi.get(
      '/api/v1/instructors',
      params,
      signal,
    ),

  listInstructorRates: (id, signal) =>
    schoolApi.get(
      `/api/v1/instructors/${enc(id)}/rates`,
      undefined,
      signal,
    ),

  setInstructorRate: (id, body) =>
    schoolApi.put(`/api/v1/instructors/${enc(id)}/rate`, body),

  /* Packages (OWNER Backfill) */
  listPackages: (
    params,
    signal,
  ) =>
    schoolApi.get('/api/v1/packages', params, signal),

  createPackageBackfill: (body) =>
    schoolApi.post('/api/v1/packages', body),

  /* Fleet Costs & OWNER-only Actions */
  listVehicles: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/vehicles', params, signal),

  getVehicleDetail: (id, signal) =>
    schoolApi.get(`/api/v1/vehicles/${enc(id)}`, undefined, signal),

  getFleetCosts: (month, signal) =>
    schoolApi.get(
      '/api/v1/fleet/costs',
      month ? { month } : undefined,
      signal,
    ),

  correctOdometer: (id, body) =>
    schoolApi.patch(`/api/v1/vehicles/${enc(id)}/odometer`, body),

  retireVehicle: (id, body) =>
    schoolApi.post(`/api/v1/vehicles/${enc(id)}/retire`, body),

  /* Settings */
  listSettings: (signal) =>
    schoolApi.get('/api/v1/settings', undefined, signal),

  updateSetting: (key, body) =>
    schoolApi.patch(`/api/v1/settings/${enc(key)}`, body),

  /* Auth-service user management */
  createAuthUser: (body) =>
    request('/admin/users', { method: 'POST', mode: 'auth', body }),

  listAuthUsers: (params, signal) =>
    request('/admin/users', { method: 'GET', mode: 'auth', params, signal }),

  setAuthUserEnabled: (userId, enabled) =>
    request(`/admin/users/${enc(userId)}/status`, {
      method: 'PATCH',
      mode: 'auth',
      body: { enabled },
    }),

  deleteAuthUser: (userId) =>
    request(`/admin/users/${enc(userId)}`, { method: 'DELETE', mode: 'auth' }),

  grantAuthUserRole: (userId, role) =>
    request(`/admin/users/${enc(userId)}/roles`, {
      method: 'POST',
      mode: 'auth',
      body: { role },
    }),

  revokeAuthUserRole: (userId, role) =>
    request(`/admin/users/${enc(userId)}/roles/${enc(role)}`, {
      method: 'DELETE',
      mode: 'auth',
    }),

  verifyAuthUserEmail: (userId) =>
    request(`/admin/users/${enc(userId)}/verify-email`, {
      method: 'PATCH',
      mode: 'auth',
    }),
};
