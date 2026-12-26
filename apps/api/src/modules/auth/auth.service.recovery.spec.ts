import { HttpException } from '@nestjs/common';
import type { Session, User } from '@nexter/db';
import type { FastifyRequest } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../shared/config/env';
import { AuthService } from './auth.service';
import type { AuthContext } from './auth.types';
import type { SessionTokens } from './session.service';
import type { TotpVerification } from './totp.service';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const SESSION_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_SESSION_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-26T12:00:00.000Z');
const META = { ip: '203.0.113.10', userAgent: 'vitest-agent' };
const REQUEST = {
  ip: META.ip,
  headers: { 'user-agent': META.userAgent },
} as unknown as FastifyRequest;
const ORIGINAL_SETUP_TOKEN = env.SETUP_TOKEN;
const WINDOWS = {
  login: { max: 10, windowSeconds: 900, blockSeconds: 900 },
  twoFactor: { max: 5, windowSeconds: 300, blockSeconds: 900 },
  password: { max: 5, windowSeconds: 900, blockSeconds: 900 },
};

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: USER_ID,
    email: 'owner@example.com',
    passwordHash: 'stored-password-hash',
    totpSecretEncrypted: 'encrypted:secret-value',
    totpEnabled: true,
    lastTotpStep: null,
    recoveryCodesHash: ['hash:old-code'],
    role: 'owner',
    createdAt: NOW,
    updatedAt: NOW,
    lastLoginAt: null,
    ...overrides,
  };
}

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    id: SESSION_ID,
    userId: USER_ID,
    tokenHash: 'token-hash',
    csrfTokenHash: 'csrf-token-hash',
    twoFactorVerified: true,
    ip: META.ip,
    userAgent: META.userAgent,
    expiresAt: new Date('2027-01-25T12:00:00.000Z'),
    createdAt: NOW,
    lastSeenAt: NOW,
    stepUpUntil: null,
    revokedAt: null,
    ...overrides,
  };
}

function makeTokens(session: Partial<Session> = {}): SessionTokens {
  return { token: 'raw-token', csrfToken: 'raw-csrf', session: makeSession(session) };
}

function makeAuth(user: Partial<User> = {}, session: Partial<Session> = {}): AuthContext {
  return { user: makeUser(user), session: makeSession(session) };
}

class FakeQuery implements PromiseLike<unknown> {
  constructor(
    private readonly result: unknown,
    private readonly writes: Array<{ op: 'values' | 'set'; payload: unknown }>,
  ) {}
  from(): this {
    return this;
  }
  where(): this {
    return this;
  }
  limit(): this {
    return this;
  }
  for(): this {
    return this;
  }
  values(payload: unknown): this {
    this.writes.push({ op: 'values', payload });
    return this;
  }
  set(payload: unknown): this {
    this.writes.push({ op: 'set', payload });
    return this;
  }
  returning(): Promise<unknown> {
    return Promise.resolve(this.result);
  }
  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.result).then(onfulfilled, onrejected);
  }
}

