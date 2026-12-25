import type {
  HealthHabit,
  HealthHabitSchedule,
  HealthMeasurement,
  HealthWorkoutPreset,
} from '@nexter/contracts';
import { describe, expect, it } from 'vitest';
import { buildSleepChart, buildWeightChart, bucketSleepSeries, mean } from './health-charts';
import {
  addDays,
  dayList,
  daysBetween,
  dow,
  fmtDateDots,
  fmtDateRange,
  fmtDayLongYear,
  fmtDayMonth,
  fmtDayShort,
  isValidIsoDate,
  parseIsoDate,
  todayIso,
  weekDays,
  weekdayKey,
  weekdayShort,
} from './health-dates';
import {
  decimalInput,
  formatNumber,
  formatSigned,
  parseDecimal,
  percent,
  plural,
} from './health-format';
import {
  adherenceFor,
  bestStreak,
  currentStreak,
  habitDayState,
  historyDays,
  scheduleLabel,
  scheduledOn,
  todayProgress,
} from './health-habits-logic';
import {
  buildMeasurementSubmit,
  emptyMeasurementDraft,
  measurementToDraft,
} from './health-measurement-drawers';
import { validateHabitDraft, emptyHabitDraft } from './health-habit-drawer';
import {
  measurementsNewestFirst,
  statsDataNote,
  statsRangeLabel,
} from './health-statistics-helpers';
import { resolveLightActivityPresets } from './health-workout-helpers';
import { formatCm } from './health-ui';

function habit(overrides: Partial<HealthHabit> = {}): HealthHabit {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Вода',
    icon: 'water',
    color: 'mint',
    schedule: 'daily',
    startDate: '2026-12-01',
    note: '',
    archivedAt: null,
    logs: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function measurement(overrides: Partial<HealthMeasurement> = {}): HealthMeasurement {
  return {
    date: '2026-12-20',
    weightKg: 82.4,
    sleepHours: 7.5,
    waistCm: 90,
    chestCm: 101,
    hipsCm: 99,
    armCm: 35,
    note: 'Утро',
    createdAt: '2026-12-20T07:00:00.000Z',
    updatedAt: '2026-12-20T07:00:00.000Z',
    ...overrides,
  };
}

describe('health dates', () => {
  it('parses and rejects invalid ISO dates', () => {
    expect(parseIsoDate('2026-12-25')).toEqual({ y: 2026, m: 12, d: 25 });
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('25.12.2026')).toBeNull();
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2025-02-29')).toBe(false);
  });

  it('does calendar arithmetic across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-12-01', '2026-12-31')).toBe(30);
    expect(dayList('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('builds Monday-first week grids', () => {
    expect(weekDays('2026-12-25')).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ]);
    expect(weekDays('2026-12-27')[0]).toBe('2026-12-21');
    expect(weekDays('2026-12-21')[6]).toBe('2026-12-27');
  });

  it('derives weekday keys and Russian labels', () => {
    expect(dow('2026-12-25')).toBe(5);
    expect(weekdayKey('2026-12-25')).toBe('fri');
    expect(weekdayShort('2026-12-25')).toBe('Пт');
    expect(weekdayKey('2026-12-27')).toBe('sun');
  });

  it('formats dates for the UI', () => {
    expect(fmtDayMonth('2026-12-25')).toBe('25 декабря');
    expect(fmtDayShort('2026-12-05')).toBe('5 дек');
    expect(fmtDayLongYear('2026-12-25')).toBe('25 декабря 2026');
    expect(fmtDateDots('2026-12-05')).toBe('05.12.2026');
    expect(fmtDateDots('bad')).toBe('—');
    expect(todayIso(new Date(2026, 11, 25, 23, 59))).toBe('2026-12-25');
  });

  it('adds years to range labels only when the range crosses a year boundary', () => {
    expect(fmtDateRange('2026-12-01', '2026-12-26')).toBe('1 дек — 26 дек');
    expect(fmtDateRange('2025-12-28', '2026-12-26')).toBe('28 дек 2025 — 26 дек 2026');
    expect(fmtDateRange('2026-12-31', '2027-01-01')).toBe('31 дек 2026 — 1 янв 2027');
  });
});

