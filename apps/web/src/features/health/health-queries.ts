import type { HealthPeriod } from '@nexter/contracts';

export const healthKeys = {
  status: ['health', 'status'] as const,
  catalog: ['health', 'catalog'] as const,
  profile: ['health', 'profile'] as const,
  nutritionDay: (date: string) => ['health', 'nutrition', date] as const,
  habits: ['health', 'habits'] as const,
  measurements: ['health', 'measurements'] as const,
  workoutDay: (date: string) => ['health', 'workout', date] as const,
  workoutWeek: (monday: string) => ['health', 'workout-week', monday] as const,
  statistics: (period: HealthPeriod) => ['health', 'statistics', period] as const,
  allStatistics: ['health', 'statistics'] as const,
};
