import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type {
  HealthCatalog,
  HealthHabit,
  HealthHabitCreateRequest,
  HealthHabitListQuery,
  HealthHabitLogSetRequest,
  HealthHabitUpdateRequest,
  HealthHabitsResponse,
  HealthMeasurement,
  HealthMeasurementListQuery,
  HealthMeasurementUpdateRequest,
  HealthMeasurementUpsertRequest,
  HealthMeasurementsResponse,
  HealthMealPlanDay,
  HealthMealSlotPatchRequest,
  HealthProfile,
  HealthProfileUpdateRequest,
  HealthStatistics,
  HealthStatisticsQuery,
  HealthWorkoutDay,
  HealthWorkoutDaysQuery,
  HealthWorkoutDaysResponse,
  HealthWorkoutItemToggleRequest,
  HealthWorkoutPresetRequest,
  HealthWorkoutStatusRequest,
} from '@nexter/contracts';
import {
  healthHabitCreateRequestSchema,
  healthHabitListQuerySchema,
  healthHabitLogSetRequestSchema,
  healthHabitUpdateRequestSchema,
  healthMeasurementListQuerySchema,
  healthMeasurementUpdateRequestSchema,
  healthMeasurementUpsertRequestSchema,
  healthMealSlotPatchRequestSchema,
  healthProfileUpdateRequestSchema,
  healthStatisticsQuerySchema,
  healthWorkoutDaysQuerySchema,
  healthWorkoutItemToggleRequestSchema,
  healthWorkoutPresetRequestSchema,
  healthWorkoutStatusRequestSchema,
} from '@nexter/contracts';
import type { FastifyRequest } from 'fastify';
import { ZodValidationPipe } from '../../shared/validation/zod-validation.pipe';
import { CurrentAuth } from '../auth/current-auth.decorator';
import type { AuthContext } from '../auth/auth.types';
import { HealthCatalogService } from './health-catalog.service';
import { HealthEnabledGuard } from './health-enabled.guard';
import { HealthHabitsService } from './health-habits.service';
import { HealthMeasurementsService } from './health-measurements.service';
import { HealthNutritionService } from './health-nutrition.service';
import { HealthProfileService } from './health-profile.service';
import { HealthStatisticsService } from './health-statistics.service';
import { HealthWorkoutsService } from './health-workouts.service';

function meta(request: FastifyRequest) {
  return { ip: request.ip, userAgent: request.headers['user-agent'] };
}

@ApiTags('health-data')
@Controller('health')
@UseGuards(HealthEnabledGuard)
export class HealthDataController {
  constructor(
    private readonly catalog: HealthCatalogService,
    private readonly profile: HealthProfileService,
    private readonly habits: HealthHabitsService,
    private readonly measurements: HealthMeasurementsService,
    private readonly nutrition: HealthNutritionService,
    private readonly workouts: HealthWorkoutsService,
    private readonly statistics: HealthStatisticsService,
  ) {}

  @Get('catalog')
  getCatalog(): HealthCatalog {
    return this.catalog.get();
  }

  @Get('profile')
  getProfile(@CurrentAuth() auth: AuthContext): Promise<HealthProfile> {
    return this.profile.get(auth.user.id);
  }

