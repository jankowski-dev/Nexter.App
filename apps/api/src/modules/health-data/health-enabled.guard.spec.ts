import { NotFoundException } from '@nestjs/common';
import type { Database } from '@nexter/db';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthContext } from '../auth/auth.types';
import { HEALTH_VERSION } from './health-data.types';
import { HealthEnabledGuard } from './health-enabled.guard';
import { HealthStatusController } from './health-status.controller';

function stubDb(timezone: string | null): Database {
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (timezone ? [{ timezone }] : []),
        }),
      }),
    }),
  } as unknown as Database;
}

function auth(userId = '11111111-1111-4111-8111-111111111111'): AuthContext {
  return { user: { id: userId } } as unknown as AuthContext;
}

describe('HealthEnabledGuard', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('allows the data API when HEALTH_ENABLED is true', () => {
    const guard = new HealthEnabledGuard(true);
    expect(guard.canActivate()).toBe(true);
  });

  it('hides the data API as 404 HEALTH_DISABLED when the flag is off', () => {
    const guard = new HealthEnabledGuard(false);
    let thrown: unknown;
    try {
      guard.canActivate();
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(NotFoundException);
    expect((thrown as NotFoundException).getResponse()).toEqual({
      code: 'HEALTH_DISABLED',
      message: 'Health section is disabled',
    });
  });

  it('keeps the status endpoint reachable in both flag states with owner-local today', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T23:30:00.000Z'));
    const db = stubDb('Pacific/Kiritimati');

    await expect(new HealthStatusController(db, false).status(auth())).resolves.toEqual({
      enabled: false,
      version: HEALTH_VERSION,
      today: '2026-12-26',
      timezone: 'Pacific/Kiritimati',
    });
    await expect(new HealthStatusController(db, true).status(auth())).resolves.toEqual({
      enabled: true,
      version: HEALTH_VERSION,
      today: '2026-12-26',
      timezone: 'Pacific/Kiritimati',
    });
  });

  it('falls back to the default owner timezone when no settings row exists', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T23:30:00.000Z'));

    await expect(new HealthStatusController(stubDb(null), true).status(auth())).resolves.toEqual({
      enabled: true,
      version: HEALTH_VERSION,
      today: '2026-12-26',
      timezone: 'Europe/Minsk',
    });
  });
});
