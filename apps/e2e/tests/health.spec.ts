import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const shotsDir = process.env.HEALTH_SHOTS_DIR;

async function shot(page: Page, name: string): Promise<void> {
  if (!shotsDir) return;
  mkdirSync(shotsDir, { recursive: true });
  await page.screenshot({ path: join(shotsDir, name), fullPage: true });
}

type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
type MealStatus = 'planned' | 'done' | 'skipped';
type WorkoutStatus = 'planned' | 'done' | 'skipped';
type WorkoutFocus = 'strength' | 'cardio' | 'mobility' | 'core' | 'fullbody' | 'rest';
type HabitIcon =
  'water' | 'stretch' | 'book' | 'sugar' | 'sleep' | 'walk' | 'phoneOff' | 'meditation' | 'run';
type HabitColor = 'mint' | 'ice' | 'lavender' | 'rose' | 'amber' | 'cobalt';
type HabitSchedule = 'daily' | string[];

interface Recipe {
  id: string;
  title: string;
  slot: MealSlot;
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  timeMin: number;
  tags: string[];
  ingredients: Array<{ name: string; qty: string }>;
  steps: string[];
}

interface WorkoutItem {
  id: string;
  title: string;
  sets: number;
  reps: string;
  unit: 'reps' | 'sec' | 'min';
  note?: string;
}

interface WorkoutPreset {
  id: string;
  title: string;
  focus: WorkoutFocus;
  focusLabel: string;
  durationMin: number;
  kcal: number;
  level: 'beginner' | 'medium' | 'advanced';
  levelLabel: string;
  equipment: string[];
  description: string;
  items: WorkoutItem[];
  tips: string[];
}

interface WorkoutDay {
  date: string;
  presetId: string | null;
  isRest: boolean;
  isLight: boolean;
  status: WorkoutStatus;
  itemsDone: Record<string, boolean>;
}

interface Habit {
  id: string;
  name: string;
  icon: HabitIcon;
  color: HabitColor;
  schedule: HabitSchedule;
  startDate: string;
  note: string;
  archivedAt: string | null;
  logs: string[];
  createdAt: string;
  updatedAt: string;
}

interface Measurement {
  date: string;
  weightKg: number;
  sleepHours: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipsCm: number | null;
  armCm: number | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Profile {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  sleepHours: number;
  weightGoalKg: number;
  startWeightKg: number | null;
  waterMl: number;
  updatedAt: string;
}

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function localIso(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function todayIso(): string {
  return localIso(new Date());
}

function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  date.setDate(date.getDate() + delta);
  return localIso(date);
}

function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay();
}

function patternFocusFor(
  pattern: ReadonlyArray<{ weekday: number; focus: WorkoutFocus }>,
  iso: string,
): WorkoutFocus {
  const row = pattern.find((entry) => entry.weekday === weekdayOf(iso));
  return row ? row.focus : 'rest';
}

function dayList(start: string, end: string): string[] {
  const out: string[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 400) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return out;
}

function multiplyMacro(base: number, factor: number): number {
  return Math.round(base * factor);
}

function buildRecipe(
  id: string,
  title: string,
  slot: MealSlot,
  kcal: number,
  tags: string[],
  ingredient: string,
): Recipe {
  return {
    id,
    title,
    slot,
    kcal,
    proteinG: multiplyMacro(kcal / 14, 1),
    fatG: multiplyMacro(kcal / 30, 1),
    carbsG: multiplyMacro(kcal / 7, 1),
    timeMin: 15,
    tags,
    ingredients: [
      { name: ingredient, qty: '150 г' },
      { name: 'Специи', qty: 'по вкусу' },
    ],
    steps: ['Подготовить продукты.', 'Приготовить и подать.'],
  };
}

function buildPreset(
  id: string,
  title: string,
  focus: WorkoutFocus,
  focusLabel: string,
  durationMin: number,
  kcal: number,
  level: 'beginner' | 'medium' | 'advanced',
  levelLabel: string,
  equipment: string[],
): WorkoutPreset {
  return {
    id,
    title,
    focus,
    focusLabel,
    durationMin,
    kcal,
    level,
    levelLabel,
    equipment,
    description: `${title}: спокойная тренировка по плану.`,
    items: [
      {
        id: `${id}-1`,
        title: 'Разминка',
        sets: 1,
        reps: '5',
        unit: 'min',
        note: 'Плавные движения',
      },
      { id: `${id}-2`, title: 'Основное упражнение', sets: 3, reps: '12', unit: 'reps' },
    ],
    tips: ['Пейте воду', 'Не доводите до боли'],
  };
}

const RECIPES: Recipe[] = [
  buildRecipe('r-b1', 'Овсянка с ягодами', 'breakfast', 320, ['быстро', 'пп'], 'Хлопья овсяные'),
  buildRecipe('r-b2', 'Омлет с овощами', 'breakfast', 280, ['быстро', 'белок'], 'Яйца'),
  buildRecipe('r-l1', 'Куриная грудка с рисом', 'lunch', 520, ['пп', 'белок'], 'Куриная грудка'),
  buildRecipe('r-l2', 'Греческий салат с тофу', 'lunch', 390, ['лёгкое'], 'Тофу'),
  buildRecipe('r-d1', 'Лосось с овощами', 'dinner', 480, ['пп', 'рыба'], 'Лосось'),
  buildRecipe('r-d2', 'Паста с томатами', 'dinner', 540, ['быстро'], 'Паста'),
  buildRecipe('r-s1', 'Яблоко и орехи', 'snack', 180, ['перекус'], 'Яблоко'),
  buildRecipe('r-s2', 'Йогурт с мёдом', 'snack', 160, ['перекус'], 'Йогурт'),
];

const RECIPE_BY_ID = new Map(RECIPES.map((recipe) => [recipe.id, recipe]));

const PRESETS: WorkoutPreset[] = [
  buildPreset(
    'workout-01',
    'Силовая тренировка',
    'strength',
    'Сила',
    40,
    280,
    'medium',
    'Средний',
    ['Гантели'],
  ),
  buildPreset(
    'workout-02',
    'Силовая: верх тела',
    'strength',
    'Сила',
    35,
    240,
    'medium',
    'Средний',
    ['Гантели'],
  ),
  buildPreset(
    'workout-06',
    'Мобильность спины',
    'mobility',
    'Мобильность',
    20,
    90,
    'beginner',
    'Начальный',
    [],
  ),
  buildPreset(
    'workout-12',
    'Йога для спины',
    'mobility',
    'Мобильность',
    30,
    120,
    'beginner',
    'Начальный',
    ['Коврик'],
  ),
  buildPreset(
    'workout-13',
    'Прогулка быстрым шагом',
    'cardio',
    'Кардио',
    60,
    260,
    'beginner',
    'Начальный',
    [],
  ),
  buildPreset('workout-14', 'Отдых', 'rest', 'Отдых', 0, 0, 'beginner', 'Начальный', []),
];

const PRESET_BY_ID = new Map(PRESETS.map((preset) => [preset.id, preset]));

// Mirrors HEALTH_WEEKLY_PATTERN from the server catalog (Sunday is rest).
const WEEKLY_PATTERN: Array<{ weekday: number; focus: WorkoutFocus }> = [
  { weekday: 1, focus: 'fullbody' },
  { weekday: 2, focus: 'cardio' },
  { weekday: 3, focus: 'mobility' },
  { weekday: 4, focus: 'strength' },
  { weekday: 5, focus: 'strength' },
  { weekday: 6, focus: 'cardio' },
  { weekday: 0, focus: 'rest' },
];

const SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: 'Завтрак',
  lunch: 'Обед',
  dinner: 'Ужин',
  snack: 'Перекус',
};

const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];

function recipesForSlot(slot: MealSlot): Recipe[] {
  return RECIPES.filter((recipe) => recipe.slot === slot);
}

function nowIso(): string {
  return new Date().toISOString();
}

