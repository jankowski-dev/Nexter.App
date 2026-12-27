import { Module } from '@nestjs/common';
import { env } from '../../shared/config/env';
import { HealthCatalogService } from './health-catalog.service';
import { HealthDataController } from './health-data.controller';
import { HEALTH_ENABLED } from './health-data.types';
import { HealthEnabledGuard } from './health-enabled.guard';
import { HealthHabitsService } from './health-habits.service';
import { HealthMeasurementsService } from './health-measurements.service';
import { HealthNutritionService } from './health-nutrition.service';
import { HealthProfileService } from './health-profile.service';
import { HealthStatisticsService } from './health-statistics.service';
import { HealthStatusController } from './health-status.controller';
import { HealthWorkoutsService } from './health-workouts.service';

@Module({
  controllers: [HealthStatusController, HealthDataController],
  providers: [
    { provide: HEALTH_ENABLED, useValue: env.HEALTH_ENABLED },
    HealthEnabledGuard,
    HealthCatalogService,
    HealthProfileService,
    HealthHabitsService,
    HealthMeasurementsService,
    HealthNutritionService,
    HealthWorkoutsService,
    HealthStatisticsService,
  ],
})
export class HealthDataModule {}
