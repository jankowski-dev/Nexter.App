import { Inject, Injectable, NotFoundException, type CanActivate } from '@nestjs/common';
import { HEALTH_ENABLED } from './health-data.types';

/**
 * Hides the Health data API when HEALTH_ENABLED is off. The status endpoint
 * stays reachable so the owner can see that the section is disabled.
 */
@Injectable()
export class HealthEnabledGuard implements CanActivate {
  constructor(@Inject(HEALTH_ENABLED) private readonly enabled: boolean) {}

  canActivate(): boolean {
    if (!this.enabled) {
      throw new NotFoundException({
        code: 'HEALTH_DISABLED',
        message: 'Health section is disabled',
      });
    }
    return true;
  }
}
