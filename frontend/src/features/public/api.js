import { publicApi } from '@/services/api';

/**
 * Unauthenticated public token endpoints.
 * Never attaches Authorization headers and never triggers token refresh.
 */
export const publicFeatureApi = {
  getEnrolmentForm: (token, signal) =>
    publicApi.get(
      `/api/v1/enrolment-forms/${encodeURIComponent(token)}`,
      undefined,
      signal,
    ),

  signEnrolmentForm: (token, body, signal) =>
    publicApi.post(
      `/api/v1/enrolment-forms/${encodeURIComponent(token)}`,
      body,
      undefined,
      signal,
    ),

  getSharedReport: (token, signal) =>
    publicApi.get(
      `/api/v1/shared-reports/${encodeURIComponent(token)}`,
      undefined,
      signal,
    ),
};