function createService(results: unknown[] = []) {
  const queue = [...results];
  const writes: Array<{ op: 'values' | 'set'; payload: unknown }> = [];
  const next = (kind: string) => {
    if (queue.length === 0) throw new Error(`No fake db result queued for ${kind}`);
    return new FakeQuery(queue.shift(), writes);
  };
  const db = {
    select: vi.fn(() => next('select')),
    insert: vi.fn(() => next('insert')),
    update: vi.fn(() => next('update')),
    delete: vi.fn(() => next('delete')),
    execute: vi.fn(() => next('execute')),
    transaction: vi.fn(async <T>(callback: (tx: unknown) => Promise<T>): Promise<T> =>
      callback(db),
    ),
  };
  const crypto = {
    assertConfigured: vi.fn(),
    sha256: vi.fn((value: string) => `sha:${value}`),
    safeEqual: vi.fn((left: string, right: string) => left === right),
    verifyPassword: vi.fn(async (_hash: string | null | undefined, _password: string) => false),
    hashPassword: vi.fn(async (_password: string) => 'hashed-password'),
    generateRecoveryCodes: vi.fn(() => ['recovery-code-1', 'recovery-code-2']),
    hashRecoveryCode: vi.fn((code: string) => `hash:${code}`),
    encryptSecret: vi.fn((secret: string) => `encrypted:${secret}`),
    decryptSecret: vi.fn((payload: string) => payload.replace('encrypted:', '')),
  };
  const totp = {
    generateSecret: vi.fn(() => 'totp-secret'),
    uri: vi.fn(() => 'otpauth://uri'),
    qrDataUrl: vi.fn(async () => 'data:image/png;base64,qr'),
    verify: vi.fn(async (_code: string, _secret: string): Promise<TotpVerification> => ({
      valid: false,
    })),
  };
  const sessions = {
    create: vi.fn(async (): Promise<SessionTokens> => makeTokens()),
    rotate: vi.fn(async (): Promise<SessionTokens> => makeTokens()),
    revoke: vi.fn(async () => undefined),
    revokeActive: vi.fn(async () => true),
    revokePendingOthers: vi.fn(async () => undefined),
    revokeOthers: vi.fn(async () => undefined),
    revokeAll: vi.fn(async () => undefined),
    list: vi.fn(async (): Promise<Session[]> => []),
  };
  const throttle = {
    assertNotBlocked: vi.fn(async (_key: string, _meta?: unknown) => undefined),
    hit: vi.fn(async (_key: string, _options: unknown, _meta?: unknown) => undefined),
    reset: vi.fn(async (_key: string) => undefined),
  };
  const audit = { log: vi.fn(async (_input: unknown, _options?: unknown) => undefined) };
  const accountingBootstrap = { ensureDefaults: vi.fn(async () => undefined) };
  const service = new AuthService(
    db as never,
    crypto as never,
    totp as never,
    sessions as never,
    throttle as never,
    audit as never,
    accountingBootstrap as never,
  );
  return {
    service,
    db,
    writes,
    crypto,
    totp,
    sessions,
    throttle,
    audit,
    accountingBootstrap,
  };
}

