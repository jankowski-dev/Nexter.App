import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import type {
  LoginRequest,
  LoginResponse,
  PublicUser,
  TotpCodeRequest,
  TwoFactorSetupResponse,
  StepUpResponse,
} from '@nexter/contracts';
import { sessions, users, type Database, type User } from '@nexter/db';
import { eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { AuditService } from '../../shared/audit/audit.service';
import type { AuthContext } from './auth.types';
import type { AuthThrottleService } from './auth-throttle.service';
import type { CryptoService } from './crypto.service';
import type { SessionService, SessionTokens } from './session.service';
import type { TotpService } from './totp.service';
import {
  assertLoginNotBlocked,
  consumeTotpStep,
  hitLoginThrottles,
  loginKeys,
  publicUser,
  rejectTotpReplay,
  requestMeta,
  resetLoginThrottles,
  TWO_FACTOR_WINDOW,
  type AuthResult,
} from './auth.shared';

export async function login(
  db: Database,
  crypto: CryptoService,
  sessionsService: SessionService,
  throttle: AuthThrottleService,
  audit: AuditService,
  dto: LoginRequest,
  request: FastifyRequest,
): Promise<AuthResult<LoginResponse>> {
  const email = dto.email.toLowerCase();
  const meta = requestMeta(request);
  const keys = loginKeys(crypto, request, email);
  await assertLoginNotBlocked(throttle, keys, meta);

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const valid = await crypto.verifyPassword(user?.passwordHash, dto.password);

  if (!user || !valid) {
    await hitLoginThrottles(throttle, keys, meta);
    await audit.log({
      action: 'auth.login_failed',
      entityType: 'user',
      entityId: email,
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });

    throw new UnauthorizedException({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    });
  }

  const tokens = await db.transaction(async (tx) => {
    const created = await sessionsService.create(
      user.id,
      {
        twoFactorVerified: false,
        ...meta,
      },
      tx,
    );

    await audit.log(
      {
        userId: user.id,
        action: 'auth.login_password_ok',
        entityType: 'user',
        entityId: user.id,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      },
      { executor: tx, strict: true },
    );

    return created;
  });

  return {
    data: {
      user: publicUser(user),
      requires2fa: user.totpEnabled,
      requires2faSetup: !user.totpEnabled,
    },
    tokens,
  };
}

export async function setupTotp(
  db: Database,
  crypto: CryptoService,
  totp: TotpService,
  audit: AuditService,
  auth: AuthContext,
  request: FastifyRequest,
): Promise<TwoFactorSetupResponse> {
  if (auth.user.totpEnabled) {
    throw new ConflictException({
      code: 'TOTP_ALREADY_ENABLED',
      message: 'TOTP is already enabled',
    });
  }

  const secret = auth.user.totpSecretEncrypted
    ? crypto.decryptSecret(auth.user.totpSecretEncrypted)
    : totp.generateSecret();

  if (!auth.user.totpSecretEncrypted) {
    const encrypted = crypto.encryptSecret(secret);
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ totpSecretEncrypted: encrypted, updatedAt: now })
        .where(eq(users.id, auth.user.id));

      await audit.log(
        {
          userId: auth.user.id,
          action: 'auth.totp_setup_started',
          entityType: 'user',
          entityId: auth.user.id,
          ip: request.ip,
          userAgent: request.headers['user-agent'],
        },
        { executor: tx, strict: true },
      );
    });
  }

  const otpauthUrl = totp.uri(auth.user.email, secret);
  const qrDataUrl = await totp.qrDataUrl(otpauthUrl);

  return { secret, otpauthUrl, qrDataUrl };
}

