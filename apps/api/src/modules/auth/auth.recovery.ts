import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type {
  ChangePasswordRequest,
  PublicUser,
  RecoveryCodeRequest,
  RecoveryCodesResponse,
  RegenerateRecoveryCodesRequest,
  ResetPasswordRequest,
} from '@nexter/contracts';
import { users, type Database } from '@nexter/db';
import { eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { AuditService } from '../../shared/audit/audit.service';
import type { AuthContext } from './auth.types';
import type { AuthThrottleService } from './auth-throttle.service';
import type { CryptoService } from './crypto.service';
import type { SessionService, SessionTokens } from './session.service';
import {
  PASSWORD_WINDOW,
  publicUser,
  requestMeta,
  resetLoginThrottles,
  TWO_FACTOR_WINDOW,
  type AuthResult,
} from './auth.shared';

export async function verifyRecovery(
  db: Database,
  crypto: CryptoService,
  sessionsService: SessionService,
  throttle: AuthThrottleService,
  audit: AuditService,
  auth: AuthContext,
  dto: RecoveryCodeRequest,
  request: FastifyRequest,
): Promise<AuthResult<{ user: PublicUser }>> {
  if (!auth.user.totpEnabled) {
    throw new BadRequestException({
      code: 'TOTP_SETUP_REQUIRED',
      message: 'TOTP setup must be completed first',
    });
  }

  if (auth.session.twoFactorVerified) {
    return { data: { user: publicUser(auth.user) } };
  }

  const meta = requestMeta(request);
  const key = `2fa:${auth.user.id}`;
  await throttle.assertNotBlocked(key, meta);

  const codeHash = crypto.hashRecoveryCode(dto.code);
  const result = await db.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.id, auth.user.id)).for('update');

    if (!user || !user.totpEnabled) {
      return null;
    }

    const index = user.recoveryCodesHash.findIndex((hash) => crypto.safeEqual(hash, codeHash));

    if (index === -1) {
      return null;
    }

    const remaining = user.recoveryCodesHash.filter((_hash, hashIndex) => hashIndex !== index);
    const now = new Date();

    await tx
      .update(users)
      .set({ recoveryCodesHash: remaining, lastLoginAt: now, updatedAt: now })
      .where(eq(users.id, user.id));

    const tokens = await sessionsService.rotate(
      auth.session,
      {
        twoFactorVerified: true,
        ...meta,
      },
      tx,
    );
    await sessionsService.revokePendingOthers(user.id, tokens.session.id, tx);

    await audit.log(
      {
        userId: user.id,
        action: 'auth.recovery_code_used',
        entityType: 'user',
        entityId: user.id,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      },
      { executor: tx, strict: true },
    );

    return tokens;
  });

  if (!result) {
    await throttle.hit(key, TWO_FACTOR_WINDOW, meta);
    await audit.log({
      userId: auth.user.id,
      action: 'auth.recovery_verify_failed',
      entityType: 'user',
      entityId: auth.user.id,
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
    throw new UnauthorizedException({
      code: 'RECOVERY_CODE_INVALID',
      message: 'Invalid recovery code',
    });
  }

  await throttle.reset(key);
  await resetLoginThrottles(throttle, crypto, request, auth.user.email);

  return {
    data: { user: publicUser(auth.user) },
    tokens: result,
  };
}

export async function changePassword(
  db: Database,
  crypto: CryptoService,
  sessionsService: SessionService,
  throttle: AuthThrottleService,
  audit: AuditService,
  auth: AuthContext,
  dto: ChangePasswordRequest,
  request: FastifyRequest,
): Promise<SessionTokens> {
  const key = `password:${auth.user.id}`;
  const meta = requestMeta(request);
  await throttle.assertNotBlocked(key, meta);
  const valid = await crypto.verifyPassword(auth.user.passwordHash, dto.currentPassword);

  if (!valid) {
    await throttle.hit(key, PASSWORD_WINDOW, meta);
    await audit.log({
      userId: auth.user.id,
      action: 'auth.password_change_failed',
      entityType: 'user',
      entityId: auth.user.id,
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
    throw new UnauthorizedException({
      code: 'INVALID_PASSWORD',
      message: 'Current password is invalid',
    });
  }

  const passwordHash = await crypto.hashPassword(dto.newPassword);

  const tokens = await db.transaction(async (tx) => {
    const revoked = await sessionsService.revokeActive(auth.session.id, tx);

    if (!revoked) {
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Session is no longer active',
      });
    }

    await tx
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, auth.user.id));

    await sessionsService.revokeOthers(auth.user.id, auth.session.id, tx);

    const rotated = await sessionsService.create(
      auth.user.id,
      {
        twoFactorVerified: true,
        ...meta,
      },
      tx,
    );

    await audit.log(
      {
        userId: auth.user.id,
        action: 'auth.password_changed',
        entityType: 'user',
        entityId: auth.user.id,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      },
      { executor: tx, strict: true },
    );

    return rotated;
  });

  await throttle.reset(key);
  await throttle.reset(`2fa:${auth.user.id}`);
  await resetLoginThrottles(throttle, crypto, request, auth.user.email);
  return tokens;
}