async function expectError(
  promise: Promise<unknown>,
  status: number,
  code: string,
): Promise<HttpException> {
  const error = await promise.then(
    () => {
      throw new Error('Expected request to reject');
    },
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(HttpException);
  expect((error as HttpException).getStatus()).toBe(status);
  expect((error as HttpException).getResponse()).toMatchObject({ code });
  return error as HttpException;
}

afterEach(() => {
  env.SETUP_TOKEN = ORIGINAL_SETUP_TOKEN;
  vi.useRealTimers();
});

describe('AuthService recovery and sessions characterization', () => {
  it('verifies recovery codes: consumes a code and throttles invalid attempts', async () => {
    const tokens = makeTokens();
    const success = createService([[makeUser()], undefined]);
    success.sessions.rotate.mockResolvedValue(tokens);
    await expect(
      success.service.verifyRecovery(
        makeAuth({}, { twoFactorVerified: false }),
        { code: 'old-code' },
        REQUEST,
      ),
    ).resolves.toMatchObject({ data: { user: { id: USER_ID } }, tokens });
    expect(success.writes[0]?.payload).toMatchObject({ recoveryCodesHash: [] });
    expect(success.sessions.revokePendingOthers).toHaveBeenCalledWith(
      USER_ID,
      tokens.session.id,
      expect.anything(),
    );
    expect(success.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.recovery_code_used' }),
      { executor: expect.anything(), strict: true },
    );

    const invalid = createService([[makeUser()]]);
    await expectError(
      invalid.service.verifyRecovery(
        makeAuth({}, { twoFactorVerified: false }),
        { code: 'wrong-code' },
        REQUEST,
      ),
      401,
      'RECOVERY_CODE_INVALID',
    );
    expect(invalid.throttle.hit).toHaveBeenCalledWith(`2fa:${USER_ID}`, WINDOWS.twoFactor, META);
    expect(invalid.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.recovery_verify_failed' }),
    );
  });

  it('logs out, lists and revokes sessions with strict audit and ownership checks', async () => {
    const logout = createService();
    await logout.service.logout(makeAuth(), REQUEST);
    expect(logout.sessions.revoke).toHaveBeenCalledWith(SESSION_ID, expect.anything());
    expect(logout.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.logout',
        entityType: 'session',
        entityId: SESSION_ID,
      }),
      { executor: expect.anything(), strict: true },
    );

    const older = makeSession({
      id: OTHER_SESSION_ID,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      lastSeenAt: null,
      expiresAt: new Date('2026-12-31T00:00:00.000Z'),
    });
    const list = createService();
    list.sessions.list.mockResolvedValue([makeSession(), older]);
    await expect(list.service.listSessions(makeAuth())).resolves.toEqual({
      sessions: [
        {
          id: SESSION_ID,
          ip: META.ip,
          userAgent: META.userAgent,
          createdAt: NOW.toISOString(),
          lastSeenAt: NOW.toISOString(),
          expiresAt: '2027-01-25T12:00:00.000Z',
          current: true,
        },
        {
          id: OTHER_SESSION_ID,
          ip: META.ip,
          userAgent: META.userAgent,
          createdAt: '2026-12-01T00:00:00.000Z',
          lastSeenAt: null,
          expiresAt: '2026-12-31T00:00:00.000Z',
          current: false,
        },
      ],
    });

    const revoke = createService([[{ id: OTHER_SESSION_ID }]]);
    await revoke.service.revokeSession(makeAuth(), OTHER_SESSION_ID, REQUEST);
    expect(revoke.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.session_revoked',
        entityType: 'session',
        entityId: OTHER_SESSION_ID,
      }),
      { executor: expect.anything(), strict: true },
    );
    const missing = createService([[]]);
    await expectError(
      missing.service.revokeSession(makeAuth(), OTHER_SESSION_ID, REQUEST),
      404,
      'NOT_FOUND',
    );
    expect(missing.audit.log).not.toHaveBeenCalled();
  });

  it('enforces step-up preconditions, TOTP validation, replay protection and 5-minute window', async () => {
    const pending = createService();
    await expectError(
      pending.service.stepUp(
        makeAuth({}, { twoFactorVerified: false }),
        { code: '123456' },
        REQUEST,
      ),
      400,
      'TOTP_REQUIRED',
    );
    await expectError(
      pending.service.stepUp(makeAuth({ totpSecretEncrypted: null }), { code: '123456' }, REQUEST),
      400,
      'TOTP_NOT_CONFIGURED',
    );

    const invalid = createService();
    await expectError(
      invalid.service.stepUp(makeAuth(), { code: '000000' }, REQUEST),
      401,
      'TOTP_INVALID',
    );
    expect(invalid.throttle.hit).toHaveBeenCalledWith(`2fa:${USER_ID}`, WINDOWS.twoFactor, META);
    expect(invalid.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.step_up_failed' }),
    );

    const replay = createService([[]]);
    replay.totp.verify.mockResolvedValue({ valid: true, step: 12 });
    await expectError(
      replay.service.stepUp(makeAuth(), { code: '123456' }, REQUEST),
      401,
      'TOTP_REPLAY',
    );
    expect(replay.writes).toEqual([{ op: 'set', payload: { lastTotpStep: 12 } }]);
    expect(replay.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.totp_replay_rejected', after: { flow: 'step_up' } }),
    );

    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const success = createService([[{ id: USER_ID }], undefined]);
    success.totp.verify.mockResolvedValue({ valid: true, step: 12 });
    await expect(success.service.stepUp(makeAuth(), { code: '123456' }, REQUEST)).resolves.toEqual({
      stepUpUntil: '2026-12-26T12:05:00.000Z',
    });
    expect(success.writes[1]?.payload).toEqual({
      stepUpUntil: new Date('2026-12-26T12:05:00.000Z'),
    });
    expect(success.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.step_up_succeeded',
        entityType: 'session',
        entityId: SESSION_ID,
        after: { stepUpUntil: '2026-12-26T12:05:00.000Z' },
      }),
      { executor: expect.anything(), strict: true },
    );
  });

  it('changes password: verifies current password, revokes sessions and resets throttles', async () => {
    const invalid = createService();
    invalid.crypto.verifyPassword.mockResolvedValue(false);
    await expectError(
      invalid.service.changePassword(
        makeAuth(),
        { currentPassword: 'wrong', newPassword: 'new-password-123' },
        REQUEST,
      ),
      401,
      'INVALID_PASSWORD',
    );
    expect(invalid.throttle.hit).toHaveBeenCalledWith(
      `password:${USER_ID}`,
      WINDOWS.password,
      META,
    );
    expect(invalid.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.password_change_failed' }),
    );

    const rotated = makeTokens();
    const success = createService([undefined]);
    success.crypto.verifyPassword.mockResolvedValue(true);
    success.sessions.create.mockResolvedValue(rotated);
    await expect(
      success.service.changePassword(
        makeAuth(),
        { currentPassword: 'correct', newPassword: 'new-password-123' },
        REQUEST,
      ),
    ).resolves.toBe(rotated);
    expect(success.crypto.hashPassword).toHaveBeenCalledWith('new-password-123');
    expect(success.sessions.revokeActive).toHaveBeenCalledWith(SESSION_ID, expect.anything());
    expect(success.writes[0]?.payload).toMatchObject({ passwordHash: 'hashed-password' });
    expect(success.sessions.revokeOthers).toHaveBeenCalledWith(
      USER_ID,
      SESSION_ID,
      expect.anything(),
    );
    expect(success.sessions.create).toHaveBeenCalledWith(
      USER_ID,
      { twoFactorVerified: true, ...META },
      expect.anything(),
    );
    expect(success.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.password_changed' }),
      { executor: expect.anything(), strict: true },
    );
    for (const key of [
      `password:${USER_ID}`,
      `2fa:${USER_ID}`,
      'login:203.0.113.10:sha:owner@example.com',
      'login-ip:203.0.113.10',
    ]) {
      expect(success.throttle.reset).toHaveBeenCalledWith(key);
    }
  });

  it('resets password with a recovery code: new codes, revoke all sessions, strict audit', async () => {
    const invalid = createService([[makeUser()]]);
    await expectError(
      invalid.service.resetPassword(
        { email: 'Owner@Example.com', recoveryCode: 'wrong-code', newPassword: 'new-password-123' },
        REQUEST,
      ),
      401,
      'RECOVERY_CODE_INVALID',
    );
    const emailHash = 'sha:owner@example.com';
    expect(invalid.throttle.hit).toHaveBeenCalledWith(
      `reset:203.0.113.10:${emailHash}`,
      WINDOWS.password,
      META,
    );
    expect(invalid.throttle.hit).toHaveBeenCalledWith(
      'reset-ip:203.0.113.10',
      WINDOWS.password,
      META,
    );
    expect(invalid.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.password_reset_failed',
        entityId: 'owner@example.com',
      }),
    );

    const success = createService([[makeUser()], undefined]);
    await expect(
      success.service.resetPassword(
        { email: 'Owner@Example.com', recoveryCode: 'old-code', newPassword: 'new-password-123' },
        REQUEST,
      ),
    ).resolves.toEqual({ recoveryCodes: ['recovery-code-1', 'recovery-code-2'] });
    expect(success.writes[0]?.payload).toMatchObject({
      passwordHash: 'hashed-password',
      recoveryCodesHash: ['hash:recovery-code-1', 'hash:recovery-code-2'],
    });
    expect(success.sessions.revokeAll).toHaveBeenCalledWith(USER_ID, expect.anything());
    expect(success.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.password_reset', entityType: 'user' }),
      { executor: expect.anything(), strict: true },
    );
    for (const key of [
      `reset:203.0.113.10:${emailHash}`,
      'reset-ip:203.0.113.10',
      `2fa:${USER_ID}`,
      `password:${USER_ID}`,
      `recovery-codes:${USER_ID}`,
      `login:203.0.113.10:${emailHash}`,
      'login-ip:203.0.113.10',
    ]) {
      expect(success.throttle.reset).toHaveBeenCalledWith(key);
    }
  });

  it('regenerates recovery codes only after password verification with strict audit', async () => {
    const invalid = createService();
    invalid.crypto.verifyPassword.mockResolvedValue(false);
    await expectError(
      invalid.service.regenerateRecoveryCodes(makeAuth(), { password: 'wrong' }, REQUEST),
      401,
      'INVALID_PASSWORD',
    );
    expect(invalid.throttle.hit).toHaveBeenCalledWith(
      `recovery-codes:${USER_ID}`,
      WINDOWS.password,
      META,
    );
    expect(invalid.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.recovery_codes_regeneration_failed' }),
    );

    const success = createService([undefined]);
    success.crypto.verifyPassword.mockResolvedValue(true);
    await expect(
      success.service.regenerateRecoveryCodes(makeAuth(), { password: 'correct' }, REQUEST),
    ).resolves.toEqual({ recoveryCodes: ['recovery-code-1', 'recovery-code-2'] });
    expect(success.writes[0]?.payload).toMatchObject({
      recoveryCodesHash: ['hash:recovery-code-1', 'hash:recovery-code-2'],
    });
    expect(success.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.recovery_codes_regenerated' }),
      { executor: expect.anything(), strict: true },
    );
    expect(success.throttle.reset).toHaveBeenCalledWith(`recovery-codes:${USER_ID}`);
  });
});
