import { apiFetch, apiPatch, apiPost, apiPut } from '@/lib/api';
import {
  healthCatalogSchema,
  healthHabitSchema,
  healthHabitsResponseSchema,
  healthMeasurementSchema,
  healthMeasurementsResponseSchema,
  healthMealPlanDaySchema,
  healthProfileSchema,
  healthStatisticsSchema,
  healthStatusSchema,
  healthWorkoutDaySchema,
  healthWorkoutDaysResponseSchema,
  type HealthCatalog,
  type HealthHabit,
  type HealthHabitCreateRequest,
  type HealthHabitLogSetRequest,
  type HealthHabitUpdateRequest,
  type HealthHabitsResponse,
  type HealthMeasurement,
  type HealthMeasurementUpdateRequest,
  type HealthMeasurementUpsertRequest,
  type HealthMeasurementsResponse,
  type HealthMealPlanDay,
  type HealthMealSlot,
  type HealthMealSlotPatchRequest,
  type HealthPeriod,
  type HealthProfile,
  type HealthProfileUpdateRequest,
  type HealthStatistics,
  type HealthStatus,
  type HealthWorkoutDay,
  type HealthWorkoutDaysResponse,
  type HealthWorkoutItemToggleRequest,
  type HealthWorkoutPresetRequest,
  type HealthWorkoutStatusRequest,
} from '@nexter/contracts';

const BASE = '/api/v1/health';

export function fetchHealthStatus(): Promise<HealthStatus> {
  return apiFetch(`${BASE}/status`, {}, healthStatusSchema);
}

export function fetchHealthCatalog(): Promise<HealthCatalog> {
  return apiFetch(`${BASE}/catalog`, {}, healthCatalogSchema);
}

export function fetchHealthProfile(): Promise<HealthProfile> {
  return apiFetch(`${BASE}/profile`, {}, healthProfileSchema);
}

export function updateHealthProfile(body: HealthProfileUpdateRequest): Promise<HealthProfile> {
  return apiPatch(`${BASE}/profile`, body, healthProfileSchema);
}

export function fetchHealthHabits(includeArchived = true): Promise<HealthHabitsResponse> {
  return apiFetch(
    `${BASE}/habits?includeArchived=${includeArchived ? 'true' : 'false'}`,
    {},
    healthHabitsResponseSchema,
  );
}

export function createHealthHabit(body: HealthHabitCreateRequest): Promise<HealthHabit> {
  return apiPost(`${BASE}/habits`, body, healthHabitSchema);
}

export function updateHealthHabit(
  id: string,
  body: HealthHabitUpdateRequest,
): Promise<HealthHabit> {
  return apiPatch(`${BASE}/habits/${encodeURIComponent(id)}`, body, healthHabitSchema);
}

export function setHealthHabitLog(
  id: string,
  date: string,
  body: HealthHabitLogSetRequest,
): Promise<HealthHabit> {
  return apiPut(
    `${BASE}/habits/${encodeURIComponent(id)}/logs/${encodeURIComponent(date)}`,
    body,
    healthHabitSchema,
  );
}

export function fetchHealthMeasurements(): Promise<HealthMeasurementsResponse> {
  return apiFetch(`${BASE}/measurements`, {}, healthMeasurementsResponseSchema);
}

export function upsertHealthMeasurement(
  date: string,
  body: HealthMeasurementUpsertRequest,
): Promise<HealthMeasurement> {
  return apiPut(`${BASE}/measurements/${encodeURIComponent(date)}`, body, healthMeasurementSchema);
}

export function updateHealthMeasurement(
  date: string,
  body: HealthMeasurementUpdateRequest,
): Promise<HealthMeasurement> {
  return apiPatch(
    `${BASE}/measurements/${encodeURIComponent(date)}`,
    body,
    healthMeasurementSchema,
  );
}

export function fetchHealthMealPlanDay(date: string): Promise<HealthMealPlanDay> {
  return apiFetch(
    `${BASE}/nutrition/days/${encodeURIComponent(date)}`,
    {},
    healthMealPlanDaySchema,
  );
}

export function rerollHealthMealPlanDay(date: string): Promise<HealthMealPlanDay> {
  return apiPost(
    `${BASE}/nutrition/days/${encodeURIComponent(date)}/reroll`,
    {},
    healthMealPlanDaySchema,
  );
}

export function rerollHealthMealSlot(
  date: string,
  slot: HealthMealSlot,
): Promise<HealthMealPlanDay> {
  return apiPost(
    `${BASE}/nutrition/days/${encodeURIComponent(date)}/slots/${encodeURIComponent(slot)}/reroll`,
    {},
    healthMealPlanDaySchema,
  );
}

export function patchHealthMealSlot(
  date: string,
  slot: HealthMealSlot,
  body: HealthMealSlotPatchRequest,
): Promise<HealthMealPlanDay> {
  return apiPatch(
    `${BASE}/nutrition/days/${encodeURIComponent(date)}/slots/${encodeURIComponent(slot)}`,
    body,
    healthMealPlanDaySchema,
  );
}

export function fetchHealthWorkoutDay(date: string): Promise<HealthWorkoutDay> {
  return apiFetch(`${BASE}/workouts/days/${encodeURIComponent(date)}`, {}, healthWorkoutDaySchema);
}

export function fetchHealthWorkoutDays(
  from: string,
  to: string,
): Promise<HealthWorkoutDaysResponse> {
  return apiFetch(
    `${BASE}/workouts/days?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    {},
    healthWorkoutDaysResponseSchema,
  );
}

export function rerollHealthWorkoutDay(date: string): Promise<HealthWorkoutDay> {
  return apiPost(
    `${BASE}/workouts/days/${encodeURIComponent(date)}/reroll`,
    {},
    healthWorkoutDaySchema,
  );
}

export function setHealthWorkoutPreset(
  date: string,
  body: HealthWorkoutPresetRequest,
): Promise<HealthWorkoutDay> {
  return apiPut(
    `${BASE}/workouts/days/${encodeURIComponent(date)}/preset`,
    body,
    healthWorkoutDaySchema,
  );
}

export function setHealthWorkoutStatus(
  date: string,
  body: HealthWorkoutStatusRequest,
): Promise<HealthWorkoutDay> {
  return apiPatch(
    `${BASE}/workouts/days/${encodeURIComponent(date)}/status`,
    body,
    healthWorkoutDaySchema,
  );
}

export function toggleHealthWorkoutItem(
  date: string,
  itemId: string,
  body: HealthWorkoutItemToggleRequest,
): Promise<HealthWorkoutDay> {
  return apiPatch(
    `${BASE}/workouts/days/${encodeURIComponent(date)}/items/${encodeURIComponent(itemId)}`,
    body,
    healthWorkoutDaySchema,
  );
}

export function fetchHealthStatistics(period: HealthPeriod): Promise<HealthStatistics> {
  return apiFetch(
    `${BASE}/statistics?period=${encodeURIComponent(period)}`,
    {},
    healthStatisticsSchema,
  );
}
