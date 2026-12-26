import { NotFoundException } from '@nestjs/common';
import type { AuthMeResponse, SessionSummary, SessionsResponse } from '@nexter/contracts';
import { sessions, type Database } from '@nexter/db';
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { AuditService } from '../../shared/audit/audit.service';
import type { AuthContext } from './auth.types';
import type { SessionService } from './session.service';
import { publicUser } from './auth.shared';

export async function logout(
  db: Database,
  sessionsService: SessionService,
  audit: AuditService,
  auth: AuthContext,
  request: FastifyRequest,
): Promise<void> {
  await db.transaction(async (tx) => {
    await sessionsService.revoke(auth.session.id, tx);
    await audit.log(
      {
        userId: auth.user.id,
        action: 'auth.logout',
        entityType: 'session',
        entityId: auth.session.id,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      },
      { executor: tx, strict: true },
    );
  });
}

export function me(auth: AuthContext): AuthMeResponse {
  return {
    user: publicUser(auth.user),
    requires2fa: auth.user.totpEnabled && !auth.session.twoFactorVerified,
    requires2faSetup: !auth.user.totpEnabled,
  };
}

export async function listSessions(
  sessionsService: SessionService,
  auth: AuthContext,
): Promise<SessionsResponse> {
  const rows = await sessionsService.list(auth.user.id);

  return {
    sessions: rows.map((session): SessionSummary => ({
      id: session.id,
      ip: session.ip,
      userAgent: session.userAgent,
      createdAt: session.createdAt.toISOString(),
      lastSeenAt: session.lastSeenAt?.toISOString() ?? null,
      expiresAt: session.expiresAt.toISOString(),
      current: session.id === auth.session.id,
    })),
  };
}

export async function revokeSession(
  db: Database,
  audit: AuditService,
  auth: AuthContext,
  sessionId: string,
  request: FastifyRequest,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [revoked] = await tx
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.userId, auth.user.id),
          isNull(sessions.revokedAt),
        ),
      )
      .returning({ id: sessions.id });

    if (!revoked) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Session not found',
      });
    }

    await audit.log(
      {
        userId: auth.user.id,
        action: 'auth.session_revoked',
        entityType: 'session',
        entityId: sessionId,
        ip: request.ip,
        userAgent: request.headers['user-agent'],
      },
      { executor: tx, strict: true },
    );
  });
}
