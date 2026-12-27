import type {
  HealthWorkoutFocus,
  HealthWorkoutPreset,
  HealthWorkoutStatus,
  HealthWeeklyPatternEntry,
} from '@nexter/contracts';
import { weekdayNumber } from './health-date';
import { seededIndex } from './health-prng';

export interface WorkoutStoredRow {
  date: string;
  presetId: string;
  status: HealthWorkoutStatus;
  isLight: boolean;
  itemsDone: Record<string, boolean>;
  salt: number;
}

export interface ResolvedWorkoutDay {
  date: string;
  presetId: string | null;
  preset: HealthWorkoutPreset | null;
  focus: HealthWorkoutFocus | null;
  isRest: boolean;
  isLight: boolean;
  status: HealthWorkoutStatus;
  itemsDone: Record<string, boolean>;
  salt: number;
}

export function patternFocusFor(
  weeklyPattern: readonly HealthWeeklyPatternEntry[],
  iso: string,
): HealthWorkoutFocus {
  const weekday = weekdayNumber(iso);
  const row = weeklyPattern.find((entry) => Number(entry.weekday) === weekday);
  return row ? row.focus : 'rest';
}

function recentPresets(
  historyByDate: Record<string, WorkoutStoredRow | undefined>,
  date: string,
  days = 4,
): Set<string> {
  const used = new Set<string>();
  for (let index = 1; index <= days; index += 1) {
    const entry = historyByDate[addDaysIso(date, -index)];
    if (entry?.presetId) used.add(entry.presetId);
  }
  return used;
}

function addDaysIso(iso: string, delta: number): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function pickPreset(options: {
  presets: readonly HealthWorkoutPreset[];
  historyByDate: Record<string, WorkoutStoredRow | undefined>;
  date: string;
  focus: HealthWorkoutFocus;
  salt?: number;
  excludeId?: string;
}): HealthWorkoutPreset | null {
  const all = options.presets;
  if (!all.length) return null;

  let candidates = all.filter((preset) => preset.focus === options.focus);
  if (!candidates.length && ['rest', 'mobility'].includes(options.focus)) {
    candidates = all.filter((preset) => ['rest', 'mobility'].includes(preset.focus));
  }
  if (!candidates.length) candidates = all.slice();

  const used = recentPresets(options.historyByDate, options.date, 4);
  let pool = candidates.filter((preset) => !used.has(preset.id) && preset.id !== options.excludeId);
  if (!pool.length) pool = candidates.filter((preset) => preset.id !== options.excludeId);
  if (!pool.length) pool = candidates;

  const key = `${options.date}|workout|${options.focus}|${options.salt || 0}|${pool.length}`;
  return pool[seededIndex(key, pool.length)] ?? null;
}

export function lightPreset(options: {
  presets: readonly HealthWorkoutPreset[];
  date: string;
  salt?: number;
  excludeId?: string;
}): HealthWorkoutPreset | null {
  const lights = options.presets.filter((preset) => ['rest', 'mobility'].includes(preset.focus));
  const source = lights.length ? lights : options.presets;
  if (!source.length) return null;
  const pool = source.filter((preset) => preset.id !== options.excludeId);
  const selected = pool.length ? pool : source;
  const key = `${options.date}|light|${options.salt || 0}|${selected.length}`;
  return selected[seededIndex(key, selected.length)] ?? null;
}

export function resolveWorkoutDay(options: {
  presets: readonly HealthWorkoutPreset[];
  weeklyPattern: readonly HealthWeeklyPatternEntry[];
  date: string;
  stored?: WorkoutStoredRow | null;
  historyByDate?: Record<string, WorkoutStoredRow | undefined>;
}): ResolvedWorkoutDay {
  const history = options.historyByDate || {};
  const stored = options.stored || null;

  if (stored) {
    const preset = options.presets.find((item) => item.id === stored.presetId) || null;
    if (preset) {
      return {
        date: options.date,
        presetId: preset.id,
        preset,
        focus: preset.focus,
        isRest: false,
        isLight: stored.isLight || preset.focus === 'rest',
        status: stored.status,
        itemsDone: stored.itemsDone || {},
        salt: stored.salt,
      };
    }
  }

  const focus = patternFocusFor(options.weeklyPattern, options.date);
  if (focus === 'rest') {
    return {
      date: options.date,
      presetId: null,
      preset: null,
      focus: 'rest',
      isRest: true,
      isLight: false,
      status: stored?.status || 'planned',
      itemsDone: stored?.itemsDone || {},
      salt: stored?.salt ?? 0,
    };
  }

  const preset = pickPreset({
    presets: options.presets,
    historyByDate: history,
    date: options.date,
    focus,
    salt: stored?.salt ?? 0,
  });

  return {
    date: options.date,
    presetId: preset ? preset.id : null,
    preset,
    focus: preset ? preset.focus : focus,
    isRest: false,
    isLight: stored?.isLight ?? false,
    status: stored?.status || 'planned',
    itemsDone: stored?.itemsDone || {},
    salt: stored?.salt ?? 0,
  };
}

export function rerollWorkout(options: {
  presets: readonly HealthWorkoutPreset[];
  weeklyPattern: readonly HealthWeeklyPatternEntry[];
  date: string;
  stored?: WorkoutStoredRow | null;
  historyByDate?: Record<string, WorkoutStoredRow | undefined>;
}): { preset: HealthWorkoutPreset; isLight: boolean; salt: number } | null {
  const current = resolveWorkoutDay(options);
  const salt = (options.stored?.salt ?? 0) + 1;
  let next: HealthWorkoutPreset | null = null;
  let isLight = false;

  if (!current.preset) {
    next = lightPreset({ presets: options.presets, date: options.date, salt });
    isLight = true;
  } else if (current.isLight) {
    next = lightPreset({
      presets: options.presets,
      date: options.date,
      salt,
      excludeId: current.preset.id,
    });
    isLight = true;
  } else {
    const focus: HealthWorkoutFocus =
      current.focus || patternFocusFor(options.weeklyPattern, options.date);
    next = pickPreset({
      presets: options.presets,
      historyByDate: options.historyByDate || {},
      date: options.date,
      focus,
      salt,
      excludeId: current.preset.id,
    });
    isLight = false;
  }

  return next ? { preset: next, isLight, salt } : null;
}

export function allItemsDone(preset: HealthWorkoutPreset): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  (preset.items || []).forEach((item) => {
    map[item.id] = true;
  });
  return map;
}
