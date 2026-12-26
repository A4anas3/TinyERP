import { publicApi } from '@/services/api';
import type {
  EnrolmentFormResponse,
  SharedReportResponse,
  SignFormRequest,
  SignedFormConfirmationResponse,
} from './types';

/**
 * Unauthenticated public token endpoints.
 * Never attaches Authorization headers and never triggers token refresh.
 */
export const publicFeatureApi = {
  getEnrolmentForm: (token: string, signal?: AbortSignal) =>
    publicApi.get<EnrolmentFormResponse>(
      `/api/v1/enrolment-forms/${encodeURIComponent(token)}`,
      undefined,
      signal,
    ),

  signEnrolmentForm: (token: string, body: SignFormRequest, signal?: AbortSignal) =>
    publicApi.post<SignedFormConfirmationResponse>(
      `/api/v1/enrolment-forms/${encodeURIComponent(token)}`,
      body,
      undefined,
      signal,
    ),

  getSharedReport: (token: string, signal?: AbortSignal) =>
    publicApi.get<SharedReportResponse>(
      `/api/v1/shared-reports/${encodeURIComponent(token)}`,
      undefined,
      signal,
    ),
};