export async function enableTotp(
  db: Database,
  crypto: CryptoService,
  totp: TotpService,
  sessionsService: SessionService,
  throttle: AuthThrottleService,
  audit: AuditService,
  auth: AuthContext,
  dto: TotpCodeRequest,
  request: FastifyRequest,
): Promise<AuthResult<{ user: PublicUser }>> {
  if (auth.user.totpEnabled) {
    throw new ConflictException({
      code: 'TOTP_ALREADY_ENABLED',
      message: 'TOTP is already enabled',
    });
  }

  if (!auth.user.totpSecretEncrypted) {
    throw new BadRequestException({
      code: 'TOTP_NOT_STARTED',
      message: 'Start TOTP setup first',
    });
  }

  const meta = requestMeta(request);
  const key = `2fa:${auth.user.id}`;
  await throttle.assertNotBlocked(key, meta);

  const secret = crypto.decryptSecret(auth.user.totpSecretEncrypted);
  const verification = await totp.verify(dto.code, secret);

  if (!verification.valid) {
    await throttle.hit(key, TWO_FACTOR_WINDOW, meta);
    await audit.log({
      userId: auth.user.id,
      action: 'auth.totp_verify_failed',
      entityType: 'user',
      entityId: auth.user.id,
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
    throw new UnauthorizedException({
      code: 'TOTP_INVALID',
      message: 'Invalid TOTP code',
    });
  }

  await throttle.reset(key);
  await resetLoginThrottles(throttle, crypto, request, auth.user.email);

  const result = await db.transaction(
    async (
      tx,
    ): Promise<{ replay: true } | { replay: false; user: User; tokens: SessionTokens }> => {
      const consumed = await consumeTotpStep(tx, auth.user.id, verification.step);
      if (!consumed) return { replay: true };

      const now = new Date();
      const [user] = await tx
        .update(users)
        .set({ totpEnabled: true, lastLoginAt: now, updatedAt: now })
        .where(eq(users.id, auth.user.id))
        .returning();

      const tokens = await sessionsService.rotate(
        auth.session,
        {
          twoFactorVerified: true,
          ...meta,
        },
        tx,
      );
      await sessionsService.revokePendingOthers(auth.user.id, tokens.session.id, tx);

      await audit.log(
        {
          userId: auth.user.id,
          action: 'auth.totp_enabled',
          entityType: 'user',
          entityId: auth.user.id,
          ip: request.ip,
          userAgent: request.headers['user-agent'],
        },
        { executor: tx, strict: true },
      );

      return { replay: false, user: user ?? auth.user, tokens };
    },
  );

  if (result.replay) {
    return rejectTotpReplay(audit, auth.user.id, 'enable', request);
  }

  return {
    data: { user: publicUser(result.user) },
    tokens: result.tokens,
  };
}

export async function verifyTotp(
  db: Database,
  crypto: CryptoService,
  totp: TotpService,
  sessionsService: SessionService,
  throttle: AuthThrottleService,
  audit: AuditService,
  auth: AuthContext,
  dto: TotpCodeRequest,
  request: FastifyRequest,
): Promise<AuthResult<{ user: PublicUser }>> {
  if (!auth.user.totpEnabled) {
    throw new BadRequestException({
      code: 'TOTP_NOT_ENABLED',
      message: 'TOTP is not enabled',
    });
  }

  if (auth.session.twoFactorVerified) {
    return { data: { user: publicUser(auth.user) } };
  }

  if (!auth.user.totpSecretEncrypted) {
    throw new BadRequestException({
      code: 'TOTP_NOT_CONFIGURED',
      message: 'TOTP is not configured',
    });
  }

  const meta = requestMeta(request);
  const key = `2fa:${auth.user.id}`;
  await throttle.assertNotBlocked(key, meta);

  const secret = crypto.decryptSecret(auth.user.totpSecretEncrypted);
  const verification = await totp.verify(dto.code, secret);

  if (!verification.valid) {
    await throttle.hit(key, TWO_FACTOR_WINDOW, meta);
    await audit.log({
      userId: auth.user.id,
      action: 'auth.totp_verify_failed',
      entityType: 'user',
      entityId: auth.user.id,
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
    throw new UnauthorizedException({
      code: 'TOTP_INVALID',
      message: 'Invalid TOTP code',
    });
  }

  await throttle.reset(key);
  await resetLoginThrottles(throttle, crypto, request, auth.user.email);

  const result = await db.transaction(async (tx) => {
    const consumed = await consumeTotpStep(tx, auth.user.id, verification.step);
    if (!consumed) return { replay: true as const };

    const now = new Date();

    await tx
      .update(users)
      .set({ lastLoginAt: now, updatedAt: now })
      .where(eq(users.id, auth.user.id));

    const rotated = await sessionsService.rotate(
      auth.session,
      {
        twoFactorVerified: true,
        ...meta,
      },
      tx,
    );
    await sessionsService.revokePendingOthers(auth.user.id, rotated.session.id, tx);

    await audit.log(
      {
        userId: auth.user.id,
        action: 'auth.totp_verified',
        entityType: 'user',
        entityId: auth.user.id,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      },
      { executor: tx, strict: true },
    );

    return { replay: false as const, tokens: rotated };
  });

  if (result.replay) {
    return rejectTotpReplay(audit, auth.user.id, 'login', request);
  }

  return {
    data: { user: publicUser(auth.user) },
    tokens: result.tokens,
  };
}

export async function stepUp(
  db: Database,
  crypto: CryptoService,
  totp: TotpService,
  throttle: AuthThrottleService,
  audit: AuditService,
  auth: AuthContext,
  dto: TotpCodeRequest,
  request: FastifyRequest,
): Promise<StepUpResponse> {
  if (!auth.session.twoFactorVerified || !auth.user.totpEnabled) {
    throw new BadRequestException({
      code: 'TOTP_REQUIRED',
      message: 'Two-factor authentication is required',
    });
  }

  if (!auth.user.totpSecretEncrypted) {
    throw new BadRequestException({
      code: 'TOTP_NOT_CONFIGURED',
      message: 'TOTP is not configured',
    });
  }

  const meta = requestMeta(request);
  const key = `2fa:${auth.user.id}`;
  await throttle.assertNotBlocked(key, meta);
  const secret = crypto.decryptSecret(auth.user.totpSecretEncrypted);
  const verification = await totp.verify(dto.code, secret);

  if (!verification.valid) {
    await throttle.hit(key, TWO_FACTOR_WINDOW, meta);
    await audit.log({
      userId: auth.user.id,
      action: 'auth.step_up_failed',
      entityType: 'user',
      entityId: auth.user.id,
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
    throw new UnauthorizedException({
      code: 'TOTP_INVALID',
      message: 'Invalid TOTP code',
    });
  }

  await throttle.reset(key);
  const stepUpUntil = new Date(Date.now() + 5 * 60 * 1000);

  const result = await db.transaction(async (tx) => {
    const consumed = await consumeTotpStep(tx, auth.user.id, verification.step);
    if (!consumed) return { replay: true as const };

    await tx.update(sessions).set({ stepUpUntil }).where(eq(sessions.id, auth.session.id));

    await audit.log(
      {
        userId: auth.user.id,
        action: 'auth.step_up_succeeded',
        entityType: 'session',
        entityId: auth.session.id,
        after: { stepUpUntil: stepUpUntil.toISOString() },
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      },
      { executor: tx, strict: true },
    );

    return { replay: false as const };
  });

  if (result.replay) {
    return rejectTotpReplay(audit, auth.user.id, 'step_up', request);
  }

  return { stepUpUntil: stepUpUntil.toISOString() };
}