describe('health format', () => {
  it('formats decimal numbers and parses comma input', () => {
    expect(parseDecimal('82,6')).toBe(82.6);
    expect(parseDecimal(' 7.5 ')).toBe(7.5);
    expect(parseDecimal('')).toBeNull();
    expect(Number.isNaN(parseDecimal('abc'))).toBe(true);
    expect(decimalInput(82.6)).toBe('82,6');
    expect(decimalInput(null)).toBe('');
    expect(formatNumber(1234.5, 1).replace(/\s/g, ' ')).toBe('1 234,5');
    expect(formatSigned(-1.2, 1)).toBe('−1,2');
    expect(formatSigned(0, 1)).toBe('0,0');
    expect(formatSigned(2.5, 1)).toBe('+2,5');
  });

  it('formats circumferences in cm with one decimal only when needed', () => {
    expect(formatCm(90)).toBe('90 см');
    expect(formatCm(90.04)).toBe('90 см');
    expect(formatCm(90.2)).toBe('90,2 см');
    expect(formatCm(90.5)).toBe('90,5 см');
    expect(formatCm(null)).toBe('—');
    expect(formatCm(undefined)).toBe('—');
  });

  it('handles Russian plurals and clamped percentages', () => {
    expect(plural(1, 'день', 'дня', 'дней')).toBe('день');
    expect(plural(2, 'день', 'дня', 'дней')).toBe('дня');
    expect(plural(5, 'день', 'дня', 'дней')).toBe('дней');
    expect(plural(11, 'день', 'дня', 'дней')).toBe('дней');
    expect(plural(21, 'день', 'дня', 'дней')).toBe('день');
    expect(plural(1, 'тренировка', 'тренировки', 'тренировок')).toBe('тренировка');
    expect(plural(2, 'тренировка', 'тренировки', 'тренировок')).toBe('тренировки');
    expect(plural(5, 'тренировка', 'тренировки', 'тренировок')).toBe('тренировок');
    expect(plural(1, 'упражнение', 'упражнения', 'упражнений')).toBe('упражнение');
    expect(plural(3, 'упражнение', 'упражнения', 'упражнений')).toBe('упражнения');
    expect(plural(12, 'упражнение', 'упражнения', 'упражнений')).toBe('упражнений');
    expect(percent(50, 200)).toBe(25);
    expect(percent(10, 0)).toBe(0);
    expect(percent(300, 200)).toBe(100);
  });
});

describe('health habit logic', () => {
  it('respects start date and weekday schedules', () => {
    const weekdays: HealthHabitSchedule = ['mon', 'wed', 'fri'];
    const h = habit({ schedule: weekdays, startDate: '2026-12-07' });
    expect(scheduledOn(h, '2026-12-06')).toBe(false);
    expect(scheduledOn(h, '2026-12-07')).toBe(true);
    expect(scheduledOn(h, '2026-12-08')).toBe(false);
    expect(scheduleLabel('daily')).toBe('Ежедневно');
    expect(scheduleLabel(weekdays)).toBe('Пн, Ср, Пт');
  });

  it('counts streaks across off-days and ignores unscheduled days', () => {
    const h = habit({
      schedule: ['mon', 'wed', 'fri'],
      startDate: '2026-12-01',
      logs: ['2026-12-07', '2026-12-09', '2026-12-11'],
    });
    expect(currentStreak(h, '2026-12-11')).toBe(3);
    expect(currentStreak(h, '2026-12-12')).toBe(3);
    expect(currentStreak(h, '2026-12-14')).toBe(0);
    expect(bestStreak(h, '2026-12-14')).toBe(3);
  });

  it('requires today for a daily streak and tracks best streak', () => {
    const h = habit({
      startDate: '2026-12-01',
      logs: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05'],
    });
    expect(currentStreak(h, '2026-12-05')).toBe(1);
    expect(bestStreak(h, '2026-12-05')).toBe(3);
    expect(currentStreak(h, '2026-12-06')).toBe(0);
  });

  it('classifies day cells and aggregates adherence', () => {
    const daily = habit({
      startDate: '2026-12-01',
      logs: ['2026-12-01', '2026-12-02'],
    });
    const weekdays = habit({
      id: '00000000-0000-4000-8000-000000000002',
      schedule: ['mon', 'wed', 'fri'],
      startDate: '2026-12-01',
      logs: ['2026-12-07'],
    });
    expect(habitDayState(daily, '2026-12-01')).toBe('done');
    expect(habitDayState(daily, '2026-12-03')).toBe('missed');
    expect(habitDayState(weekdays, '2026-12-08')).toBe('off');
    expect(adherenceFor([daily, weekdays], ['2026-12-01', '2026-12-02', '2026-12-03'])).toBe(33);
    expect(adherenceFor([], ['2026-12-01'])).toBe(0);
    expect(historyDays('2026-12-25', 30)).toHaveLength(30);
    expect(historyDays('2026-12-25', 30)[0]).toBe('2026-11-26');
    expect(todayProgress([daily], '2026-12-02')).toEqual({ scheduled: 1, done: 1, pct: 100 });
    expect(todayProgress([daily], '2026-12-03')).toEqual({ scheduled: 1, done: 0, pct: 0 });
  });
});

