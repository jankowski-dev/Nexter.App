import {
  ConflictException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthStatusResponse, SetupRequest, SetupResponse } from '@nexter/contracts';
import { settings, users, type Database } from '@nexter/db';
import { sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { AuditService } from '../../shared/audit/audit.service';
import { env } from '../../shared/config/env';
import type { AccountingBootstrapService } from '../accounting/accounting-bootstrap.service';
import type { AuthThrottleService } from './auth-throttle.service';
import type { CryptoService } from './crypto.service';
import type { SessionService } from './session.service';
import { isUniqueViolation, publicUser, requestMeta, type AuthResult } from './auth.shared';

export async function status(db: Database): Promise<AuthStatusResponse> {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(users);

  return { initialized: (row?.count ?? 0) > 0 };
}

export async function setup(
  db: Database,
  crypto: CryptoService,
  sessions: SessionService,
  throttle: AuthThrottleService,
  audit: AuditService,
  accountingBootstrap: AccountingBootstrapService,
  dto: SetupRequest,
  request: FastifyRequest,
): Promise<AuthResult<SetupResponse>> {
  const key = `setup:${request.ip}`;
  const meta = requestMeta(request);
  await throttle.assertNotBlocked(key, meta);

  if (!env.SETUP_TOKEN) {
    throw new ServiceUnavailableException({
      code: 'SETUP_DISABLED',
      message: 'First-run setup is disabled',
    });
  }

  if (!crypto.safeEqual(dto.setupToken, env.SETUP_TOKEN)) {
    await throttle.hit(key, { max: 5, windowSeconds: 900, blockSeconds: 900 }, meta);
    await audit.log({
      action: 'auth.setup_failed',
      entityType: 'user',
      ip: request.ip,
      userAgent: request.headers['user-agent'],
    });
    throw new UnauthorizedException({
      code: 'INVALID_SETUP_TOKEN',
      message: 'Invalid setup token',
    });
  }

  crypto.assertConfigured();

  const passwordHash = await crypto.hashPassword(dto.password);
  const recoveryCodes = crypto.generateRecoveryCodes();
  const recoveryCodesHash = recoveryCodes.map((code) => crypto.hashRecoveryCode(code));

  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('nexter:setup')::bigint)`);

      const [row] = await tx.select({ count: sql<number>`count(*)::int` }).from(users);

      if ((row?.count ?? 0) > 0) {
        throw new ConflictException({
          code: 'ALREADY_INITIALIZED',
          message: 'Nexter is already initialized',
        });
      }

      const [user] = await tx
        .insert(users)
        .values({
          email: dto.email.toLowerCase(),
          passwordHash,
          recoveryCodesHash,
          role: 'owner',
          totpEnabled: false,
        })
        .returning();

      if (!user) {
        throw new Error('Failed to create owner');
      }

      await tx.insert(settings).values({ userId: user.id });
      await accountingBootstrap.ensureDefaults(user.id, tx, requestMeta(request), true);

      const tokens = await sessions.create(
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
          action: 'auth.setup_completed',
          entityType: 'user',
          entityId: user.id,
          ip: request.ip,
          userAgent: request.headers['user-agent'],
        },
        { executor: tx, strict: true },
      );

      return {
        data: {
          user: publicUser(user),
          recoveryCodes,
        },
        tokens,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictException({
        code: 'ALREADY_INITIALIZED',
        message: 'Nexter is already initialized',
      });
    }

    throw error;
  }
}
