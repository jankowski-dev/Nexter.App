import {
  HEALTH_MEAL_SLOTS,
  type HealthMealPlanEntry,
  type HealthMealSlot,
  type HealthMealStatus,
  type HealthRecipe,
} from '@nexter/contracts';
import { daysBetweenIso } from './health-date';
import { seededIndex } from './health-prng';

export interface MealPlanEntryLike {
  recipeId: string;
  status: HealthMealStatus;
}

export type MealPlanByDate = Record<string, Partial<Record<HealthMealSlot, MealPlanEntryLike>>>;

export function recipeSlotPool(
  recipes: readonly HealthRecipe[],
  slot: HealthMealSlot,
): HealthRecipe[] {
  return recipes.filter((recipe) => recipe.slot === slot);
}

function historyLastUsed(
  planByDate: MealPlanByDate,
  date: string,
  slot: HealthMealSlot,
): Record<string, string> {
  const last: Record<string, string> = {};
  Object.keys(planByDate).forEach((planDate) => {
    if (planDate >= date) return;
    const entry = planByDate[planDate]?.[slot];
    if (!entry?.recipeId) return;
    const previous = last[entry.recipeId];
    if (!previous || planDate > previous) last[entry.recipeId] = planDate;
  });
  return last;
}

/**
 * Deterministic recipe choice with a pool-aware cooldown and LRU fallback.
 * Mirrors the fixed Airy Signal Health generator: small pools (8 snacks) rotate
 * evenly instead of forcing long adjacent repeats.
 */
export function pickRecipe(options: {
  recipes: readonly HealthRecipe[];
  planByDate: MealPlanByDate;
  date: string;
  slot: HealthMealSlot;
  salt?: number;
  excludeId?: string;
}): HealthRecipe | null {
  const all = recipeSlotPool(options.recipes, options.slot);
  const count = all.length;
  if (!count) return null;

  const cooldown = Math.min(10, Math.max(0, count - 1));
  const lastUsed = historyLastUsed(options.planByDate, options.date, options.slot);
  const fresh = all.filter((recipe) => {
    if (recipe.id === options.excludeId) return false;
    const last = lastUsed[recipe.id];
    return !last || daysBetweenIso(last, options.date) > cooldown;
  });

  let pool = fresh;
  if (!pool.length) {
    const others = all.filter((recipe) => recipe.id !== options.excludeId);
    const base = others.length ? others : all;
    const stamp = (recipe: HealthRecipe) => lastUsed[recipe.id] || '';
    let oldest = stamp(base[0] as HealthRecipe);
    base.forEach((recipe) => {
      const value = stamp(recipe);
      if (value < oldest) oldest = value;
    });
    pool = base.filter((recipe) => stamp(recipe) === oldest);
  }

  const key = `${options.date}|${options.slot}|${options.salt || 0}|${pool.length}`;
  const selected = pool[seededIndex(key, pool.length)];
  return selected ?? null;
}

export function makeDefaultDay(options: {
  recipes: readonly HealthRecipe[];
  planByDate: MealPlanByDate;
  date: string;
  saltForSlot?: Partial<Record<HealthMealSlot, number>>;
}): Record<HealthMealSlot, MealPlanEntryLike> {
  const result = {} as Record<HealthMealSlot, MealPlanEntryLike>;
  HEALTH_MEAL_SLOTS.forEach((slot) => {
    const recipe = pickRecipe({
      recipes: options.recipes,
      planByDate: options.planByDate,
      date: options.date,
      slot,
      salt: options.saltForSlot?.[slot] ?? 0,
    });
    result[slot] = { recipeId: recipe ? recipe.id : '', status: 'planned' };
  });
  return result;
}

export function planDayEntries(
  day: Partial<Record<HealthMealSlot, MealPlanEntryLike>>,
): HealthMealPlanEntry[] {
  return HEALTH_MEAL_SLOTS.filter((slot) => day[slot]?.recipeId).map((slot) => ({
    slot,
    recipeId: (day[slot] as MealPlanEntryLike).recipeId,
    status: (day[slot] as MealPlanEntryLike).status || 'planned',
  }));
}