describe('health habit validation', () => {
  it('validates name, weekly schedule and start date', () => {
    expect(validateHabitDraft(emptyHabitDraft('2026-12-25'))).toBe('Введите название привычки.');
    expect(
      validateHabitDraft({
        ...emptyHabitDraft('2026-12-25'),
        name: '  Вода  ',
        scheduleType: 'weekdays',
        weekdays: [],
      }),
    ).toBe('Выберите хотя бы один день недели.');
    expect(
      validateHabitDraft({ ...emptyHabitDraft('2026-12-25'), name: 'Вода', startDate: 'bad' }),
    ).toBe('Укажите корректную дату старта.');
    expect(
      validateHabitDraft({
        ...emptyHabitDraft('2026-12-25'),
        name: 'Вода',
        startDate: '2026-12-01',
      }),
    ).toBeNull();
    expect(
      validateHabitDraft({
        ...emptyHabitDraft('2026-12-25'),
        name: 'Вода',
        scheduleType: 'weekdays',
        weekdays: ['mon', 'wed'],
      }),
    ).toBeNull();
  });

  it('checks start date boundaries in habit day state', () => {
    const h = habit({ schedule: ['mon', 'wed'], startDate: '2026-12-07' });
    expect(habitDayState(h, '2026-12-06')).toBe('off');
    expect(habitDayState(h, '2026-12-07')).toBe('missed');
  });
});

describe('health statistics helpers', () => {
  it('sorts measurements newest first without mutating the source', () => {
    const rows = [{ date: '2026-12-20' }, { date: '2026-12-25' }, { date: '2026-12-01' }];
    expect(measurementsNewestFirst(rows).map((row) => row.date)).toEqual([
      '2026-12-25',
      '2026-12-20',
      '2026-12-01',
    ]);
    expect(rows.map((row) => row.date)).toEqual(['2026-12-20', '2026-12-25', '2026-12-01']);
  });

  it('builds range labels and full data-start notes', () => {
    expect(statsRangeLabel({ start: '2026-12-01', end: '2026-12-26' })).toBe('1 дек — 26 дек');
    expect(statsRangeLabel({ start: '2025-12-28', end: '2026-12-26' })).toBe(
      '28 дек 2025 — 26 дек 2026',
    );
    expect(
      statsDataNote({
        start: '2026-11-26',
        end: '2026-12-26',
        dataStart: '2026-12-06',
        truncated: true,
      }),
    ).toBe('Данные с 6 декабря 2026');
    expect(
      statsDataNote({
        start: '2026-12-20',
        end: '2026-12-26',
        dataStart: '2026-12-06',
        truncated: false,
      }),
    ).toBeNull();
    expect(
      statsDataNote({ start: '2026-12-20', end: '2026-12-26', dataStart: null, truncated: true }),
    ).toBeNull();
  });
});

