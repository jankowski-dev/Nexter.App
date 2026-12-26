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

describe('AuthService characterization', () => {
  it('keeps the public method surface', () => {
    const methods = [
      'status',
      'setup',
      'login',
      'setupTotp',
      'enableTotp',
      'verifyTotp',
      'verifyRecovery',
      'logout',
      'me',
      'listSessions',
      'revokeSession',
      'stepUp',
      'changePassword',
      'resetPassword',
      'regenerateRecoveryCodes',
    ];
    for (const method of methods) {
      expect(typeof AuthService.prototype[method as keyof AuthService]).toBe('function');
    }
  });

  it('reports status and computes me flags', async () => {
    const { service } = createService([[{ count: 0 }], [{ count: 1 }]]);
    await expect(service.status()).resolves.toEqual({ initialized: false });
    await expect(service.status()).resolves.toEqual({ initialized: true });
    expect(service.me(makeAuth({ totpEnabled: true }, { twoFactorVerified: false }))).toEqual({
      user: { id: USER_ID, email: 'owner@example.com', role: 'owner', totpEnabled: true },
      requires2fa: true,
      requires2faSetup: false,
    });
    expect(service.me(makeAuth({ totpEnabled: true }))).toMatchObject({ requires2fa: false });
    expect(service.me(makeAuth({ totpEnabled: false }))).toMatchObject({
      requires2fa: false,
      requires2faSetup: true,
    });
  });

  it('rejects setup when disabled or the token is invalid, auditing failures', async () => {
    env.SETUP_TOKEN = undefined;
    const disabled = createService();
    await expectError(
      disabled.service.setup(
        { setupToken: 'token', email: 'owner@example.com', password: 'strong-password' },
        REQUEST,
      ),
      503,
      'SETUP_DISABLED',
    );
    expect(disabled.throttle.hit).not.toHaveBeenCalled();
    expect(disabled.db.select).not.toHaveBeenCalled();

    env.SETUP_TOKEN = 'expected-setup-token';
    const invalid = createService();
    await expectError(
      invalid.service.setup(
        { setupToken: 'wrong-token', email: 'owner@example.com', password: 'strong-password' },
        REQUEST,
      ),
      401,
      'INVALID_SETUP_TOKEN',
    );
    expect(invalid.throttle.hit).toHaveBeenCalledWith(
      'setup:203.0.113.10',
      { max: 5, windowSeconds: 900, blockSeconds: 900 },
      META,
    );
    expect(invalid.audit.log).toHaveBeenCalledWith({
      action: 'auth.setup_failed',
      entityType: 'user',
      ip: META.ip,
      userAgent: META.userAgent,
    });
  });

  it('creates the singleton owner, defaults, pending session and strict audit on setup', async () => {
    env.SETUP_TOKEN = 'expected-setup-token';
    const owner = makeUser({ totpEnabled: false });
    const tokens = makeTokens({ twoFactorVerified: false });
    const { service, sessions, audit, accountingBootstrap, writes } = createService([
      undefined,
      [{ count: 0 }],
      [owner],
      undefined,
    ]);
    sessions.create.mockResolvedValue(tokens);

    const result = await service.setup(
      { setupToken: 'expected-setup-token', email: 'Owner@Example.com', password: 'password-123' },
      REQUEST,
    );

    expect(result).toEqual({
      data: {
        user: { id: USER_ID, email: 'owner@example.com', role: 'owner', totpEnabled: false },
        recoveryCodes: ['recovery-code-1', 'recovery-code-2'],
      },
      tokens,
    });
    expect(writes[0]?.payload).toMatchObject({
      email: 'owner@example.com',
      passwordHash: 'hashed-password',
      recoveryCodesHash: ['hash:recovery-code-1', 'hash:recovery-code-2'],
      role: 'owner',
      totpEnabled: false,
    });
    expect(writes[1]?.payload).toEqual({ userId: USER_ID });
    expect(accountingBootstrap.ensureDefaults).toHaveBeenCalledWith(
      USER_ID,
      expect.anything(),
      META,
      true,
    );
    expect(audit.log).toHaveBeenCalledWith(
      {
        userId: USER_ID,
        action: 'auth.setup_completed',
        entityType: 'user',
        entityId: USER_ID,
        ip: META.ip,
        userAgent: META.userAgent,
      },
      { executor: expect.anything(), strict: true },
    );
  });

  it('maps a setup unique violation to ALREADY_INITIALIZED', async () => {
    env.SETUP_TOKEN = 'expected-setup-token';
    const { service, db, audit } = createService();
    db.transaction.mockRejectedValueOnce({ code: '23505' });
    await expectError(
      service.setup(
        {
          setupToken: 'expected-setup-token',
          email: 'owner@example.com',
          password: 'password-123',
        },
        REQUEST,
      ),
      409,
      'ALREADY_INITIALIZED',
    );
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('throttles failed logins with email and IP keys, propagating limit errors', async () => {
    const { service, crypto, throttle, audit, db } = createService([[]]);
    crypto.verifyPassword.mockResolvedValue(false);
    await expectError(
      service.login({ email: 'Owner@Example.com', password: 'wrong-password' }, REQUEST),
      401,
      'INVALID_CREDENTIALS',
    );
    const emailKey = 'login:203.0.113.10:sha:owner@example.com';
    expect(db.select).toHaveBeenCalledTimes(1);
    expect(throttle.assertNotBlocked).toHaveBeenNthCalledWith(1, emailKey, META);
    expect(throttle.assertNotBlocked).toHaveBeenNthCalledWith(2, 'login-ip:203.0.113.10', META);
    expect(throttle.hit).toHaveBeenNthCalledWith(1, emailKey, WINDOWS.login, META);
    expect(throttle.hit).toHaveBeenNthCalledWith(2, 'login-ip:203.0.113.10', WINDOWS.login, META);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.login_failed',
        entityType: 'user',
        entityId: 'owner@example.com',
      }),
    );

    const limited = createService([[]]);
    limited.throttle.hit.mockRejectedValueOnce(new Error('rate limited'));
    await expect(
      limited.service.login({ email: 'owner@example.com', password: 'wrong' }, REQUEST),
    ).rejects.toThrow('rate limited');
    expect(limited.throttle.hit).toHaveBeenCalledTimes(2);
    expect(limited.audit.log).not.toHaveBeenCalled();

    const blocked = createService();
    blocked.throttle.assertNotBlocked.mockRejectedValueOnce(new Error('blocked'));
    await expect(
      blocked.service.login({ email: 'owner@example.com', password: 'password' }, REQUEST),
    ).rejects.toThrow('blocked');
    expect(blocked.db.select).not.toHaveBeenCalled();
    expect(blocked.crypto.verifyPassword).not.toHaveBeenCalled();
  });

  it('logs in with a pending session and strict audit', async () => {
    const owner = makeUser({ totpEnabled: true });
    const tokens = makeTokens({ twoFactorVerified: false });
    const { service, crypto, sessions, throttle, audit } = createService([[owner]]);
    crypto.verifyPassword.mockResolvedValue(true);
    sessions.create.mockResolvedValue(tokens);

    const result = await service.login(
      { email: 'Owner@Example.com', password: 'correct-password' },
      REQUEST,
    );

    expect(result).toEqual({
      data: {
        user: { id: USER_ID, email: owner.email, role: owner.role, totpEnabled: true },
        requires2fa: true,
        requires2faSetup: false,
      },
      tokens,
    });
    expect(crypto.verifyPassword).toHaveBeenCalledWith(owner.passwordHash, 'correct-password');
    expect(sessions.create).toHaveBeenCalledWith(
      USER_ID,
      { twoFactorVerified: false, ...META },
      expect.anything(),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.login_password_ok', entityId: USER_ID }),
      { executor: expect.anything(), strict: true },
    );
    expect(throttle.hit).not.toHaveBeenCalled();
    expect(throttle.reset).not.toHaveBeenCalled();
  });

  it('starts TOTP setup by encrypting a fresh secret and auditing strictly', async () => {
    const enabled = createService();
    await expectError(
      enabled.service.setupTotp(makeAuth({ totpEnabled: true }), REQUEST),
      409,
      'TOTP_ALREADY_ENABLED',
    );

    const reuse = createService();
    await expect(
      reuse.service.setupTotp(makeAuth({ totpEnabled: false }), REQUEST),
    ).resolves.toEqual({
      secret: 'secret-value',
      otpauthUrl: 'otpauth://uri',
      qrDataUrl: 'data:image/png;base64,qr',
    });
    expect(reuse.db.transaction).not.toHaveBeenCalled();

    const fresh = createService([undefined]);
    await expect(
      fresh.service.setupTotp(makeAuth({ totpEnabled: false, totpSecretEncrypted: null }), REQUEST),
    ).resolves.toMatchObject({ secret: 'totp-secret' });
    expect(fresh.writes[0]?.payload).toMatchObject({
      totpSecretEncrypted: 'encrypted:totp-secret',
    });
    expect(fresh.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.totp_setup_started', entityId: USER_ID }),
      { executor: expect.anything(), strict: true },
    );
  });

  it('enables TOTP after consuming the step and rejects replay without rotating', async () => {
    const updated = makeUser({ totpEnabled: true });
    const tokens = makeTokens();
    const { service, totp, sessions, throttle, audit, writes } = createService([
      [{ id: USER_ID }],
      [updated],
    ]);
    totp.verify.mockResolvedValue({ valid: true, step: 5 });
    sessions.rotate.mockResolvedValue(tokens);
    const result = await service.enableTotp(
      makeAuth({ totpEnabled: false }),
      { code: '123456' },
      REQUEST,
    );
    expect(result).toEqual({
      data: { user: { id: USER_ID, email: updated.email, role: 'owner', totpEnabled: true } },
      tokens,
    });
    expect(writes[0]?.payload).toEqual({ lastTotpStep: 5 });
    expect(throttle.reset).toHaveBeenCalledWith(`2fa:${USER_ID}`);
    expect(sessions.rotate).toHaveBeenCalledWith(
      expect.objectContaining({ id: SESSION_ID }),
      { twoFactorVerified: true, ...META },
      expect.anything(),
    );
    expect(sessions.revokePendingOthers).toHaveBeenCalledWith(
      USER_ID,
      tokens.session.id,
      expect.anything(),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.totp_enabled', entityType: 'user' }),
      { executor: expect.anything(), strict: true },
    );

    const replay = createService([[]]);
    replay.totp.verify.mockResolvedValue({ valid: true, step: 5 });
    await expectError(
      replay.service.enableTotp(makeAuth({ totpEnabled: false }), { code: '123456' }, REQUEST),
      401,
      'TOTP_REPLAY',
    );
    expect(replay.sessions.rotate).not.toHaveBeenCalled();
    expect(replay.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.totp_replay_rejected', after: { flow: 'enable' } }),
    );
  });

  it('verifies login TOTP: short-circuit, invalid throttling, success and replay', async () => {
    const verified = createService();
    await expect(
      verified.service.verifyTotp(
        makeAuth({}, { twoFactorVerified: true }),
        { code: '123456' },
        REQUEST,
      ),
    ).resolves.toMatchObject({ data: { user: { id: USER_ID } } });
    expect(verified.throttle.assertNotBlocked).not.toHaveBeenCalled();

    const invalid = createService();
    await expectError(
      invalid.service.verifyTotp(
        makeAuth({}, { twoFactorVerified: false }),
        { code: '000000' },
        REQUEST,
      ),
      401,
      'TOTP_INVALID',
    );
    expect(invalid.throttle.hit).toHaveBeenCalledWith(`2fa:${USER_ID}`, WINDOWS.twoFactor, META);
    expect(invalid.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.totp_verify_failed' }),
    );

    const rotated = makeTokens();
    const success = createService([[{ id: USER_ID }], undefined]);
    success.totp.verify.mockResolvedValue({ valid: true, step: 9 });
    success.sessions.rotate.mockResolvedValue(rotated);
    await expect(
      success.service.verifyTotp(
        makeAuth({}, { twoFactorVerified: false }),
        { code: '123456' },
        REQUEST,
      ),
    ).resolves.toMatchObject({ data: { user: { id: USER_ID } }, tokens: rotated });
    expect(success.sessions.revokePendingOthers).toHaveBeenCalledWith(
      USER_ID,
      rotated.session.id,
      expect.anything(),
    );
    expect(success.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.totp_verified' }),
      { executor: expect.anything(), strict: true },
    );

    const replay = createService([[]]);
    replay.totp.verify.mockResolvedValue({ valid: true, step: 9 });
    await expectError(
      replay.service.verifyTotp(
        makeAuth({}, { twoFactorVerified: false }),
        { code: '123456' },
        REQUEST,
      ),
      401,
      'TOTP_REPLAY',
    );
    expect(replay.sessions.rotate).not.toHaveBeenCalled();
    expect(replay.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.totp_replay_rejected', after: { flow: 'login' } }),
    );
  });
});