export async function resetPassword(
  db: Database,
  crypto: CryptoService,
  sessionsService: SessionService,
  throttle: AuthThrottleService,
  audit: AuditService,
  dto: ResetPasswordRequest,
  request: FastifyRequest,
): Promise<RecoveryCodesResponse> {
  const email = dto.email.toLowerCase();
  const meta = requestMeta(request);
  const emailHash = crypto.sha256(email);
  const keys = [`reset:${request.ip}:${emailHash}`, `reset-ip:${request.ip}`];

  for (const key of keys) {
    await throttle.assertNotBlocked(key, meta);
  }

  const codeHash = crypto.hashRecoveryCode(dto.recoveryCode);
  const result = await db.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.email, email)).for('update');

    if (!user) {
      return null;
    }

    const index = user.recoveryCodesHash.findIndex((hash) => crypto.safeEqual(hash, codeHash));

    if (index === -1) {
      return null;
    }

    const newCodes = crypto.generateRecoveryCodes();
    const newHashes = newCodes.map((code) => crypto.hashRecoveryCode(code));
    const passwordHash = await crypto.hashPassword(dto.newPassword);

    await tx
      .update(users)
      .set({
        passwordHash,
        recoveryCodesHash: newHashes,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    await sessionsService.revokeAll(user.id, tx);

    await audit.log(
      {
        userId: user.id,
        action: 'auth.password_reset',
        entityType: 'user',
        entityId: user.id,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      },
      { executor: tx, strict: true },
    );

    return { newCodes, userId: user.id };
  });

  if (!result) {
    let firstError: unknown;

    for (const key of keys) {
      try {
        await throttle.hit(key, PASSWORD_WINDOW, meta);
      } catch (error) {
        firstError ??= error;
      }
    }

    await audit.log({
      action: 'auth.password_reset_failed',
      entityType: 'user',
      entityId: email,
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });

    if (firstError) {
      throw firstError;
    }

    throw new UnauthorizedException({
      code: 'RECOVERY_CODE_INVALID',
      message: 'Invalid recovery code',
    });
  }

  for (const key of keys) {
    await throttle.reset(key);
  }

  await throttle.reset(`2fa:${result.userId}`);
  await throttle.reset(`password:${result.userId}`);
  await throttle.reset(`recovery-codes:${result.userId}`);
  await resetLoginThrottles(throttle, crypto, request, email);

  return { recoveryCodes: result.newCodes };
}

export async function regenerateRecoveryCodes(
  db: Database,
  crypto: CryptoService,
  throttle: AuthThrottleService,
  audit: AuditService,
  auth: AuthContext,
  dto: RegenerateRecoveryCodesRequest,
  request: FastifyRequest,
): Promise<RecoveryCodesResponse> {
  const key = `recovery-codes:${auth.user.id}`;
  const meta = requestMeta(request);
  await throttle.assertNotBlocked(key, meta);
  const valid = await crypto.verifyPassword(auth.user.passwordHash, dto.password);

  if (!valid) {
    await throttle.hit(key, PASSWORD_WINDOW, meta);
    await audit.log({
      userId: auth.user.id,
      action: 'auth.recovery_codes_regeneration_failed',
      entityType: 'user',
      entityId: auth.user.id,
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
    throw new UnauthorizedException({
      code: 'INVALID_PASSWORD',
      message: 'Password is invalid',
    });
  }

  const recoveryCodes = crypto.generateRecoveryCodes();
  const recoveryCodesHash = recoveryCodes.map((code) => crypto.hashRecoveryCode(code));

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ recoveryCodesHash, updatedAt: new Date() })
      .where(eq(users.id, auth.user.id));

    await audit.log(
      {
        userId: auth.user.id,
        action: 'auth.recovery_codes_regenerated',
        entityType: 'user',
        entityId: auth.user.id,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      },
      { executor: tx, strict: true },
    );
  });

  await throttle.reset(key);
  return { recoveryCodes };
}