describe('health light activity presets', () => {
  function preset(id: string, focus: string): HealthWorkoutPreset {
    return { id, focus } as unknown as HealthWorkoutPreset;
  }

  it('prefers the static light activity ids in order', () => {
    const presets = [
      preset('workout-06', 'mobility'),
      preset('workout-12', 'mobility'),
      preset('workout-13', 'cardio'),
      preset('workout-01', 'strength'),
    ];
    expect(resolveLightActivityPresets(presets).map((item) => item.id)).toEqual([
      'workout-06',
      'workout-13',
      'workout-12',
    ]);
  });

  it('falls back to mobility/rest presets when the ids are missing', () => {
    const presets = [
      preset('custom-1', 'strength'),
      preset('custom-2', 'mobility'),
      preset('custom-3', 'rest'),
      preset('custom-4', 'mobility'),
    ];
    expect(resolveLightActivityPresets(presets).map((item) => item.id)).toEqual([
      'custom-2',
      'custom-3',
      'custom-4',
    ]);
    expect(resolveLightActivityPresets([])).toEqual([]);
  });
});

describe('health charts', () => {
  const series = [
    { date: '2026-01-01', weightKg: 86 },
    { date: '2026-02-01', weightKg: 85 },
    { date: '2026-03-01', weightKg: 84 },
    { date: '2026-04-15', weightKg: 82 },
  ];

  it('returns null for empty data', () => {
    expect(buildWeightChart([], 80)).toBeNull();
    expect(buildSleepChart([], 7.5)).toBeNull();
  });

  it('builds weight geometry with goal and month ticks for long spans', () => {
    const chart = buildWeightChart(series, 80);
    expect(chart).not.toBeNull();
    expect(chart!.points).toHaveLength(4);
    expect(chart!.points[0]!.value).toBe(86);
    expect(chart!.points[3]!.last).toBe(true);
    expect(chart!.dots.length).toBeGreaterThanOrEqual(2);
    expect(chart!.linePath.startsWith('M')).toBe(true);
    expect(chart!.areaPath.endsWith('Z')).toBe(true);
    expect(chart!.goalY).toBeGreaterThan(chart!.padTop);
    expect(chart!.goalY).toBeLessThan(chart!.height - chart!.padBottom);
    const monthLabels = chart!.xTicks.map((tick) => tick.label);
    expect(monthLabels.length).toBeGreaterThanOrEqual(2);
    expect(monthLabels[0]).toMatch(/^(янв|фев|мар)$/);
  });

  it('uses day labels for short spans', () => {
    const chart = buildWeightChart(
      [
        { date: '2026-12-20', weightKg: 82 },
        { date: '2026-12-25', weightKg: 81.5 },
      ],
      80,
    );
    expect(chart!.xTicks.map((tick) => tick.label)).toEqual(['20 дек', '25 дек']);
  });

  it('buckets long sleep series and computes average', () => {
    const days = dayList('2026-01-01', '2026-06-30');
    const sleepSeries = days.map((date, index) => ({ date, hours: index % 2 === 0 ? 7 : 8 }));
    const buckets = bucketSleepSeries(sleepSeries);
    expect(buckets.length).toBeLessThanOrEqual(96);
    expect(mean([7, 8])).toBe(7.5);
    const chart = buildSleepChart(sleepSeries, 7.5);
    expect(chart).not.toBeNull();
    expect(chart!.bars.length).toBe(buckets.length);
    expect(chart!.average).toBeCloseTo(7.5, 1);
    expect(chart!.xTicks.length).toBeGreaterThanOrEqual(2);
    expect(chart!.bars[chart!.bars.length - 1]!.last).toBe(true);
  });
});

