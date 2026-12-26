import {
  downloadProtectedFile,
  schoolApi,
  triggerBlobDownload,
  type DownloadedFile,
} from '@/services/api';
import type {
  AdjustPayrollRequest,
  CancelInvoiceRequest,
  CorrectOdometerRequest,
  CourseResponse,
  CreateCourseRequest,
  CreateExpenseRequest,
  CreatePackageRequest,
  CreateReportShareRequest,
  CreateSkillRequest,
  CreditNoteResponse,
  DashboardResponse,
  DueResponse,
  ExpenseCategory,
  ExpenseResponse,
  InstructorRateResponse,
  InstructorSummaryResponse,
  InvoiceDetailResponse,
  InvoiceStatus,
  InvoiceSummaryResponse,
  PackageStatus,
  PackageSummaryResponse,
  PageResponse,
  PaymentEntryType,
  PaymentMode,
  PaymentResponse,
  PayPayrollRequest,
  PayrollResponse,
  ReconcileResult,
  RefundPaymentRequest,
  ReportFormat,
  ReportResponse,
  ReportShareCreatedResponse,
  ReportShareSummaryResponse,
  ReportType,
  RetireVehicleRequest,
  SetRateRequest,
  SettingResponse,
  SettlementResponse,
  SettleAccountRequest,
  SkillResponse,
  TrainingVehicleType,
  UpdateCourseRequest,
  UpdateExpenseRequest,
  UpdateSettingRequest,
  UpdateSkillRequest,
  VehicleCostResponse,
  VehicleDetailResponse,
  VehicleSummaryResponse,
} from './types';

function enc(id: string): string {
  return encodeURIComponent(id);
}

/**
 * Exact API adapter for WP9 (OWNER) endpoints.
 * Every GET accepts an AbortSignal so stale requests are cancelled automatically.
 */
