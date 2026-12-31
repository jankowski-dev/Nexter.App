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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function authV2ErrorCode(error: unknown): string | null {
  return error instanceof ApiError ? error.code : null;
}

// The API envelope normalizes non-contract exception codes (for example
// TOTP_ALREADY_ENABLED on 409) into `code: 'CONFLICT'` plus
// `details.reason: 'TOTP_ALREADY_ENABLED'`. Helper resolves both places.
export function authV2ErrorReason(error: unknown): string | null {
  if (!(error instanceof ApiError) || !isRecord(error.details)) return null;
  const reason = error.details.reason;
  return typeof reason === 'string' && reason.length > 0 ? reason : null;
}

export function authV2ErrorMatches(error: unknown, expected: string): boolean {
  if (!(error instanceof ApiError)) return false;
  return error.code === expected || authV2ErrorReason(error) === expected;
}

export function authV2IsInvalidCredentials(error: unknown): boolean {
  return authV2ErrorMatches(error, 'INVALID_CREDENTIALS');
}
