import { describe, expect, it } from 'vitest';
import type { FinanceAccountWithBalance, FinanceFxRate, Task, TaskStatus } from '@nexter/contracts';
import {
  aquariumBand,
  averagePerDay,
  bynToUsd,
  endOfToday,
  endOfTodayIso,
  findUsdRate,
  isTaskInTodaySet,
  noteExcerpt,
  dashboardTasksForToday,
  openTasksForToday,
  startOfToday,
  sumSelectedAccountsByn,
  taskProgress,
  usdToByn,
  type TaskLike,
} from './dashboard-utils';

// Local-time fixtures: December 2, 2026 at noon, so the suite never depends on UTC.
const NOW = new Date(2026, 11, 2, 12, 0, 0);

function localIso(year: number, month: number, day: number, hour = 9): string {
  return new Date(year, month, day, hour, 0, 0).toISOString();
}

const TODAY = localIso(2026, 11, 2);
const YESTERDAY = localIso(2026, 11, 1);
const TOMORROW = localIso(2026, 11, 3);

function taskLike(
  status: TaskStatus,
  dueAt: string | null,
  completedAt: string | null = null,
): TaskLike {
  return { status, dueAt, completedAt };
}

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Task',
    description: null,
    status: 'open',
    tags: [],
    images: [],
    dueAt: null,
    dueHasTime: true,
    completedAt: null,
    relatedAssetId: null,
    seriesId: null,
    recurrence: null,
    recurrenceEndsAt: null,
    occurrenceIndex: 0,
    archivedAt: null,
    createdAt: localIso(2026, 11, 1),
    updatedAt: localIso(2026, 11, 1),
    ...overrides,
  };
}

function account(overrides: Partial<FinanceAccountWithBalance> = {}): FinanceAccountWithBalance {
  return {
    id: 'account-1',
    name: 'Account',
    kind: 'card',
    currency: 'BYN',
    openingBalance: '0.00',
    openingDate: '2026-01-01',
    fxRate: '1.00000000',
    creditLimit: null,
    includeInCapital: true,
    sortOrder: 0,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    balance: '0.00',
    balanceBase: '0.00',
    ...overrides,
  };
}

function fxRate(currency: FinanceFxRate['currency'], rate: string): FinanceFxRate {
  return {
    currency,
    rate,
    source: 'nbrb',
    rateDate: '2026-12-02',
    fetchedAt: '2026-12-02T08:00:00.000Z',
    updatedAt: '2026-12-02T08:00:00.000Z',
  };
}

describe('day boundaries', () => {
  it('starts and ends the local day of the supplied date', () => {
    const start = startOfToday(NOW);
    expect(start.getFullYear()).toBe(2026);
    expect(start.getMonth()).toBe(11);
    expect(start.getDate()).toBe(2);
    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);
    expect(start.getSeconds()).toBe(0);
    expect(start.getMilliseconds()).toBe(0);

    const end = endOfToday(NOW);
    expect(end.getFullYear()).toBe(2026);
    expect(end.getMonth()).toBe(11);
    expect(end.getDate()).toBe(2);
    expect(end.getHours()).toBe(23);
    expect(end.getMinutes()).toBe(59);
    expect(end.getSeconds()).toBe(59);
    expect(end.getMilliseconds()).toBe(999);
  });

  it('returns the end of the local day as an ISO string', () => {
    expect(endOfTodayIso(NOW)).toBe(endOfToday(NOW).toISOString());
  });
});

describe('isTaskInTodaySet', () => {
  it('includes an open task due today and an overdue open task', () => {
    expect(isTaskInTodaySet(taskLike('open', TODAY), NOW)).toBe(true);
    expect(isTaskInTodaySet(taskLike('open', YESTERDAY), NOW)).toBe(true);
  });

  it('excludes open tasks due tomorrow or without a due date', () => {
    expect(isTaskInTodaySet(taskLike('open', TOMORROW), NOW)).toBe(false);
    expect(isTaskInTodaySet(taskLike('open', null), NOW)).toBe(false);
  });

  it('excludes an old done task due and completed yesterday', () => {
    expect(isTaskInTodaySet(taskLike('done', YESTERDAY, YESTERDAY), NOW)).toBe(false);
  });

  it('includes done tasks due today or completed today', () => {
    expect(isTaskInTodaySet(taskLike('done', TODAY, YESTERDAY), NOW)).toBe(true);
    expect(isTaskInTodaySet(taskLike('done', YESTERDAY, TODAY), NOW)).toBe(true);
    expect(isTaskInTodaySet(taskLike('done', TODAY, TODAY), NOW)).toBe(true);
  });

  it('excludes cancelled tasks even when they are due today', () => {
    expect(isTaskInTodaySet(taskLike('cancelled', TODAY, null), NOW)).toBe(false);
    expect(isTaskInTodaySet(taskLike('cancelled', YESTERDAY, TODAY), NOW)).toBe(false);
  });
});