  @Patch('profile')
  updateProfile(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(healthProfileUpdateRequestSchema))
    body: HealthProfileUpdateRequest,
    @Req() request: FastifyRequest,
  ): Promise<HealthProfile> {
    return this.profile.update(auth.user.id, body, meta(request));
  }

  @Get('habits')
  listHabits(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(healthHabitListQuerySchema)) query: HealthHabitListQuery,
  ): Promise<HealthHabitsResponse> {
    return this.habits.list(auth.user.id, query);
  }

  @Post('habits')
  createHabit(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(healthHabitCreateRequestSchema)) body: HealthHabitCreateRequest,
    @Req() request: FastifyRequest,
  ): Promise<HealthHabit> {
    return this.habits.create(auth.user.id, body, meta(request));
  }

  @Patch('habits/:id')
  updateHabit(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(healthHabitUpdateRequestSchema)) body: HealthHabitUpdateRequest,
    @Req() request: FastifyRequest,
  ): Promise<HealthHabit> {
    return this.habits.update(auth.user.id, id, body, meta(request));
  }

  @Put('habits/:id/logs/:date')
  setHabitLog(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('date') date: string,
    @Body(new ZodValidationPipe(healthHabitLogSetRequestSchema)) body: HealthHabitLogSetRequest,
    @Req() request: FastifyRequest,
  ): Promise<HealthHabit> {
    return this.habits.setLog(auth.user.id, id, date, body, meta(request));
  }

  @Get('measurements')
  listMeasurements(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(healthMeasurementListQuerySchema))
    query: HealthMeasurementListQuery,
  ): Promise<HealthMeasurementsResponse> {
    return this.measurements.list(auth.user.id, query);
  }

  @Put('measurements/:date')
  upsertMeasurement(
    @CurrentAuth() auth: AuthContext,
    @Param('date') date: string,
    @Body(new ZodValidationPipe(healthMeasurementUpsertRequestSchema))
    body: HealthMeasurementUpsertRequest,
    @Req() request: FastifyRequest,
  ): Promise<HealthMeasurement> {
    return this.measurements.upsert(auth.user.id, date, body, meta(request));
  }

  @Patch('measurements/:date')
  updateMeasurement(
    @CurrentAuth() auth: AuthContext,
    @Param('date') date: string,
    @Body(new ZodValidationPipe(healthMeasurementUpdateRequestSchema))
    body: HealthMeasurementUpdateRequest,
    @Req() request: FastifyRequest,
  ): Promise<HealthMeasurement> {
    return this.measurements.update(auth.user.id, date, body, meta(request));
  }

  @Get('nutrition/days/:date')
  getMealPlanDay(
    @CurrentAuth() auth: AuthContext,
    @Param('date') date: string,
  ): Promise<HealthMealPlanDay> {
    return this.nutrition.getDay(auth.user.id, date);
  }

  @Post('nutrition/days/:date/reroll')
  @HttpCode(HttpStatus.OK)
  rerollMealPlanDay(
    @CurrentAuth() auth: AuthContext,
    @Param('date') date: string,
    @Req() request: FastifyRequest,
  ): Promise<HealthMealPlanDay> {
    return this.nutrition.rerollDay(auth.user.id, date, meta(request));
  }

  @Post('nutrition/days/:date/slots/:slot/reroll')
  @HttpCode(HttpStatus.OK)
  rerollMealSlot(
    @CurrentAuth() auth: AuthContext,
    @Param('date') date: string,
    @Param('slot') slot: string,
    @Req() request: FastifyRequest,
  ): Promise<HealthMealPlanDay> {
    return this.nutrition.rerollSlot(auth.user.id, date, slot, meta(request));
  }

  @Patch('nutrition/days/:date/slots/:slot')
  patchMealSlot(
    @CurrentAuth() auth: AuthContext,
    @Param('date') date: string,
    @Param('slot') slot: string,
    @Body(new ZodValidationPipe(healthMealSlotPatchRequestSchema))
    body: HealthMealSlotPatchRequest,
    @Req() request: FastifyRequest,
  ): Promise<HealthMealPlanDay> {
    return this.nutrition.patchSlot(auth.user.id, date, slot, body, meta(request));
  }

  @Get('workouts/days')
  listWorkoutDays(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(healthWorkoutDaysQuerySchema)) query: HealthWorkoutDaysQuery,
  ): Promise<HealthWorkoutDaysResponse> {
    return this.workouts.listDays(auth.user.id, query);
  }

  @Get('workouts/days/:date')
  getWorkoutDay(
    @CurrentAuth() auth: AuthContext,
    @Param('date') date: string,
  ): Promise<HealthWorkoutDay> {
    return this.workouts.getDay(auth.user.id, date);
  }

  @Post('workouts/days/:date/reroll')
  @HttpCode(HttpStatus.OK)
  rerollWorkoutDay(
    @CurrentAuth() auth: AuthContext,
    @Param('date') date: string,
    @Req() request: FastifyRequest,
  ): Promise<HealthWorkoutDay> {
    return this.workouts.rerollDay(auth.user.id, date, meta(request));
  }

  @Put('workouts/days/:date/preset')
  setWorkoutPreset(
    @CurrentAuth() auth: AuthContext,
    @Param('date') date: string,
    @Body(new ZodValidationPipe(healthWorkoutPresetRequestSchema))
    body: HealthWorkoutPresetRequest,
    @Req() request: FastifyRequest,
  ): Promise<HealthWorkoutDay> {
    return this.workouts.setPreset(auth.user.id, date, body, meta(request));
  }

  @Patch('workouts/days/:date/status')
  setWorkoutStatus(
    @CurrentAuth() auth: AuthContext,
    @Param('date') date: string,
    @Body(new ZodValidationPipe(healthWorkoutStatusRequestSchema))
    body: HealthWorkoutStatusRequest,
    @Req() request: FastifyRequest,
  ): Promise<HealthWorkoutDay> {
    return this.workouts.setStatus(auth.user.id, date, body, meta(request));
  }

  @Patch('workouts/days/:date/items/:itemId')
  toggleWorkoutItem(
    @CurrentAuth() auth: AuthContext,
    @Param('date') date: string,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(healthWorkoutItemToggleRequestSchema))
    body: HealthWorkoutItemToggleRequest,
    @Req() request: FastifyRequest,
  ): Promise<HealthWorkoutDay> {
    return this.workouts.toggleItem(auth.user.id, date, itemId, body, meta(request));
  }

  @Get('statistics')
  getStatistics(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(healthStatisticsQuerySchema)) query: HealthStatisticsQuery,
  ): Promise<HealthStatistics> {
    return this.statistics.get(auth.user.id, query.period);
  }
}