async function installHealthMocks(
  page: Page,
  healthEnabled: boolean,
  options: { today?: string } = {},
) {
  const today = options.today ?? todayIso();
  const requests: string[] = [];
  const payloads: Array<{ method: string; path: string; body: Record<string, unknown> }> = [];
  const mealByDate = new Map<string, Map<MealSlot, { recipeId: string; status: MealStatus }>>();
  const workoutByDate = new Map<string, WorkoutDay>();
  const habits: Habit[] = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      name: 'Вода 2 литра',
      icon: 'water',
      color: 'mint',
      schedule: 'daily',
      startDate: addDays(today, -3),
      note: '',
      archivedAt: null,
      logs: [addDays(today, -2), addDays(today, -1)],
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
    },
    {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      name: 'Старая привычка',
      icon: 'book',
      color: 'lavender',
      schedule: ['mon', 'wed', 'fri'],
      startDate: addDays(today, -20),
      note: '',
      archivedAt: '2026-12-01T08:00:00.000Z',
      logs: [],
      createdAt: '2026-11-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
    },
  ];
  const measurements: Measurement[] = [
    {
      date: addDays(today, -40),
      weightKg: 86,
      sleepHours: 7,
      waistCm: 94,
      chestCm: 103,
      hipsCm: 100,
      armCm: 36,
      note: null,
      createdAt: '2026-11-01T08:00:00.000Z',
      updatedAt: '2026-11-01T08:00:00.000Z',
    },
    {
      date: addDays(today, -10),
      weightKg: 84.2,
      sleepHours: 7.5,
      waistCm: 92,
      chestCm: 101,
      hipsCm: 99,
      armCm: 35,
      note: 'Утро',
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
    },
  ];
  let profile: Profile = {
    kcal: 2300,
    proteinG: 160,
    fatG: 75,
    carbsG: 240,
    sleepHours: 7.5,
    weightGoalKg: 82,
    startWeightKg: 86,
    waterMl: 2000,
    updatedAt: '2026-12-01T08:00:00.000Z',
  };
  let habitSeq = 0;

  function ensureMealDay(date: string): Map<MealSlot, { recipeId: string; status: MealStatus }> {
    let day = mealByDate.get(date);
    if (!day) {
      day = new Map();
      SLOTS.forEach((slot) => {
        const first = recipesForSlot(slot)[0]!;
        day!.set(slot, {
          recipeId: first.id,
          status: slot === 'snack' && date === today ? 'done' : 'planned',
        });
      });
      mealByDate.set(date, day);
    }
    return day;
  }

  function mealDayPayload(date: string) {
    const day = ensureMealDay(date);
    return {
      date,
      entries: SLOTS.map((slot) => {
        const entry = day.get(slot)!;
        return { slot, recipeId: entry.recipeId, status: entry.status };
      }),
    };
  }

  function resolveWorkoutDay(date: string): WorkoutDay {
    const stored = workoutByDate.get(date);
    if (stored) {
      const preset = stored.presetId ? PRESET_BY_ID.get(stored.presetId) : undefined;
      if (preset) {
        return {
          ...stored,
          isRest: false,
          isLight: stored.isLight || preset.focus === 'rest',
        };
      }
    }
    const focus = patternFocusFor(WEEKLY_PATTERN, date);
    if (focus === 'rest') {
      return {
        date,
        presetId: null,
        isRest: true,
        isLight: false,
        status: stored?.status ?? 'planned',
        itemsDone: stored?.itemsDone ?? {},
      };
    }
    const preset = PRESETS.find((item) => item.focus === focus) ?? PRESETS[0] ?? null;
    return {
      date,
      presetId: preset?.id ?? null,
      isRest: false,
      isLight: stored?.isLight ?? false,
      status: stored?.status ?? 'planned',
      itemsDone: stored?.itemsDone ?? {},
    };
  }

  function weekContainsHabitOn(habit: Habit, date: string): boolean {
    if (date < habit.startDate) return false;
    if (habit.schedule === 'daily') return true;
    const [y, m, d] = date.split('-').map(Number);
    const key = WEEKDAY_KEYS[new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1).getDay()];
    return key !== undefined && habit.schedule.includes(key);
  }

  function round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  function buildStatistics(period: string) {
    const offsets: Record<string, number> = { '7d': 6, '30d': 29, '90d': 89, year: 364 };
    let start: string;
    if (period === 'all') {
      const candidates = [
        ...measurements.map((item) => item.date),
        ...habits.filter((habit) => habit.archivedAt === null).map((habit) => habit.startDate),
        ...mealByDate.keys(),
        ...workoutByDate.keys(),
      ].filter((date) => date <= today);
      start = candidates.sort()[0] ?? today;
    } else {
      start = addDays(today, -(offsets[period] ?? 29));
    }
    // Server statistics queries measurements from the range start for non-all periods.
    const measurementRows = measurements
      .filter((item) => item.date <= today && (period === 'all' || item.date >= start))
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));
    const dataStart = measurementRows[0]?.date ?? null;
    const range = {
      start,
      end: today,
      dataStart,
      truncated: Boolean(dataStart && start < dataStart),
    };
    const filtered = measurementRows.filter((item) => item.date >= start && item.date <= today);
    const latest = measurementRows.at(-1) ?? null;
    const current = latest?.weightKg ?? null;
    const goal = profile.weightGoalKg;
    const weightStart = filtered[0]?.weightKg ?? null;
    const delta =
      filtered.length >= 2
        ? round2(filtered[filtered.length - 1]!.weightKg - filtered[0]!.weightKg)
        : null;
    const startWeight = profile.startWeightKg ?? measurementRows[0]?.weightKg ?? current ?? goal;
    let progress = 0;
    if (current !== null) {
      if (startWeight < goal) {
        progress = Math.min(
          100,
          Math.max(0, ((current - startWeight) / (goal - startWeight)) * 100),
        );
      } else if (startWeight > goal) {
        progress = Math.min(
          100,
          Math.max(0, ((startWeight - current) / (startWeight - goal)) * 100),
        );
      } else if (current === goal) {
        progress = 100;
      }
      progress = Math.round(progress * 10) / 10;
    }
    const sleepSeries = filtered
      .filter((item) => item.sleepHours !== null)
      .map((item) => ({ date: item.date, hours: item.sleepHours as number }));
    const sleepAvg = sleepSeries.length
      ? round2(sleepSeries.reduce((sum, item) => sum + item.hours, 0) / sleepSeries.length)
      : null;
    const circKeys: Array<{
      key: 'waistCm' | 'chestCm' | 'hipsCm' | 'armCm';
      label: string;
    }> = [
      { key: 'waistCm', label: 'Талия' },
      { key: 'chestCm', label: 'Грудь' },
      { key: 'hipsCm', label: 'Бёдра' },
      { key: 'armCm', label: 'Плечо' },
    ];
    const circumferences = circKeys.map(({ key, label }) => {
      const withField = filtered.filter((item) => item[key] !== null);
      const latestAll = measurementRows
        .slice()
        .reverse()
        .find((item) => item[key] !== null);
      const currentValue = latestAll ? (latestAll[key] as number) : null;
      const circDelta =
        withField.length >= 2
          ? round2(
              (withField[withField.length - 1]![key] as number) - (withField[0]![key] as number),
            )
          : null;
      return { key, label, current: currentValue, delta: circDelta };
    });
    const rangeDays = dayList(start, today);
    // Completion numerator counts only scheduled (non-rest) plan dates.
    const plannedDays = rangeDays.filter(
      (date) => date <= today && patternFocusFor(WEEKLY_PATTERN, date) !== 'rest',
    );
    const plannedSet = new Set(plannedDays);
    const doneWorkoutRows = Array.from(workoutByDate.values())
      .filter(
        (day) =>
          day.status === 'done' &&
          day.date >= start &&
          day.date <= today &&
          plannedSet.has(day.date),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
    let minutes = 0;
    let kcal = 0;
    doneWorkoutRows.forEach((day) => {
      const resolved = resolveWorkoutDay(day.date);
      const preset = resolved.presetId ? PRESET_BY_ID.get(resolved.presetId) : undefined;
      if (preset) {
        minutes += preset.durationMin;
        kcal += preset.kcal;
      }
    });
    const activeHabits = habits.filter((habit) => habit.archivedAt === null);
    const rates: number[] = [];
    activeHabits.forEach((habit) => {
      const habitStart = habit.startDate > start ? habit.startDate : start;
      const days = habitStart <= today ? dayList(habitStart, today) : [];
      const scheduled = days.filter((date) => weekContainsHabitOn(habit, date));
      if (!scheduled.length) return;
      rates.push(
        (scheduled.filter((date) => habit.logs.includes(date)).length / scheduled.length) * 100,
      );
    });
    let bestStreak = 0;
    activeHabits.forEach((habit) => {
      const logs = period === 'all' ? habit.logs : habit.logs.filter((date) => date >= start);
      const streakStart = habit.startDate > start ? habit.startDate : start;
      let run = 0;
      let cursor = streakStart;
      let guard = 0;
      while (cursor <= today && guard < 2000) {
        if (weekContainsHabitOn(habit, cursor)) {
          if (logs.includes(cursor)) {
            run += 1;
            if (run > bestStreak) bestStreak = run;
          } else {
            run = 0;
          }
        }
        cursor = addDays(cursor, 1);
        guard += 1;
      }
    });
    let planDays = 0;
    let consumedDays = 0;
    let kcalTotal = 0;
    let proteinTotal = 0;
    for (const [date, day] of mealByDate.entries()) {
      if (date < start || date > today) continue;
      planDays += 1;
      let dayKcal = 0;
      let dayProtein = 0;
      let anyDone = false;
      for (const entry of day.values()) {
        if (entry.status !== 'done') continue;
        anyDone = true;
        const recipe = RECIPE_BY_ID.get(entry.recipeId);
        if (recipe) {
          dayKcal += recipe.kcal;
          dayProtein += recipe.proteinG;
        }
      }
      if (anyDone) {
        consumedDays += 1;
        kcalTotal += dayKcal;
        proteinTotal += dayProtein;
      }
    }
    return {
      period,
      range,
      weight: {
        current,
        start: weightStart,
        delta,
        goal,
        progress,
        toGoal: current !== null ? Math.max(0, round2(current - goal)) : null,
        series: filtered.map((item) => ({ date: item.date, weightKg: item.weightKg })),
      },
      sleep: {
        avg: sleepAvg,
        goal: profile.sleepHours,
        series: sleepSeries,
      },
      circumferences,
      workouts: {
        done: doneWorkoutRows.length,
        planned: plannedDays.length,
        pct: plannedDays.length
          ? Math.min(100, Math.round((doneWorkoutRows.length / plannedDays.length) * 100))
          : 0,
        minutes,
        kcal,
      },
      habits: {
        adherence: rates.length
          ? Math.round(rates.reduce((sum, rate) => sum + rate, 0) / rates.length)
          : 0,
        bestStreak,
        count: activeHabits.length,
      },
      nutrition: {
        avgKcal: consumedDays ? Math.round(kcalTotal / consumedDays) : 0,
        avgProtein: consumedDays ? Math.round(proteinTotal / consumedDays) : 0,
        targetKcal: profile.kcal,
        targetProtein: profile.proteinG,
        planDays,
        consumedDays,
      },
    };
  }

  await page.route('**/ui-config.js', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript; charset=utf-8',
      headers: { 'cache-control': 'no-store' },
      body: `window.__NEXTER_HEALTH_ENABLED__ = ${healthEnabled};\n`,
    });
  });

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    requests.push(`${method} ${path}${url.search}`);
    const rawBody = request.postData();
    const body = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
    payloads.push({ method, path, body });
    const json = async (payload: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: { 'cache-control': 'no-store' },
        body: JSON.stringify(payload),
      });
    const fail = async (status: number, code: string) =>
      json({ error: { code, message: code, requestId: 'mock-request' } }, status);

    if (path === '/api/v1/auth/me') {
      return json({
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          email: 'owner@example.com',
          role: 'owner',
          totpEnabled: true,
        },
        requires2fa: false,
        requires2faSetup: false,
      });
    }

    if (!path.startsWith('/api/v1/health/')) {
      return fail(404, 'NOT_FOUND');
    }

    if (path === '/api/v1/health/status' && method === 'GET') {
      return json({ enabled: healthEnabled, version: 'test', today, timezone: 'Europe/Minsk' });
    }

    if (!healthEnabled) return fail(404, 'HEALTH_DISABLED');

    if (path === '/api/v1/health/catalog' && method === 'GET') {
      return json({
        mealSlots: SLOTS.map((slot) => ({ id: slot, label: SLOT_LABELS[slot] })),
        recipes: RECIPES,
        workoutPresets: PRESETS,
        weeklyPattern: WEEKLY_PATTERN,
        habitIcons: [
          'water',
          'stretch',
          'book',
          'sugar',
          'sleep',
          'walk',
          'phoneOff',
          'meditation',
          'run',
        ],
        habitColors: ['mint', 'ice', 'lavender', 'rose', 'amber', 'cobalt'],
        weekdayKeys: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
      });
    }

    if (path === '/api/v1/health/profile') {
      if (method === 'PATCH') {
        profile = {
          ...profile,
          ...(body as Partial<Profile>),
          updatedAt: nowIso(),
        };
        return json(profile);
      }
      return json(profile);
    }

    if (path === '/api/v1/health/habits' && method === 'GET') {
      return json({ data: habits });
    }

    if (path === '/api/v1/health/habits' && method === 'POST') {
      habitSeq += 1;
      const created: Habit = {
        id: `cccccccc-cccc-4ccc-8ccc-${habitSeq.toString(16).padStart(12, '0')}`,
        name: String(body.name ?? 'Привычка'),
        icon: (body.icon as HabitIcon) ?? 'walk',
        color: (body.color as HabitColor) ?? 'mint',
        schedule: (body.schedule as HabitSchedule) ?? 'daily',
        startDate: String(body.startDate ?? today),
        note: String(body.note ?? ''),
        archivedAt: null,
        logs: [],
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      habits.push(created);
      return json(created, 201);
    }

    const habitLogMatch = /^\/api\/v1\/health\/habits\/([^/]+)\/logs\/(\d{4}-\d{2}-\d{2})$/.exec(
      path,
    );
    if (habitLogMatch && method === 'PUT') {
      const habit = habits.find((item) => item.id === habitLogMatch[1]);
      const date = habitLogMatch[2]!;
      if (!habit) return fail(404, 'NOT_FOUND');
      if (habit.archivedAt) return fail(400, 'HEALTH_HABIT_ARCHIVED');
      if (date > today) return fail(400, 'HEALTH_HABIT_FUTURE_DATE');
      if (!weekContainsHabitOn(habit, date)) return fail(400, 'HEALTH_HABIT_NOT_SCHEDULED');
      const done = Boolean(body.done);
      habit.logs = done
        ? Array.from(new Set([...habit.logs, date])).sort()
        : habit.logs.filter((item) => item !== date);
      habit.updatedAt = nowIso();
      return json(habit);
    }

    const habitMatch = /^\/api\/v1\/health\/habits\/([^/]+)$/.exec(path);
    if (habitMatch && method === 'PATCH') {
      const habit = habits.find((item) => item.id === habitMatch[1]);
      if (!habit) return fail(404, 'NOT_FOUND');
      const patch = body as Partial<Habit> & { archived?: boolean };
      const { archived, ...rest } = patch;
      Object.assign(habit, rest);
      if (archived === true) habit.archivedAt = nowIso();
      if (archived === false) habit.archivedAt = null;
      habit.updatedAt = nowIso();
      return json(habit);
    }

    if (path === '/api/v1/health/measurements' && method === 'GET') {
      return json({ data: measurements.slice().sort((a, b) => a.date.localeCompare(b.date)) });
    }

    const measurementMatch = /^\/api\/v1\/health\/measurements\/(\d{4}-\d{2}-\d{2})$/.exec(path);
    if (measurementMatch && (method === 'PUT' || method === 'PATCH')) {
      const originalDate = measurementMatch[1]!;
      const targetDate =
        method === 'PATCH' && typeof body.date === 'string' ? body.date : originalDate;
      if (targetDate > today) return fail(400, 'HEALTH_MEASUREMENT_FUTURE_DATE');
      const source = measurements.find((item) => item.date === originalDate) ?? null;
      if (method === 'PATCH' && !source) return fail(404, 'HEALTH_MEASUREMENT_NOT_FOUND');
      const existingTarget = measurements.find((item) => item.date === targetDate) ?? null;
      const fallback = existingTarget ?? source;
      const pick = <K extends keyof Measurement>(
        key: K,
        defaultVal: Measurement[K],
      ): Measurement[K] =>
        Object.prototype.hasOwnProperty.call(body, key)
          ? (body[key as string] as Measurement[K])
          : (fallback?.[key] ?? defaultVal);
      const saved: Measurement = {
        date: targetDate,
        weightKg: Number(body.weightKg),
        sleepHours: pick('sleepHours', null),
        waistCm: pick('waistCm', null),
        chestCm: pick('chestCm', null),
        hipsCm: pick('hipsCm', null),
        armCm: pick('armCm', null),
        note: pick('note', null),
        createdAt: existingTarget?.createdAt ?? source?.createdAt ?? nowIso(),
        updatedAt: nowIso(),
      };
      if (method === 'PATCH' && targetDate !== originalDate && source) {
        const index = measurements.indexOf(source);
        if (index >= 0) measurements.splice(index, 1);
      }
      const targetIndex = measurements.findIndex((item) => item.date === targetDate);
      if (targetIndex >= 0) measurements[targetIndex] = saved;
      else measurements.push(saved);
      measurements.sort((a, b) => a.date.localeCompare(b.date));
      return json(saved);
    }

    const nutritionSlotPatch =
      /^\/api\/v1\/health\/nutrition\/days\/(\d{4}-\d{2}-\d{2})\/slots\/([a-z]+)$/.exec(path);
    if (nutritionSlotPatch && method === 'PATCH') {
      const date = nutritionSlotPatch[1]!;
      const slot = nutritionSlotPatch[2] as MealSlot;
      const day = ensureMealDay(date);
      const current = day.get(slot)!;
      if ((body.status === 'done' || body.status === 'skipped') && date > today) {
        return fail(400, 'HEALTH_MEAL_FUTURE_DATE');
      }
      if (typeof body.recipeId === 'string') {
        const recipe = RECIPE_BY_ID.get(body.recipeId);
        if (!recipe) return fail(400, 'HEALTH_RECIPE_NOT_FOUND');
        if (recipe.slot !== slot) return fail(400, 'HEALTH_RECIPE_SLOT_MISMATCH');
        day.set(slot, {
          recipeId: recipe.id,
          status: body.status === 'done' || body.status === 'skipped' ? body.status : 'planned',
        });
      } else {
        day.set(slot, {
          recipeId: current.recipeId,
          status: (body.status as MealStatus) ?? current.status,
        });
      }
      return json(mealDayPayload(date));
    }

    const nutritionSlotReroll =
      /^\/api\/v1\/health\/nutrition\/days\/(\d{4}-\d{2}-\d{2})\/slots\/([a-z]+)\/reroll$/.exec(
        path,
      );
    if (nutritionSlotReroll && method === 'POST') {
      const date = nutritionSlotReroll[1]!;
      const slot = nutritionSlotReroll[2] as MealSlot;
      const day = ensureMealDay(date);
      const current = day.get(slot)!;
      if (current.status === 'done' || current.status === 'skipped') {
        return fail(409, 'HEALTH_MEAL_LOCKED');
      }
      const options = recipesForSlot(slot);
      const index = options.findIndex((recipe) => recipe.id === current.recipeId);
      const next = options[(index + 1) % options.length]!;
      day.set(slot, { recipeId: next.id, status: 'planned' });
      return json(mealDayPayload(date));
    }

    const nutritionReroll =
      /^\/api\/v1\/health\/nutrition\/days\/(\d{4}-\d{2}-\d{2})\/reroll$/.exec(path);
    if (nutritionReroll && method === 'POST') {
      const date = nutritionReroll[1]!;
      const day = ensureMealDay(date);
      if (
        SLOTS.some((slot) => {
          const status = day.get(slot)!.status;
          return status === 'done' || status === 'skipped';
        })
      ) {
        return fail(409, 'HEALTH_MEAL_LOCKED');
      }
      SLOTS.forEach((slot) => {
        const current = day.get(slot)!;
        const options = recipesForSlot(slot);
        const index = options.findIndex((recipe) => recipe.id === current.recipeId);
        const next = options[(index + 1) % options.length]!;
        day.set(slot, { recipeId: next.id, status: 'planned' });
      });
      return json(mealDayPayload(date));
    }

    const nutritionDay = /^\/api\/v1\/health\/nutrition\/days\/(\d{4}-\d{2}-\d{2})$/.exec(path);
    if (nutritionDay && method === 'GET') {
      return json(mealDayPayload(nutritionDay[1]!));
    }

    if (path === '/api/v1/health/workouts/days' && method === 'GET') {
      const from = url.searchParams.get('from') ?? today;
      const to = url.searchParams.get('to') ?? today;
      return json({ data: dayList(from, to).map((date) => resolveWorkoutDay(date)) });
    }

    const workoutItemMatch =
      /^\/api\/v1\/health\/workouts\/days\/(\d{4}-\d{2}-\d{2})\/items\/([^/]+)$/.exec(path);
    if (workoutItemMatch && method === 'PATCH') {
      const date = workoutItemMatch[1]!;
      const itemId = workoutItemMatch[2]!;
      if (date > today) return fail(400, 'HEALTH_WORKOUT_FUTURE_DATE');
      const day = resolveWorkoutDay(date);
      if (!day.presetId) return fail(400, 'HEALTH_WORKOUT_REST_DAY');
      if (day.status !== 'planned') return fail(409, 'HEALTH_WORKOUT_LOCKED');
      const preset = PRESET_BY_ID.get(day.presetId);
      if (!preset?.items.some((item) => item.id === itemId)) {
        return fail(400, 'HEALTH_WORKOUT_ITEM_NOT_FOUND');
      }
      if (body.done === true) day.itemsDone[itemId] = true;
      else delete day.itemsDone[itemId];
      workoutByDate.set(date, day);
      return json(day);
    }

    const workoutStatusMatch =
      /^\/api\/v1\/health\/workouts\/days\/(\d{4}-\d{2}-\d{2})\/status$/.exec(path);
    if (workoutStatusMatch && method === 'PATCH') {
      const date = workoutStatusMatch[1]!;
      const day = resolveWorkoutDay(date);
      const status = body.status as WorkoutStatus;
      if (status !== 'planned' && date > today) {
        return fail(400, 'HEALTH_WORKOUT_FUTURE_DATE');
      }
      if (status === 'planned') {
        const next: WorkoutDay = { ...day, status: 'planned', itemsDone: {} };
        workoutByDate.set(date, next);
        return json(next);
      }
      if (!day.presetId) return fail(400, 'HEALTH_WORKOUT_REST_DAY');
      const preset = PRESET_BY_ID.get(day.presetId);
      const itemsDone: Record<string, boolean> = {};
      if (status === 'done' && preset) {
        preset.items.forEach((item) => {
          itemsDone[item.id] = true;
        });
      }
      const next: WorkoutDay = { ...day, status, itemsDone };
      workoutByDate.set(date, next);
      return json(next);
    }

    const workoutPresetMatch =
      /^\/api\/v1\/health\/workouts\/days\/(\d{4}-\d{2}-\d{2})\/preset$/.exec(path);
    if (workoutPresetMatch && method === 'PUT') {
      const date = workoutPresetMatch[1]!;
      const stored = workoutByDate.get(date);
      if (stored && stored.status !== 'planned') return fail(409, 'HEALTH_WORKOUT_LOCKED');
      const preset = PRESET_BY_ID.get(String(body.presetId));
      if (!preset) return fail(400, 'HEALTH_WORKOUT_PRESET_NOT_FOUND');
      const next: WorkoutDay = {
        date,
        presetId: preset.id,
        isRest: false,
        isLight:
          typeof body.light === 'boolean'
            ? body.light
            : preset.focus === 'rest' || preset.focus === 'mobility',
        status: 'planned',
        itemsDone: {},
      };
      workoutByDate.set(date, next);
      return json(next);
    }

    const workoutRerollMatch =
      /^\/api\/v1\/health\/workouts\/days\/(\d{4}-\d{2}-\d{2})\/reroll$/.exec(path);
    if (workoutRerollMatch && method === 'POST') {
      const date = workoutRerollMatch[1]!;
      const stored = workoutByDate.get(date);
      if (stored && stored.status !== 'planned') return fail(409, 'HEALTH_WORKOUT_LOCKED');
      const current = resolveWorkoutDay(date);
      const lightIds = ['workout-06', 'workout-12', 'workout-13'];
      const options =
        current.isLight || !current.presetId
          ? lightIds.map((id) => PRESET_BY_ID.get(id)!).filter(Boolean)
          : PRESETS.filter(
              (preset) =>
                preset.focus === (PRESET_BY_ID.get(current.presetId ?? '')?.focus ?? 'strength'),
            );
      const currentIndex = options.findIndex((preset) => preset.id === current.presetId);
      const next = options[(currentIndex + 1) % options.length] ?? PRESETS[0]!;
      const nextDay: WorkoutDay = {
        date,
        presetId: next.id,
        isRest: false,
        isLight:
          current.isLight || !current.presetId
            ? true
            : next.focus === 'mobility' || next.focus === 'rest',
        status: 'planned',
        itemsDone: {},
      };
      workoutByDate.set(date, nextDay);
      return json(nextDay);
    }

    const workoutDayMatch = /^\/api\/v1\/health\/workouts\/days\/(\d{4}-\d{2}-\d{2})$/.exec(path);
    if (workoutDayMatch && method === 'GET') {
      return json(resolveWorkoutDay(workoutDayMatch[1]!));
    }

    if (path === '/api/v1/health/statistics' && method === 'GET') {
      return json(buildStatistics(url.searchParams.get('period') ?? '30d'));
    }

    return fail(404, 'NOT_FOUND');
  });

  // Seed the active day as a planned strength workout for deterministic flows.
  workoutByDate.set(today, {
    date: today,
    presetId: 'workout-01',
    isRest: false,
    isLight: false,
    status: 'planned',
    itemsDone: {},
  });

  return { today, requests, payloads };
}