describe('taskProgress', () => {
  it('returns zeros for an empty set', () => {
    expect(taskProgress([], NOW)).toEqual({ total: 0, done: 0, percent: 0 });
  });

  it('counts two tasks due today with one done as 50 percent', () => {
    const tasks = [taskLike('open', TODAY), taskLike('done', TODAY, TODAY)];
    expect(taskProgress(tasks, NOW)).toEqual({ total: 2, done: 1, percent: 50 });
  });

  it('rounds one of three to 33 and two of three to 67', () => {
    const oneDone = [
      taskLike('open', TODAY),
      taskLike('open', TODAY),
      taskLike('done', TODAY, TODAY),
    ];
    expect(taskProgress(oneDone, NOW)).toEqual({ total: 3, done: 1, percent: 33 });

    const twoDone = [
      taskLike('open', TODAY),
      taskLike('done', TODAY, TODAY),
      taskLike('done', TODAY, TODAY),
    ];
    expect(taskProgress(twoDone, NOW)).toEqual({ total: 3, done: 2, percent: 67 });
  });

  it('includes overdue open tasks and done-today rows while excluding old done rows', () => {
    const tasks = [
      taskLike('open', YESTERDAY),
      taskLike('done', YESTERDAY, YESTERDAY),
      taskLike('done', TODAY, YESTERDAY),
      taskLike('done', YESTERDAY, TODAY),
      taskLike('cancelled', TODAY, null),
      taskLike('open', TOMORROW),
      taskLike('open', null),
      taskLike('open', TODAY),
    ];
    expect(taskProgress(tasks, NOW)).toEqual({ total: 4, done: 2, percent: 50 });
  });
});

describe('openTasksForToday', () => {
  it('returns only open tasks from the today set in input order', () => {
    const tasks = [
      task({ id: 'overdue', status: 'open', dueAt: YESTERDAY }),
      task({ id: 'old-done', status: 'done', dueAt: YESTERDAY, completedAt: YESTERDAY }),
      task({ id: 'due-today-done', status: 'done', dueAt: TODAY, completedAt: YESTERDAY }),
      task({ id: 'today', status: 'open', dueAt: TODAY }),
      task({ id: 'tomorrow', status: 'open', dueAt: TOMORROW }),
      task({ id: 'cancelled', status: 'cancelled', dueAt: TODAY }),
    ];
    expect(openTasksForToday(tasks, NOW).map((item) => item.id)).toEqual(['overdue', 'today']);
  });

  it('returns an empty array when nothing is open today', () => {
    const tasks = [task({ id: 'done', status: 'done', dueAt: TODAY, completedAt: TODAY })];
    expect(openTasksForToday(tasks, NOW)).toEqual([]);
  });
});

describe('dashboardTasksForToday', () => {
  it('keeps done tasks so the aquarium count is visible in the dashboard list', () => {
    const tasks = [
      task({ id: 'open', status: 'open', dueAt: TODAY }),
      task({ id: 'done', status: 'done', dueAt: TODAY, completedAt: TODAY }),
      task({ id: 'done-tomorrow', status: 'done', dueAt: TOMORROW, completedAt: TODAY }),
      task({ id: 'old-done', status: 'done', dueAt: YESTERDAY, completedAt: YESTERDAY }),
      task({ id: 'tomorrow', status: 'open', dueAt: TOMORROW }),
    ];
    expect(dashboardTasksForToday(tasks, NOW).map((item) => item.id)).toEqual([
      'open',
      'done',
      'done-tomorrow',
    ]);
  });
});

describe('aquariumBand', () => {
  it('maps percent thresholds to bands', () => {
    expect(aquariumBand(0)).toBe('empty');
    expect(aquariumBand(1)).toBe('rose');
    expect(aquariumBand(33)).toBe('rose');
    expect(aquariumBand(34)).toBe('sky');
    expect(aquariumBand(66)).toBe('sky');
    expect(aquariumBand(67)).toBe('teal');
    expect(aquariumBand(99)).toBe('teal');
    expect(aquariumBand(100)).toBe('emerald');
  });
});

