import { NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { HEALTH_VERSION } from './health-data.types';
import { HealthEnabledGuard } from './health-enabled.guard';
import { HealthStatusController } from './health-status.controller';

describe('HealthEnabledGuard', () => {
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

  it('keeps the status endpoint reachable in both flag states', () => {
    expect(new HealthStatusController(false).status()).toEqual({
      enabled: false,
      version: HEALTH_VERSION,
    });
    expect(new HealthStatusController(true).status()).toEqual({
      enabled: true,
      version: HEALTH_VERSION,
    });
  });
});
