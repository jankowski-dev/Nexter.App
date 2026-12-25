import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { HealthStatus } from '@nexter/contracts';
import type { Database } from '@nexter/db';
import { DB } from '../../shared/db/db.module';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth.types';
import { HEALTH_ENABLED, HEALTH_VERSION } from './health-data.types';
import { resolveOwnerToday } from './health-date';

/** Reachable even when HEALTH_ENABLED=false (auth still applies globally). */
@ApiTags('health-data')
@Controller('health')
export class HealthStatusController {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(HEALTH_ENABLED) private readonly enabled: boolean,
  ) {}

  @Get('status')
  async status(@CurrentAuth() auth: AuthContext): Promise<HealthStatus> {
    const { today, timezone } = await resolveOwnerToday(this.db, auth.user.id);
    return { enabled: this.enabled, version: HEALTH_VERSION, today, timezone };
  }
}