describe('sumSelectedAccountsByn', () => {
  it('sums every account already selected by the caller', () => {
    expect(
      sumSelectedAccountsByn([
        account({ id: 'card', kind: 'card', balanceBase: '100.00' }),
        account({ id: 'cash', kind: 'cash', balanceBase: '50.00' }),
        account({ id: 'investment', kind: 'investment', balanceBase: '900.00' }),
        account({ id: 'credit', kind: 'credit', balanceBase: '-20.00' }),
      ]),
    ).toBe('1030.00');
  });

  it('returns 0.00 for an empty selection', () => {
    expect(sumSelectedAccountsByn([])).toBe('0.00');
  });

  it('keeps decimal precision without float drift', () => {
    expect(
      sumSelectedAccountsByn([
        account({ id: 'card', kind: 'card', balanceBase: '0.10' }),
        account({ id: 'cash', kind: 'cash', balanceBase: '0.20' }),
      ]),
    ).toBe('0.30');
  });
});

describe('findUsdRate', () => {
  it('returns the USD rate from the rate list', () => {
    const rates = [fxRate('EUR', '3.4000'), fxRate('USD', '3.0000'), fxRate('CNY', '0.4200')];
    expect(findUsdRate(rates)).toBe('3.0000');
  });

  it('returns null when rates are missing or have no USD entry', () => {
    expect(findUsdRate(null)).toBeNull();
    expect(findUsdRate(undefined)).toBeNull();
    expect(findUsdRate([])).toBeNull();
    expect(findUsdRate([fxRate('EUR', '3.4000')])).toBeNull();
  });
});

describe('usdToByn', () => {
  it('converts USD to BYN with a valid rate', () => {
    expect(usdToByn('10.00', '3.0000')).toBe('30.00');
    expect(usdToByn('0.01', '3.0000')).toBe('0.03');
  });

  it('returns null for a missing or non-positive rate', () => {
    expect(usdToByn('10.00', null)).toBeNull();
    expect(usdToByn('10.00', '0')).toBeNull();
    expect(usdToByn('10.00', '0.0000')).toBeNull();
    expect(usdToByn('10.00', '-3.0000')).toBeNull();
  });

  it('returns null for a malformed non-numeric rate', () => {
    expect(usdToByn('10.00', 'abc')).toBeNull();
  });
});

describe('bynToUsd', () => {
  it('converts BYN to USD with a valid rate', () => {
    expect(bynToUsd('30.00', '3.0000')).toBe('10.00');
  });

  it('returns null for a missing or non-positive rate', () => {
    expect(bynToUsd('30.00', null)).toBeNull();
    expect(bynToUsd('30.00', '0')).toBeNull();
    expect(bynToUsd('30.00', '-3.0000')).toBeNull();
  });

  it('returns null for a malformed non-numeric rate', () => {
    expect(bynToUsd('10.00', 'abc')).toBeNull();
  });
});

describe('averagePerDay', () => {
  it('divides by the elapsed days with two decimals', () => {
    expect(averagePerDay('300.00', 10)).toBe('30.00');
    expect(averagePerDay('100.00', 3)).toBe('33.33');
  });

  it('treats less than one elapsed day as one day', () => {
    expect(averagePerDay('300.00', 0)).toBe('300.00');
    expect(averagePerDay('300.00', -5)).toBe('300.00');
  });
});

describe('noteExcerpt', () => {
  it('collapses whitespace and trims the body', () => {
    expect(noteExcerpt('  Hello\n\nworld  ')).toBe('Hello world');
    expect(noteExcerpt('\t spaced \n out \t')).toBe('spaced out');
  });

  it('does not append an ellipsis when the body fits', () => {
    expect(noteExcerpt('short body')).toBe('short body');
    expect(noteExcerpt('abcdefghij', 10)).toBe('abcdefghij');
  });

  it('truncates long bodies with an ellipsis', () => {
    const longBody = 'word '.repeat(40);
    const excerpt = noteExcerpt(longBody);
    expect(excerpt.endsWith('…')).toBe(true);
    expect(excerpt.length).toBe(120);
    expect(noteExcerpt(longBody, 20)).toBe('word word word word…');
  });
});
