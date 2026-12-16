import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type {
  ReportsQuery,
  ReportsResponse,
  StatisticsQuery,
  StatisticsResponse,
} from '@nexter/contracts';
import { reportsQuerySchema, statisticsQuerySchema } from '@nexter/contracts';
import { ZodValidationPipe } from '../../shared/validation/zod-validation.pipe';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth.types';
import { ReportsService } from './reports.service';
import { StatisticsService } from './statistics.service';

@ApiTags('accounting')
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly statistics: StatisticsService,
  ) {}

  @Get('statistics')
  cryptoStatistics(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(statisticsQuerySchema)) query: StatisticsQuery,
  ): Promise<StatisticsResponse> {
    return this.statistics.statistics(auth.user.id, query.preset);
  }

  @Get()
  report(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(reportsQuerySchema)) query: ReportsQuery,
  ): Promise<ReportsResponse> {
    return this.reports.report(auth.user.id, query);
  }
}