test.describe('Health section', () => {
  test.setTimeout(120_000);

  test('hides navigation and shows the disabled screen when the server flag is off', async ({
    page,
  }) => {
    const { requests } = await installHealthMocks(page, false);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Капитал' })).toBeVisible();
    const railNav = page.getByRole('navigation', { name: 'Основная навигация' });
    await expect(railNav).not.toContainText('Здоровье');
    await expect(page.getByRole('link', { name: 'Здоровье' })).toHaveCount(0);

    await page.goto('/health/nutrition');
    await expect(page.getByRole('heading', { name: 'Здоровье' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Раздел отключён' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'На дашборд' })).toBeVisible();
    expect(requests.some((entry) => entry.includes('/api/v1/health/'))).toBe(false);

    await page.getByRole('link', { name: 'На дашборд' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('uses owner today from /health/status and opens /health on nutrition', async ({ page }) => {
    const ownerToday = addDays(todayIso(), 1);
    const { requests } = await installHealthMocks(page, true, { today: ownerToday });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/health');
    await expect(page).toHaveURL(/\/health\/nutrition$/);
    await expect(page.getByRole('heading', { name: 'Здоровье' })).toBeVisible();
    await expect(page.locator('[data-meal-slot="breakfast"]')).toBeVisible();
    await expect.poll(() => requests).toContain('GET /api/v1/health/status');
    await expect
      .poll(() => requests.includes(`GET /api/v1/health/nutrition/days/${ownerToday}`))
      .toBe(true);
    await expect(page.getByRole('button', { name: 'Сегодня' })).toBeDisabled();
  });

  test('nutrition: rerolls, swaps recipes, opens recipe details and changes status', async ({
    page,
  }) => {
    const { today, requests } = await installHealthMocks(page, true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard');
    await expect(page.getByRole('link', { name: 'Здоровье' })).toBeVisible();
    await page.getByRole('link', { name: 'Здоровье' }).click();
    await expect(page).toHaveURL(/\/health\/nutrition$/);
    await expect(page.getByRole('heading', { name: 'Здоровье' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Питание' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    const breakfast = page.locator('[data-meal-slot="breakfast"]');
    await expect(breakfast).toHaveAttribute('data-recipe-id', 'r-b1');
    await expect(breakfast).toContainText('Овсянка с ягодами');
    await expect(page.locator('[data-meal-slot="snack"]')).toHaveAttribute(
      'data-meal-status',
      'done',
    );
    await expect(page.locator('.health-macro-grid .health-progress-fill').nth(0)).toHaveClass(
      /health-fill-sage/,
    );
    await expect(page.locator('.health-macro-grid .health-progress-fill').nth(1)).toHaveClass(
      /health-fill-peach/,
    );
    await expect(page.locator('.health-macro-grid .health-progress-fill').nth(2)).toHaveClass(
      /health-fill-lav/,
    );
    await expect.poll(() => requests).toContain('GET /api/v1/health/status');
    // Done meals lock their reroll controls and the day reroll.
    const snack = page.locator('[data-meal-slot="snack"]');
    await expect(snack.getByRole('button', { name: 'Другое блюдо' })).toBeDisabled();
    await expect(snack.getByRole('button', { name: 'Заменить', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Собрать день заново' })).toBeDisabled();
    await shot(page, 'nutrition-1440.png');

    // Slot reroll.
    await breakfast.getByRole('button', { name: 'Другое блюдо' }).click();
    await expect(breakfast).toHaveAttribute('data-recipe-id', 'r-b2');
    await expect(breakfast).toContainText('Омлет с овощами');
    expect(requests).toContain(
      `POST /api/v1/health/nutrition/days/${today}/slots/breakfast/reroll`,
    );

    // Swap via library drawer.
    await breakfast.getByRole('button', { name: 'Заменить', exact: true }).click();
    const library = page.getByRole('dialog', { name: 'Заменить: Завтрак' });
    await expect(library).toBeVisible();
    await expect(library.locator('[data-recipe-id]')).toHaveCount(2);
    await library
      .locator('[data-recipe-id="r-b1"]')
      .getByRole('button', { name: 'Выбрать', exact: true })
      .click();
    await expect(library).toHaveCount(0);
    await expect(breakfast).toHaveAttribute('data-recipe-id', 'r-b1');
    await expect(breakfast).toContainText('Овсянка с ягодами');
    expect(requests).toContain(`PATCH /api/v1/health/nutrition/days/${today}/slots/breakfast`);

    // Recipe details drawer has ingredients, steps and macros.
    await breakfast.getByRole('button', { name: 'Открыть рецепт Овсянка с ягодами' }).click();
    const recipe = page.getByRole('dialog', { name: 'Овсянка с ягодами' });
    await expect(recipe).toBeVisible();
    await expect(recipe).toContainText('Хлопья овсяные');
    await expect(recipe).toContainText('Подготовить продукты.');
    await expect(recipe).toContainText('Время');
    await expect(recipe).toContainText('320 ккал');
    await shot(page, 'nutrition-recipe-drawer-1440.png');
    await page.keyboard.press('Escape');
    await expect(recipe).toHaveCount(0);

    // Status transitions.
    const lunch = page.locator('[data-meal-slot="lunch"]');
    await lunch.getByRole('button', { name: 'Готово' }).click();
    await expect(lunch).toHaveAttribute('data-meal-status', 'done');
    await expect(lunch.locator('.ui-badge')).toHaveText('Съедено');
    const dinner = page.locator('[data-meal-slot="dinner"]');
    await dinner.getByRole('button', { name: 'Пропустить' }).click();
    await expect(dinner).toHaveAttribute('data-meal-status', 'skipped');
    await expect(dinner.locator('.ui-badge')).toHaveText('Пропущено');
    await dinner.getByRole('button', { name: 'Вернуть в план' }).click();
    await expect(dinner).toHaveAttribute('data-meal-status', 'planned');

    // Day reroll stays locked while any meal is done/skipped.
    await expect(page.getByRole('button', { name: 'Собрать день заново' })).toBeDisabled();
    await lunch.getByRole('button', { name: 'Вернуть в план' }).click();
    await expect(lunch).toHaveAttribute('data-meal-status', 'planned');
    await snack.getByRole('button', { name: 'Вернуть в план' }).click();
    await expect(snack).toHaveAttribute('data-meal-status', 'planned');
    await expect(page.getByRole('button', { name: 'Собрать день заново' })).toBeEnabled();

    // Day reroll resets all statuses to planned.
    await page.getByRole('button', { name: 'Собрать день заново' }).click();
    await expect(page.getByText('День собран заново')).toBeVisible();
    await expect(lunch).toHaveAttribute('data-meal-status', 'planned');
    await expect(breakfast).toHaveAttribute('data-recipe-id', 'r-b2');

    // Day navigation forwards/back; future days are planning-only.
    const nextDayButton = page.getByRole('button', { name: 'Следующий день' });
    await nextDayButton.focus();
    await nextDayButton.click();
    await expect(page.getByRole('button', { name: 'Сегодня' })).toBeEnabled();
    await expect(nextDayButton).toBeFocused();
    await expect(page.locator('[data-health-future-note]')).toContainText(
      'Будущий день — только планирование',
    );
    const futureBreakfast = page.locator('[data-meal-slot="breakfast"]');
    await expect(futureBreakfast.getByRole('button', { name: 'Готово' })).toBeDisabled();
    await expect(
      futureBreakfast.getByRole('button', { name: 'Пропустить', exact: true }),
    ).toBeDisabled();
    await expect(futureBreakfast.getByRole('button', { name: 'Другое блюдо' })).toBeEnabled();
    expect(requests.some((entry) => entry.startsWith('GET /api/v1/health/nutrition/days/'))).toBe(
      true,
    );
    await page.getByRole('button', { name: 'Сегодня' }).click();
    await expect(page.getByRole('button', { name: 'Сегодня' })).toBeDisabled();
  });

  test('workouts: checklist, status lock, preset library with light switch and rest day', async ({
    page,
  }) => {
    const { today, requests } = await installHealthMocks(page, true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/health/workouts');

    await expect(page.getByRole('heading', { name: 'Здоровье' })).toBeVisible();
    await expect(page.locator('.health-workout-hero')).toContainText('Силовая тренировка');
    await expect(page.locator('.health-check-row')).toHaveCount(2);
    await expect(page.locator('.health-workout-checklist .health-progress-fill')).toHaveClass(
      /health-fill-peach/,
    );
    await shot(page, 'workouts-1440.png');

    // Toggle exercise.
    const firstItem = page.locator('[data-item-id="workout-01-1"]');
    await firstItem.click();
    await expect(firstItem).toHaveAttribute('aria-pressed', 'true');
    expect(requests).toContain(`PATCH /api/v1/health/workouts/days/${today}/items/workout-01-1`);

    // Complete workout: all items become done and rows lock.
    await page.getByRole('button', { name: 'Завершить тренировку' }).click();
    await expect(page.locator('.health-workout-checklist')).toContainText('Выполнена');
    await expect(page.locator('.health-check-row')).toHaveCount(2);
    for (const row of await page.locator('.health-check-row').all()) {
      await expect(row).toBeDisabled();
      await expect(row).toHaveAttribute('aria-pressed', 'true');
    }
    await expect(page.getByRole('button', { name: 'Другое предложение' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Заменить', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Вернуть в план' }).click();
    await expect(page.locator('.health-check-row').first()).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Другое предложение' })).toBeEnabled();
    await expect(page.locator('[data-item-id="workout-01-1"]')).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    // Preset library -> detail -> light switch -> put on day.
    await page.getByRole('button', { name: 'Все тренировки' }).first().click();
    const library = page.getByRole('dialog', { name: 'Все тренировки' });
    await expect(library).toBeVisible();
    await library.getByLabel('Поиск по тренировкам').fill('Прогулка');
    await expect(library.locator('[data-preset-id]')).toHaveCount(1);
    await library
      .getByRole('button', { name: 'Открыть тренировку Прогулка быстрым шагом' })
      .click();
    const presetDrawer = page.getByRole('dialog', { name: 'Прогулка быстрым шагом' });
    await expect(presetDrawer).toBeVisible();
    const lightSwitch = presetDrawer.getByRole('switch', { name: 'Лёгкая тренировка' });
    await expect(lightSwitch).toHaveAttribute('aria-checked', 'false');
    await lightSwitch.click();
    await expect(lightSwitch).toHaveAttribute('aria-checked', 'true');
    await shot(page, 'workouts-preset-drawer-1440.png');
    await presetDrawer.getByRole('button', { name: 'Поставить на день' }).click();
    await expect(presetDrawer).toHaveCount(0);
    await expect(page.locator('.health-workout-hero')).toContainText('Прогулка быстрым шагом');
    await expect(page.locator('.health-workout-hero')).toContainText('Лёгкая тренировка');
    const putRequest = requests.find(
      (entry) => entry.endsWith('/preset') && entry.startsWith('PUT'),
    );
    expect(putRequest).toBeTruthy();
    expect(
      requests.filter((entry) => entry === `PUT /api/v1/health/workouts/days/${today}/preset`)
        .length,
    ).toBeGreaterThan(0);

    // Reroll switches to another light option.
    await page.getByRole('button', { name: 'Другое предложение' }).click();
    await expect(page.getByText('Лёгкая тренировка', { exact: false }).first()).toBeVisible();
    await expect(page.locator('.health-workout-hero')).not.toContainText('Прогулка быстрым шагом');
    expect(requests).toContain(`POST /api/v1/health/workouts/days/${today}/reroll`);

    // Navigate to the next scheduled rest day (Sunday) with week summary and recovery tips.
    const daysUntilRest = (7 - weekdayOf(today)) % 7 || 7;
    for (let index = 0; index < daysUntilRest; index += 1) {
      await page.getByRole('button', { name: 'Следующий день' }).click();
    }
    await expect(page.getByText('Отдых и восстановление')).toBeVisible();
    await expect(page.locator('[data-week-summary]')).toContainText('Итоги недели');
    await expect(page.locator('[data-light-preset]')).toHaveCount(3);
    await expect(page.getByText('Восстановление сегодня')).toBeVisible();
    await expect(page.locator('.health-recovery-card')).toHaveCount(4);
    await expect(page.locator('[data-health-future-note]')).toContainText(
      'Будущий день — только планирование',
    );
    await shot(page, 'workouts-rest-1440.png');
    await page
      .locator('[data-light-preset="workout-13"]')
      .getByRole('button', { name: 'Выбрать' })
      .click();
    await expect(page.locator('.health-workout-hero')).toContainText('Прогулка быстрым шагом');
    await expect(page.getByRole('button', { name: 'Завершить тренировку' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Пропустить', exact: true })).toBeDisabled();
    await expect(page.locator('[data-item-id="workout-13-1"]')).toBeDisabled();
  });

  test('habits: create with preview, check in, archive and restore', async ({ page }) => {
    const { today, requests } = await installHealthMocks(page, true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/health/habits');

    await expect(page.getByRole('heading', { name: 'Здоровье' })).toBeVisible();
    await expect(page.locator('[data-habit-id]')).toHaveCount(1);
    await expect(
      page.locator('[data-habit-id="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"]'),
    ).toContainText('Вода 2 литра');
    await expect(page.locator('.health-ach-row .health-progress-fill').first()).toHaveClass(
      /health-fill-tone/,
    );
    await shot(page, 'habits-1440.png');

    // Create habit.
    await page.getByRole('button', { name: 'Новая привычка' }).first().click();
    const editor = page.getByRole('dialog', { name: 'Новая привычка' });
    await expect(editor).toBeVisible();
    await editor.getByLabel('Название привычки').fill('Растяжка утром');
    await editor.getByRole('button', { name: 'Растяжка' }).click();
    await editor.getByRole('button', { name: 'Цвет: Янтарь' }).click();
    await editor.getByLabel('Заметка к привычке').fill('5 минут после зарядки');
    const preview = editor.locator('[data-habit-preview]');
    await expect(preview).toContainText('Растяжка утром');
    await expect(preview).toContainText('Ежедневно');
    await editor.getByRole('button', { name: 'По дням недели' }).click();
    await editor.getByRole('button', { name: 'Ср', exact: true }).click();
    await expect(preview).toContainText('Пн, Вт, Чт, Пт, Сб, Вс');
    await editor.getByRole('button', { name: 'Ежедневно' }).click();
    await shot(page, 'habits-editor-1440.png');
    await editor.getByRole('button', { name: 'Создать привычку' }).click();
    await expect(editor).toHaveCount(0);
    await expect(page.getByText('Привычка создана')).toBeVisible();
    expect(requests).toContain('POST /api/v1/health/habits');

    const newCard = page.locator('[data-habit-id]').filter({ hasText: 'Растяжка утром' });
    await expect(newCard).toBeVisible();
    await expect(page.locator('[data-habit-id]')).toHaveCount(2);

    // Check in today and toggle back/forth.
    await newCard.getByRole('button', { name: /Отметить сегодня: Растяжка утром/ }).click();
    await expect(newCard.getByRole('button', { name: /Снять отметку сегодня/ })).toBeVisible();
    await expect(newCard).toContainText('Готово');
    expect(requests).toContain(
      `PUT /api/v1/health/habits/cccccccc-cccc-4ccc-8ccc-000000000001/logs/${today}`,
    );

    // Archive via editor + confirm dialog.
    await newCard.getByRole('button', { name: 'Изменить привычку Растяжка утром' }).click();
    const editDrawer = page.getByRole('dialog', { name: 'Изменить привычку' });
    await expect(editDrawer).toBeVisible();
    await editDrawer.getByRole('button', { name: 'Архивировать' }).click();
    const confirm = page.getByRole('dialog', { name: 'Архивировать привычку?' });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Архивировать', exact: true }).click();
    await expect(confirm).toHaveCount(0);
    await expect(editDrawer).toHaveCount(0);
    await expect(newCard).toHaveCount(0);
    await expect(page.locator('[data-habit-id]')).toHaveCount(1);

    // Archive tab + restore.
    await page.getByRole('tab', { name: /Архив/ }).click();
    const archivedCard = page.locator('[data-habit-id]').filter({ hasText: 'Растяжка утром' });
    await expect(archivedCard).toBeVisible();
    await expect(archivedCard).toContainText('В архиве');

    // Editing an archived habit keeps the archive tab and does not lose the card.
    await archivedCard.getByRole('button', { name: 'Изменить привычку Растяжка утром' }).click();
    const archivedEditor = page.getByRole('dialog', { name: 'Изменить привычку' });
    await expect(archivedEditor).toBeVisible();
    await archivedEditor.getByLabel('Заметка к привычке').fill('Обновлённая заметка');
    await archivedEditor.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await expect(archivedEditor).toHaveCount(0);
    await expect(page.getByText('Привычка сохранена')).toBeVisible();
    await expect(page.getByRole('tab', { name: /Архив/ })).toHaveAttribute('aria-selected', 'true');
    await expect(archivedCard).toBeVisible();
    await expect(archivedCard).toContainText('Обновлённая заметка');

    await archivedCard.getByRole('button', { name: 'Восстановить' }).click();
    await expect(page.getByText('Привычка восстановлена')).toBeVisible();
    await page.getByRole('tab', { name: /Активные/ }).click();
    await expect(
      page.locator('[data-habit-id]').filter({ hasText: 'Растяжка утром' }),
    ).toBeVisible();
  });

  test('statistics: period switch, add measure, validation, edit clears blank fields and goals', async ({
    page,
  }) => {
    const { today, requests, payloads } = await installHealthMocks(page, true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/health/statistics');

    await expect(page.getByRole('heading', { name: 'Здоровье' })).toBeVisible();
    await expect(page.locator('.health-kpi-card')).toHaveCount(6);
    await expect(page.locator('.health-chart-svg')).toHaveCount(2);
    await expect.poll(() => requests).toContain('GET /api/v1/health/status');
    // Earliest available measurement is 10 days ago, so 30d shows the coverage note.
    await expect(page.locator('[data-health-data-note]')).toHaveCount(1);
    await expect(page.locator('[data-health-data-note]')).toContainText(/Данные с \d+ .+ \d{4}/);
    await expect(page.locator('[data-measure-date]')).toHaveCount(1);
    await expect(page.locator('.health-measure-table')).toContainText('84,2 кг');
    await expect(page.locator('[data-kpi="nutrition"]')).toContainText(
      'среднее по внесённым приёмам',
    );
    await expect(page.locator('[data-kpi="workouts"] .health-progress-fill')).toHaveClass(
      /health-fill-peach/,
    );
    await expect(page.locator('[data-circ-key="waistCm"] .health-circ-val')).toHaveText('92 см');
    await shot(page, 'statistics-1440.png');

    // 7 days: record 10 days ago is out of range, chart empty states shown.
    await page.getByRole('button', { name: '7д', exact: true }).click();
    await expect(page.getByText('За этот период замеров нет')).toBeVisible();
    await expect(page.getByText('Нет данных о весе').first()).toBeVisible();
    await expect(page.getByText('Нет данных о сне').first()).toBeVisible();
    await expect(page.locator('[data-health-data-note]')).toHaveCount(0);
    expect(requests).toContain('GET /api/v1/health/statistics?period=7d');

    // 90 days: both records newest-first and coverage note (data starts later than the range).
    const ninetyButton = page.getByRole('button', { name: '90д', exact: true });
    await ninetyButton.click();
    await expect(page.locator('[data-measure-date]')).toHaveCount(2);
    await expect(page.locator('[data-measure-date]').nth(0)).toHaveAttribute(
      'data-measure-date',
      addDays(today, -10),
    );
    await expect(page.locator('[data-measure-date]').nth(1)).toHaveAttribute(
      'data-measure-date',
      addDays(today, -40),
    );
    await expect(page.locator('[data-health-data-note]')).toContainText(/Данные с \d+ .+ \d{4}/);
    await expect(ninetyButton).toBeFocused();
    expect(requests).toContain('GET /api/v1/health/statistics?period=90d');

    // Year range crosses the calendar year and includes both years in the label.
    await page.getByRole('button', { name: 'Год', exact: true }).click();
    await expect(page.locator('[data-measure-date]')).toHaveCount(2);
    const yearStart = addDays(today, -364);
    if (yearStart.slice(0, 4) !== today.slice(0, 4)) {
      await expect(page.locator('.health-period-range')).toContainText(yearStart.slice(0, 4));
      await expect(page.locator('.health-period-range')).toContainText(today.slice(0, 4));
    }
    await page.getByRole('button', { name: '90д', exact: true }).click();
    await expect(page.locator('[data-measure-date]')).toHaveCount(2);

    // Add measurement drawer validation.
    await page.getByRole('button', { name: 'Добавить замер' }).first().click();
    const drawer = page.getByRole('dialog', { name: 'Добавить замер' });
    await expect(drawer).toBeVisible();
    await drawer.getByLabel('Вес, кг').fill('10');
    await drawer.getByRole('button', { name: 'Сохранить замер' }).click();
    await expect(drawer.getByRole('alert')).toContainText('Вес должен быть от 20 до 400 кг.');
    await expect(drawer).toBeVisible();

    await drawer.getByLabel('Вес, кг').fill('83,4');
    await drawer.getByLabel('Сон, часов').fill('7,8');
    await drawer.getByLabel('Талия, см').fill('89');
    await drawer.getByLabel('Грудь, см').fill('100');
    await drawer.getByLabel('Бёдра, см').fill('98');
    await drawer.getByLabel('Плечо, см').fill('34');
    await drawer.getByLabel('Заметка к замеру').fill('Утренний замер');
    await drawer.getByRole('button', { name: 'Сохранить замер' }).click();
    await expect(drawer).toHaveCount(0);
    await expect(page.getByText(`Замер за`, { exact: false }).first()).toBeVisible();
    await expect(page.locator(`[data-measure-date="${today}"]`)).toContainText('83,4 кг');
    await expect(page.locator(`[data-measure-date="${today}"]`)).toContainText('7,8 ч');
    await expect(page.locator('[data-kpi="weight"]')).toContainText('83,4');
    await shot(page, 'statistics-after-add-1440.png');
    expect(requests).toContain(`PUT /api/v1/health/measurements/${today}`);
    expect(requests).toContain('GET /api/v1/health/statistics?period=90d');

    // Edit existing measurement: blanked optional fields are cleared with explicit null.
    await page
      .locator(`[data-measure-date="${today}"]`)
      .getByRole('button', { name: /Изменить замер/ })
      .click();
    const editDrawer = page.getByRole('dialog', { name: /Изменить замер/ });
    await expect(editDrawer).toBeVisible();
    await expect(editDrawer).toContainText(
      'Пустые поля сна, обхватов и заметки будут очищены у сохранённого замера.',
    );
    await editDrawer.getByLabel('Сон, часов').fill('');
    await editDrawer.getByLabel('Заметка к замеру').fill('');
    await editDrawer.getByRole('button', { name: 'Сохранить замер' }).click();
    await expect(editDrawer).toHaveCount(0);
    const editedRow = page.locator(`[data-measure-date="${today}"]`);
    await expect(editedRow).not.toContainText('7,8 ч');
    await expect(editedRow.locator('.health-measure-note')).toHaveCount(0);
    const savedPayload = [...payloads]
      .reverse()
      .find(
        (entry) => entry.method === 'PUT' && entry.path === `/api/v1/health/measurements/${today}`,
      );
    expect(savedPayload?.body).toMatchObject({
      weightKg: 83.4,
      sleepHours: null,
      waistCm: 89,
      chestCm: 100,
      hipsCm: 98,
      armCm: 34,
      note: null,
    });

    // Goals drawer updates profile and KPI goal text.
    await page.getByRole('button', { name: 'Цели', exact: true }).click();
    const goals = page.getByRole('dialog', { name: 'Цели и ориентиры' });
    await expect(goals).toBeVisible();
    await shot(page, 'statistics-goals-drawer-1440.png');
    await goals.getByLabel('Целевой вес, кг').fill('80');
    await goals.getByLabel('Калории, ккал').fill('2200');
    await goals.getByRole('button', { name: 'Сохранить цели' }).click();
    await expect(goals).toHaveCount(0);
    await expect(page.getByText('Цели сохранены')).toBeVisible();
    await expect(page.locator('[data-kpi="weight"]')).toContainText(/цель 80,0 кг/);
    await expect(page.locator('[data-kpi="nutrition"]')).toContainText(/\/ 2\s?200 ккал/);
    expect(requests).toContain('PATCH /api/v1/health/profile');
  });

  test('Signal mobile navigation exposes all main sections and Health fits 390px', async ({
    page,
  }) => {
    await installHealthMocks(page, true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/health/nutrition');

    const mobileNav = page.getByRole('navigation', { name: 'Мобильная навигация' });
    await expect(mobileNav).toBeVisible();
    const labels = [
      'Dashboard',
      'Trading',
      'Finance',
      'Tasks',
      'Notes',
      'Secrets',
      'Files',
      'Здоровье',
      'Settings',
    ];
    for (const label of labels) {
      await expect(mobileNav.getByRole('link', { name: label })).toHaveCount(1);
    }
    const active = mobileNav.locator('.signal-mobile-item.is-active');
    await expect(active).toHaveText(/Здоровье/);
    const activeVisible = await active.evaluate((element) => {
      const track = element.parentElement;
      if (!track) return false;
      const itemRect = element.getBoundingClientRect();
      const trackRect = track.getBoundingClientRect();
      return itemRect.left >= trackRect.left - 1 && itemRect.right <= trackRect.right + 1;
    });
    expect(activeVisible).toBe(true);

    const trackMetrics = await mobileNav.locator('.signal-mobile-track').evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      overflowX: getComputedStyle(element).overflowX,
    }));
    expect(trackMetrics.scrollWidth).toBeGreaterThan(trackMetrics.clientWidth);
    expect(trackMetrics.overflowX).toBe('auto');

    // Reach the last item and check the active item is scrolled into view.
    await mobileNav.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(mobileNav.locator('.signal-mobile-item.is-active')).toHaveText(/Settings/);
    const settingsVisible = await mobileNav
      .locator('.signal-mobile-item.is-active')
      .evaluate((element) => {
        const track = element.parentElement;
        if (!track) return false;
        const itemRect = element.getBoundingClientRect();
        const trackRect = track.getBoundingClientRect();
        return itemRect.left >= trackRect.left - 1 && itemRect.right <= trackRect.right + 1;
      });
    expect(settingsVisible).toBe(true);

    await page.goto('/health/statistics');
    const overflow = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth - window.innerWidth,
      body: document.body.scrollWidth - window.innerWidth,
    }));
    expect(overflow.document).toBeLessThanOrEqual(1);
    expect(overflow.body).toBeLessThanOrEqual(1);
    await expect(page.getByRole('heading', { name: 'Здоровье' })).toBeVisible();
    await shot(page, 'mobile-statistics-390.png');
  });

  test('Health tabs fit 1920 and 390 viewports without horizontal overflow', async ({ page }) => {
    await installHealthMocks(page, true);
    const tabs: Array<{ path: string; name: string; waitFor: string }> = [
      { path: '/health/nutrition', name: 'nutrition', waitFor: '[data-meal-slot]' },
      { path: '/health/workouts', name: 'workouts', waitFor: '.health-workout-hero' },
      { path: '/health/habits', name: 'habits', waitFor: '[data-habit-id]' },
      { path: '/health/statistics', name: 'statistics', waitFor: '.health-kpi-card' },
    ];

    await page.setViewportSize({ width: 1920, height: 1080 });
    for (const tab of tabs) {
      await page.goto(tab.path);
      await expect(page.locator(tab.waitFor).first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${tab.name} at 1920`).toBeLessThanOrEqual(1);
      await shot(page, `${tab.name}-1920.png`);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    for (const tab of tabs) {
      await page.goto(tab.path);
      await expect(page.locator(tab.waitFor).first()).toBeVisible();
      const overflow = await page.evaluate(() => ({
        document: document.documentElement.scrollWidth - window.innerWidth,
        body: document.body.scrollWidth - window.innerWidth,
      }));
      expect(overflow.document, `${tab.name} at 390`).toBeLessThanOrEqual(1);
      expect(overflow.body, `${tab.name} at 390`).toBeLessThanOrEqual(1);
      await shot(page, `${tab.name}-390.png`);
    }
  });
});
