import { UnauthorizedException } from '@nestjs/common';
import type { PublicUser } from '@nexter/contracts';
import { users, type DbExecutor, type User } from '@nexter/db';
import { and, eq, isNull, lt, or } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { AuditService } from '../../shared/audit/audit.service';
import type { AuthThrottleService } from './auth-throttle.service';
import type { CryptoService } from './crypto.service';
import type { SessionTokens } from './session.service';

export interface AuthResult<T> {
  data: T;
  tokens?: SessionTokens;
}

export interface AuthRequestMeta {
  ip: string;
  userAgent: string | undefined;
}

export const LOGIN_WINDOW = { max: 10, windowSeconds: 900, blockSeconds: 900 };
export const TWO_FACTOR_WINDOW = { max: 5, windowSeconds: 300, blockSeconds: 900 };
export const PASSWORD_WINDOW = { max: 5, windowSeconds: 900, blockSeconds: 900 };

export function publicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    totpEnabled: user.totpEnabled,
  };
}

export function requestMeta(request: FastifyRequest): AuthRequestMeta {
  return {
    ip: request.ip,
    userAgent: request.headers['user-agent'],
  };
}

export function loginKeys(crypto: CryptoService, request: FastifyRequest, email: string): string[] {
  const emailHash = crypto.sha256(email);
  return [`login:${request.ip}:${emailHash}`, `login-ip:${request.ip}`];
}

export async function assertLoginNotBlocked(
  throttle: AuthThrottleService,
  keys: string[],
  meta: AuthRequestMeta,
): Promise<void> {
  for (const key of keys) {
    await throttle.assertNotBlocked(key, meta);
  }
}

export async function hitLoginThrottles(
  throttle: AuthThrottleService,
  keys: string[],
  meta: AuthRequestMeta,
): Promise<void> {
  let firstError: unknown;

  for (const key of keys) {
    try {
      await throttle.hit(key, LOGIN_WINDOW, meta);
    } catch (error) {
      firstError ??= error;
    }
  }

  if (firstError) {
    throw firstError;
  }
}

export async function resetLoginThrottles(
  throttle: AuthThrottleService,
  crypto: CryptoService,
  request: FastifyRequest,
  email: string,
): Promise<void> {
  await Promise.all(loginKeys(crypto, request, email).map((key) => throttle.reset(key)));
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  );
}

export async function consumeTotpStep(
  executor: DbExecutor,
  userId: string,
  step: number,
): Promise<boolean> {
  const [consumed] = await executor
    .update(users)
    .set({ lastTotpStep: step })
    .where(and(eq(users.id, userId), or(isNull(users.lastTotpStep), lt(users.lastTotpStep, step))))
    .returning({ id: users.id });

  return Boolean(consumed);
}

export async function rejectTotpReplay(
  audit: AuditService,
  userId: string,
  flow: 'enable' | 'login' | 'step_up',
  request: FastifyRequest,
): Promise<never> {
  await audit.log({
    userId,
    action: 'auth.totp_replay_rejected',
    entityType: 'user',
    entityId: userId,
    after: { flow },
    ip: request.ip,
    userAgent: request.headers['user-agent'],
  });

  throw new UnauthorizedException({
    code: 'TOTP_REPLAY',
    message: 'TOTP code was already used',
  });
}
