import { ApiError } from '@/lib/api';
import { describe, expect, it } from 'vitest';
import {
  authV2ErrorCode,
  authV2ErrorMatches,
  authV2ErrorReason,
  authV2IsInvalidCredentials,
} from './auth-v2-data';

describe('auth V2 data error helpers', () => {
  it('keeps the envelope code and reads the details.reason fallback', () => {
    const conflict = new ApiError('CONFLICT', 'TOTP is already enabled', 'req-1', {
      reason: 'TOTP_ALREADY_ENABLED',
    });
    expect(authV2ErrorCode(conflict)).toBe('CONFLICT');
    expect(authV2ErrorReason(conflict)).toBe('TOTP_ALREADY_ENABLED');
    expect(authV2ErrorMatches(conflict, 'TOTP_ALREADY_ENABLED')).toBe(true);
    expect(authV2ErrorMatches(conflict, 'CONFLICT')).toBe(true);
    expect(authV2ErrorMatches(conflict, 'AUTH_REQUIRED')).toBe(false);
  });

  it('matches contract error codes without a reason', () => {
    const authRequired = new ApiError('AUTH_REQUIRED', 'Authentication required', 'req-2');
    expect(authV2ErrorReason(authRequired)).toBeNull();
    expect(authV2ErrorMatches(authRequired, 'AUTH_REQUIRED')).toBe(true);
    expect(authV2ErrorMatches(authRequired, 'TOTP_ALREADY_ENABLED')).toBe(false);
    expect(authV2ErrorMatches(authRequired, 'INVALID_CREDENTIALS')).toBe(false);
  });

  it('ignores malformed details and non-ApiError values', () => {
    expect(authV2ErrorReason(new ApiError('CONFLICT', 'x', 'req', null))).toBeNull();
    expect(
      authV2ErrorReason(new ApiError('CONFLICT', 'x', 'req', ['TOTP_ALREADY_ENABLED'])),
    ).toBeNull();
    expect(authV2ErrorReason(new ApiError('CONFLICT', 'x', 'req', { reason: 42 }))).toBeNull();
    expect(authV2ErrorReason(new ApiError('CONFLICT', 'x', 'req', { reason: '' }))).toBeNull();
    expect(authV2ErrorReason(new ApiError('CONFLICT', 'x', 'req', { reason: 'OTHER' }))).toBe(
      'OTHER',
    );
    expect(authV2ErrorCode(new Error('plain'))).toBeNull();
    expect(authV2ErrorReason(new Error('plain'))).toBeNull();
    expect(authV2ErrorMatches(new Error('plain'), 'AUTH_REQUIRED')).toBe(false);
  });

  it('detects invalid credentials from the code', () => {
    expect(authV2IsInvalidCredentials(new ApiError('INVALID_CREDENTIALS', 'bad', 'req-3'))).toBe(
      true,
    );
    expect(authV2IsInvalidCredentials(new ApiError('AUTH_REQUIRED', 'no', 'req-4'))).toBe(false);
    expect(authV2IsInvalidCredentials('INVALID_CREDENTIALS')).toBe(false);
  });
});