export const ownerApi = {
  /* Dashboard */
  getDashboard: (from: string, to: string, signal?: AbortSignal) =>
    schoolApi.get<DashboardResponse>('/api/v1/dashboard', { from, to }, signal),

  /* Reports & Shares */
  getReportJson: (type: ReportType, from: string, to: string, signal?: AbortSignal) =>
    schoolApi.get<ReportResponse>(
      `/api/v1/reports/${enc(type)}`,
      { from, to, format: 'json' },
      signal,
    ),

  downloadReport: async (
    type: ReportType,
    from: string,
    to: string,
    format: Exclude<ReportFormat, 'json'>,
    signal?: AbortSignal,
  ): Promise<DownloadedFile> => {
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
    schoolApi.post<ReconcileResult>('/api/v1/reports/reconcile', undefined, { days }),

  listReportShares: (
    params: { page?: number; size?: number; sort?: string },
    signal?: AbortSignal,
  ) =>
    schoolApi.get<PageResponse<ReportShareSummaryResponse>>(
      '/api/v1/report-shares',
      params,
      signal,
    ),

  createReportShare: (body: CreateReportShareRequest) =>
    schoolApi.post<ReportShareCreatedResponse>('/api/v1/report-shares', body),

  revokeReportShare: (id: string) =>
    schoolApi.delete<void>(`/api/v1/report-shares/${enc(id)}`),

  /* Invoices */
  listInvoices: (
    params: {
      status?: InvoiceStatus;
      learnerId?: string;
      from?: string;
      to?: string;
      q?: string;
      page?: number;
      size?: number;
      sort?: string;
    },
    signal?: AbortSignal,
  ) => schoolApi.get<PageResponse<InvoiceSummaryResponse>>('/api/v1/invoices', params, signal),

  getInvoice: (id: string, signal?: AbortSignal) =>
    schoolApi.get<InvoiceDetailResponse>(`/api/v1/invoices/${enc(id)}`, undefined, signal),

  downloadInvoicePdf: async (id: string, invoiceNo?: string): Promise<void> => {
    const file = await downloadProtectedFile(`/api/v1/invoices/${enc(id)}/pdf`, undefined, {
      expectedMimePrefix: 'pdf',
    });
    const safeName = invoiceNo ? `${invoiceNo.replaceAll('/', '-')}.pdf` : `invoice-${id}.pdf`;
    triggerBlobDownload(file.blob, file.fileName ?? safeName);
  },

  cancelInvoice: (id: string, body: CancelInvoiceRequest) =>
    schoolApi.post<InvoiceDetailResponse>(`/api/v1/invoices/${enc(id)}/cancel`, body),

  reissueInvoice: (id: string) =>
    schoolApi.post<InvoiceDetailResponse>(`/api/v1/invoices/${enc(id)}/reissue`),

  /* Payments & Refunds */
  listPayments: (
    params: {
      invoiceId?: string;
      learnerId?: string;
      entryType?: PaymentEntryType;
      mode?: PaymentMode;
      from?: string;
      to?: string;
      page?: number;
      size?: number;
      sort?: string;
    },
    signal?: AbortSignal,
  ) => schoolApi.get<PageResponse<PaymentResponse>>('/api/v1/payments', params, signal),

  downloadReceiptPdf: async (id: string, receiptNo?: string): Promise<void> => {
    const file = await downloadProtectedFile(
      `/api/v1/payments/${enc(id)}/receipt`,
      { format: 'pdf' },
      { expectedMimePrefix: 'pdf' },
    );
    const safeName = receiptNo ? `${receiptNo.replaceAll('/', '-')}.pdf` : `receipt-${id}.pdf`;
    triggerBlobDownload(file.blob, file.fileName ?? safeName);
  },

  refundPayment: (id: string, body: RefundPaymentRequest) =>
    schoolApi.post<PaymentResponse>(`/api/v1/payments/${enc(id)}/refund`, body),

  /* Dues, Settlement & Credit Notes */
  listDues: (
    params: { q?: string; page?: number; size?: number; sort?: string },
    signal?: AbortSignal,
  ) => schoolApi.get<PageResponse<DueResponse>>('/api/v1/dues', params, signal),

  settleAccount: (learnerId: string, body?: SettleAccountRequest) =>
    schoolApi.post<SettlementResponse>(`/api/v1/accounts/${enc(learnerId)}/settle`, body),

  listCreditNotes: (learnerId: string, signal?: AbortSignal) =>
    schoolApi.get<CreditNoteResponse[]>(
      `/api/v1/accounts/${enc(learnerId)}/credit-notes`,
      undefined,
      signal,
    ),

  /* Expenses (includes SALARY for OWNER) */
  listExpenses: (
    params: {
      category?: ExpenseCategory;
      vehicleId?: string;
      from?: string;
      to?: string;
      page?: number;
      size?: number;
      sort?: string;
    },
    signal?: AbortSignal,
  ) => schoolApi.get<PageResponse<ExpenseResponse>>('/api/v1/expenses', params, signal),

  createExpense: (body: CreateExpenseRequest) =>
    schoolApi.post<ExpenseResponse>('/api/v1/expenses', body),

  updateExpense: (id: string, body: UpdateExpenseRequest) =>
    schoolApi.patch<ExpenseResponse>(`/api/v1/expenses/${enc(id)}`, body),

  /* Payroll */
  listPayroll: (month?: string, signal?: AbortSignal) =>
    schoolApi.get<PayrollResponse[]>('/api/v1/payroll', month ? { month } : undefined, signal),

  generatePayroll: (month: string) =>
    schoolApi.post<PayrollResponse[]>('/api/v1/payroll/generate', { month }),

  adjustPayroll: (id: string, body: AdjustPayrollRequest) =>
    schoolApi.post<PayrollResponse>(`/api/v1/payroll/${enc(id)}/adjust`, body),

  approvePayroll: (id: string) =>
    schoolApi.post<PayrollResponse>(`/api/v1/payroll/${enc(id)}/approve`),

  payPayroll: (id: string, body: PayPayrollRequest) =>
    schoolApi.post<PayrollResponse>(`/api/v1/payroll/${enc(id)}/pay`, body),

  /* Courses */
  listCourses: (activeOnly = false, signal?: AbortSignal) =>
    schoolApi.get<CourseResponse[]>('/api/v1/courses', { activeOnly }, signal),

  createCourse: (body: CreateCourseRequest) =>
    schoolApi.post<CourseResponse>('/api/v1/courses', body),

  updateCourse: (id: string, body: UpdateCourseRequest) =>
    schoolApi.patch<CourseResponse>(`/api/v1/courses/${enc(id)}`, body),

  /* Training Skills */
  listSkills: (
    params: {
      vehicleType?: TrainingVehicleType;
      active?: boolean;
      page?: number;
      size?: number;
      sort?: string;
    },
    signal?: AbortSignal,
  ) => schoolApi.get<PageResponse<SkillResponse>>('/api/v1/skills', params, signal),

  createSkill: (body: CreateSkillRequest) =>
    schoolApi.post<SkillResponse>('/api/v1/skills', body),

  updateSkill: (id: string, body: UpdateSkillRequest) =>
    schoolApi.patch<SkillResponse>(`/api/v1/skills/${enc(id)}`, body),

  /* Instructors & OWNER-only Pay Rates */
  listInstructors: (
    params: { active?: boolean; q?: string; page?: number; size?: number; sort?: string },
    signal?: AbortSignal,
  ) =>
    schoolApi.get<PageResponse<InstructorSummaryResponse>>(
      '/api/v1/instructors',
      params,
      signal,
    ),

  listInstructorRates: (id: string, signal?: AbortSignal) =>
    schoolApi.get<InstructorRateResponse[]>(
      `/api/v1/instructors/${enc(id)}/rates`,
      undefined,
      signal,
    ),

  setInstructorRate: (id: string, body: SetRateRequest) =>
    schoolApi.put<InstructorRateResponse>(`/api/v1/instructors/${enc(id)}/rate`, body),

  /* Packages (OWNER Backfill) */
  listPackages: (
    params: {
      learnerId?: string;
      status?: PackageStatus;
      withoutBooking?: boolean;
      page?: number;
      size?: number;
      sort?: string;
    },
    signal?: AbortSignal,
  ) =>
    schoolApi.get<PageResponse<PackageSummaryResponse>>('/api/v1/packages', params, signal),

  createPackageBackfill: (body: CreatePackageRequest) =>
    schoolApi.post<PackageSummaryResponse>('/api/v1/packages', body),

  /* Fleet Costs & OWNER-only Actions */
  listVehicles: (
    params: {
      vehicleType?: TrainingVehicleType;
      status?: string;
      search?: string;
      page?: number;
      size?: number;
      sortBy?: string;
      sortDir?: 'asc' | 'desc';
    },
    signal?: AbortSignal,
  ) => schoolApi.get<PageResponse<VehicleSummaryResponse>>('/api/v1/vehicles', params, signal),

  getVehicleDetail: (id: string, signal?: AbortSignal) =>
    schoolApi.get<VehicleDetailResponse>(`/api/v1/vehicles/${enc(id)}`, undefined, signal),

  getFleetCosts: (month?: string, signal?: AbortSignal) =>
    schoolApi.get<VehicleCostResponse[]>(
      '/api/v1/fleet/costs',
      month ? { month } : undefined,
      signal,
    ),

  correctOdometer: (id: string, body: CorrectOdometerRequest) =>
    schoolApi.patch<VehicleDetailResponse>(`/api/v1/vehicles/${enc(id)}/odometer`, body),

  retireVehicle: (id: string, body: RetireVehicleRequest) =>
    schoolApi.post<VehicleDetailResponse>(`/api/v1/vehicles/${enc(id)}/retire`, body),

  /* Settings */
  listSettings: (signal?: AbortSignal) =>
    schoolApi.get<SettingResponse[]>('/api/v1/settings', undefined, signal),

  updateSetting: (key: string, body: UpdateSettingRequest) =>
    schoolApi.patch<SettingResponse>(`/api/v1/settings/${enc(key)}`, body),
};
