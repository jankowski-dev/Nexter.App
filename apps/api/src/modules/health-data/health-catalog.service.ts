import { Injectable } from '@nestjs/common';
import {
  HEALTH_HABIT_COLORS,
  HEALTH_HABIT_ICONS,
  HEALTH_WEEKDAY_KEYS,
  type HealthCatalog,
} from '@nexter/contracts';
import {
  HEALTH_MEAL_SLOTS,
  HEALTH_RECIPES,
  HEALTH_WEEKLY_PATTERN,
  HEALTH_WORKOUT_PRESETS,
} from './health-content';

@Injectable()
export class HealthCatalogService {
  get(): HealthCatalog {
    return {
      mealSlots: HEALTH_MEAL_SLOTS,
      recipes: HEALTH_RECIPES,
      workoutPresets: HEALTH_WORKOUT_PRESETS,
      weeklyPattern: HEALTH_WEEKLY_PATTERN,
      habitIcons: [...HEALTH_HABIT_ICONS],
      habitColors: [...HEALTH_HABIT_COLORS],
      weekdayKeys: [...HEALTH_WEEKDAY_KEYS],
    };
  }

  recipes() {
    return HEALTH_RECIPES;
  }

  workoutPresets() {
    return HEALTH_WORKOUT_PRESETS;
  }

  weeklyPattern() {
    return HEALTH_WEEKLY_PATTERN;
  }
}