describe('measurement form submission', () => {
  const today = '2026-12-25';

  function fill(overrides: Partial<ReturnType<typeof emptyMeasurementDraft>> = {}) {
    return { ...emptyMeasurementDraft(today), weightKg: '82,6', ...overrides };
  }

  it('validates date, weight, sleep and circumferences', () => {
    expect(buildMeasurementSubmit(fill({ date: '2026-12-26' }), null, null, today)).toEqual({
      error: 'Дата замера не может быть позже сегодняшней.',
    });
    expect(buildMeasurementSubmit(fill({ weightKg: '' }), null, null, today)).toEqual({
      error: 'Укажите вес числом.',
    });
    expect(buildMeasurementSubmit(fill({ weightKg: '10' }), null, null, today)).toEqual({
      error: 'Вес должен быть от 20 до 400 кг.',
    });
    expect(buildMeasurementSubmit(fill({ sleepHours: '25' }), null, null, today)).toEqual({
      error: 'Сон должен быть от 0 до 24 часов.',
    });
    expect(buildMeasurementSubmit(fill({ waistCm: '0' }), null, null, today)).toEqual({
      error: 'Талия, см: значение должно быть больше 0 и не более 300.',
    });
    expect(buildMeasurementSubmit(fill({ note: 'x'.repeat(1001) }), null, null, today)).toEqual({
      error: 'Заметка не должна превышать 1000 символов.',
    });
  });

  it('creates a new measurement with null optional fields when blank', () => {
    const result = buildMeasurementSubmit(
      fill({ sleepHours: '7,5', waistCm: '90', note: '  утро ' }),
      null,
      null,
      today,
    );
    expect(result).toEqual({
      error: null,
      submit: {
        mode: 'put',
        date: today,
        body: {
          weightKg: 82.6,
          sleepHours: 7.5,
          waistCm: 90,
          chestCm: null,
          hipsCm: null,
          armCm: null,
          note: 'утро',
        },
      },
    });
  });

  it('keeps stored values when an existing measurement is submitted untouched', () => {
    const existing = measurement({ date: today });
    const result = buildMeasurementSubmit(
      { ...measurementToDraft(existing), weightKg: '82,6' },
      existing,
      existing,
      today,
    );
    expect(result).toEqual({
      error: null,
      submit: {
        mode: 'put',
        date: today,
        body: {
          weightKg: 82.6,
          sleepHours: 7.5,
          waistCm: 90,
          chestCm: 101,
          hipsCm: 99,
          armCm: 35,
          note: 'Утро',
        },
      },
    });
  });

  it('clears stored optional fields with explicit null when blanked while editing', () => {
    const existing = measurement({ date: today });
    const result = buildMeasurementSubmit(
      { ...measurementToDraft(existing), weightKg: '82,6', sleepHours: '', waistCm: '', note: '' },
      existing,
      existing,
      today,
    );
    expect(result).toEqual({
      error: null,
      submit: {
        mode: 'put',
        date: today,
        body: {
          weightKg: 82.6,
          sleepHours: null,
          waistCm: null,
          chestCm: 101,
          hipsCm: 99,
          armCm: 35,
          note: null,
        },
      },
    });
  });

  it('clears every optional field with explicit null on an edit with all blanks', () => {
    const existing = measurement({ date: today });
    const result = buildMeasurementSubmit(fill({ note: '' }), existing, existing, today);
    expect(result).toEqual({
      error: null,
      submit: {
        mode: 'put',
        date: today,
        body: {
          weightKg: 82.6,
          sleepHours: null,
          waistCm: null,
          chestCm: null,
          hipsCm: null,
          armCm: null,
          note: null,
        },
      },
    });
  });

  it('keeps target-date values when a new form picks a date that already exists', () => {
    const target = measurement({ date: '2026-12-24', sleepHours: 6, waistCm: null });
    const result = buildMeasurementSubmit(fill({ date: '2026-12-24' }), null, target, today);
    expect(result).toMatchObject({
      error: null,
      submit: {
        mode: 'put',
        date: '2026-12-24',
        body: { sleepHours: 6, waistCm: null, chestCm: 101 },
      },
    });
  });

  it('moves a record with PATCH and omits blank optional fields', () => {
    const existing = measurement({ date: '2026-12-20' });
    const result = buildMeasurementSubmit(
      fill({ date: '2026-12-19', sleepHours: '', waistCm: '89', note: '' }),
      existing,
      existing,
      today,
    );
    expect(result).toEqual({
      error: null,
      submit: {
        mode: 'patch',
        originalDate: '2026-12-20',
        body: { date: '2026-12-19', weightKg: 82.6, waistCm: 89 },
      },
    });
  });
});
