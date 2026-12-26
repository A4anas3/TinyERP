import { request } from './api';

export const authService = {
  signup: (body) =>
    request('/auth/signup', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  verifyEmail: (body) =>
    request('/auth/verify-email', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  resendVerification: (body) =>
    request('/auth/resend-verification', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  forgotPassword: (body) =>
    request('/auth/forgot-password', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  resetPassword: (body) =>
    request('/auth/reset-password', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  login: (body) =>
    request('/auth/login', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  googleLogin: (body) =>
    request('/auth/google', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  me: () =>
    request('/auth/me', {
      method: 'GET',
      mode: 'auth',
      requireAuth: true,
      retryOn401: true,
    }),

  logout: (refreshToken) =>
    request('/auth/logout', {
      method: 'POST',
      mode: 'auth',
      body: { refreshToken },
      requireAuth: false,
      retryOn401: false,
    }),

  schoolIdentity: (signal) =>
    request('/api/v1/health/me', {
      method: 'GET',
      mode: 'school',
      requireAuth: true,
      retryOn401: false,
      signal,
    }),
};
