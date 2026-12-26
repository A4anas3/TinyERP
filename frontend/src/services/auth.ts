import { request } from './api';
import type {
  AuthUserResponse,
  CurrentUser,
  ForgotPasswordRequest,
  GoogleLoginRequest,
  LoginRequest,
  MessageResponse,
  ResendVerificationRequest,
  ResetPasswordRequest,
  SignupRequest,
  TokenResponse,
  VerifyEmailRequest,
} from '@/types/auth';

export const authService = {
  signup: (body: SignupRequest) =>
    request<AuthUserResponse>('/auth/signup', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  verifyEmail: (body: VerifyEmailRequest) =>
    request<MessageResponse>('/auth/verify-email', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  resendVerification: (body: ResendVerificationRequest) =>
    request<MessageResponse>('/auth/resend-verification', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  forgotPassword: (body: ForgotPasswordRequest) =>
    request<MessageResponse>('/auth/forgot-password', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  resetPassword: (body: ResetPasswordRequest) =>
    request<MessageResponse>('/auth/reset-password', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  login: (body: LoginRequest) =>
    request<TokenResponse>('/auth/login', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  googleLogin: (body: GoogleLoginRequest) =>
    request<TokenResponse>('/auth/google', {
      method: 'POST',
      mode: 'auth',
      body,
      requireAuth: false,
      retryOn401: false,
    }),

  me: () =>
    request<AuthUserResponse>('/auth/me', {
      method: 'GET',
      mode: 'auth',
      requireAuth: true,
      retryOn401: true,
    }),

  logout: (refreshToken: string) =>
    request<void>('/auth/logout', {
      method: 'POST',
      mode: 'auth',
      body: { refreshToken },
      requireAuth: false,
      retryOn401: false,
    }),

  schoolIdentity: (signal?: AbortSignal) =>
    request<CurrentUser>('/api/v1/health/me', {
      method: 'GET',
      mode: 'school',
      requireAuth: true,
      retryOn401: false,
      signal,
    }),
};
