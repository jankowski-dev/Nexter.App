import { apiFetch, apiPost, ApiError } from '@/lib/api';
import {
  authStatusResponseSchema,
  loginResponseSchema,
  recoveryCodesResponseSchema,
  setupResponseSchema,
  twoFactorSetupResponseSchema,
  twoFactorVerifyResponseSchema,
  type AuthStatusResponse,
  type LoginResponse,
  type RecoveryCodesResponse,
  type SetupResponse,
  type TwoFactorSetupResponse,
  type TwoFactorVerifyResponse,
} from '@nexter/contracts';

// Core data adapter for the Signal Lab Auth V2 (Feather) screens. The design
// package imports these wrappers instead of touching the API client directly.
export async function authV2Login(input: {
  email: string;
  password: string;
}): Promise<LoginResponse> {
  return apiPost('/api/v1/auth/login', input, loginResponseSchema);
}

export async function authV2VerifyTwoFactor(code: string): Promise<TwoFactorVerifyResponse> {
  return apiPost('/api/v1/auth/2fa/verify', { code }, twoFactorVerifyResponseSchema);
}

export async function authV2VerifyRecoveryCode(code: string): Promise<TwoFactorVerifyResponse> {
  return apiPost('/api/v1/auth/recovery/verify', { code }, twoFactorVerifyResponseSchema);
}

export async function authV2ResetPassword(input: {
  email: string;
  recoveryCode: string;
  newPassword: string;
}): Promise<RecoveryCodesResponse> {
  return apiPost('/api/v1/auth/password/reset', input, recoveryCodesResponseSchema);
}

export async function authV2FetchStatus(): Promise<AuthStatusResponse> {
  return apiFetch('/api/v1/auth/status', {}, authStatusResponseSchema);
}

export async function authV2Setup(input: {
  setupToken: string;
  email: string;
  password: string;
}): Promise<SetupResponse> {
  return apiPost('/api/v1/auth/setup', input, setupResponseSchema);
}

export async function authV2StartTwoFactorSetup(): Promise<TwoFactorSetupResponse> {
  return apiPost('/api/v1/auth/2fa/setup', {}, twoFactorSetupResponseSchema);
}

export async function authV2EnableTwoFactor(code: string): Promise<TwoFactorVerifyResponse> {
  return apiPost('/api/v1/auth/2fa/enable', { code }, twoFactorVerifyResponseSchema);
}

export function authV2ErrorCode(error: unknown): string | null {
  return error instanceof ApiError ? error.code : null;
}

export function authV2IsInvalidCredentials(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'INVALID_CREDENTIALS';
}
