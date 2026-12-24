import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { HealthStatus } from '@nexter/contracts';
import { HEALTH_ENABLED, HEALTH_VERSION } from './health-data.types';

/** Reachable even when HEALTH_ENABLED=false (auth still applies globally). */
@ApiTags('health-data')
@Controller('health')
export class HealthStatusController {
  constructor(@Inject(HEALTH_ENABLED) private readonly enabled: boolean) {}

  @Get('status')
  status(): HealthStatus {
    return { enabled: this.enabled, version: HEALTH_VERSION };
  }
}
