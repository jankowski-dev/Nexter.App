import {
  habitSchema,
  habitsResponseSchema,
  type Habit,
  type HabitCreateRequest,
  type HabitUpdateRequest,
  type HabitsResponse,
} from '@nexter/contracts';
import { apiFetch, apiPatch, apiPost, queryString } from './core';

export async function fetchHabits(includeArchived = false): Promise<HabitsResponse> {
  return apiFetch(`/api/v1/habits${queryString({ includeArchived })}`, {}, habitsResponseSchema);
}

export async function createHabit(body: HabitCreateRequest): Promise<Habit> {
  return apiPost('/api/v1/habits', body, habitSchema);
}

export async function updateHabit(id: string, body: HabitUpdateRequest): Promise<Habit> {
  return apiPatch(`/api/v1/habits/${id}`, body, habitSchema);
}
