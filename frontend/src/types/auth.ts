export type AppRole = 'OWNER' | 'STAFF' | 'INSTRUCTOR' | 'LEARNER' | 'PARENT';

export const ROLE_PRIORITY: readonly AppRole[] = [
  'OWNER',
  'STAFF',
  'INSTRUCTOR',
  'LEARNER',
  'PARENT',
] as const;

export interface CurrentUser {
  authUserId: string;
  email: string;
  role: AppRole;
  roles: AppRole[];
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface AuthUserResponse {
  id: string;
  email: string;
  fullName: string | null;
  emailVerified: boolean;
  roles: string[];
}

export interface MessageResponse {
  message: string;
}

export interface SignupRequest {
  email: string;
  password: string;
  fullName?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface GoogleLoginRequest {
  idToken: string;
}

export interface VerifyEmailRequest {
  token: string;
}

export interface ResendVerificationRequest {
  email: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}
