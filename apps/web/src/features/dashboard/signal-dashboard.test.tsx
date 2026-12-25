import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type {
  DashboardSummary,
  FinanceSummary,
  Note,
  Notification,
  Task,
  WatchlistEntry,
} from '@nexter/contracts';
import {
  DASHBOARD_RANGE_TABS,
  SignalDashboard,
  Sparkline,
  chainLabel,
  computeCapitalTotals,
  dashboardRangeLabel,
  dashboardTaskMetaSuffix,
  formatAmount,
  formatAmount0,
  formatDashboardDate,
  formatMonthYear,
  formatSignedByn,
  formatTodayExpenseLine,
  habitDays,
  type SignalDashboardProps,
} from './signal-dashboard';
import { signalMarketTodayQueryKey } from '../trading/signal-market';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...props }: { to: string; children?: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('../watchlist/token-drawer', () => ({ TokenDrawer: () => null }));
vi.mock('../trade/token-trade-drawer', () => ({ TokenTradeDrawer: () => null }));

describe('Signal dashboard helpers', () => {
  it('formats hero amounts with Russian decimals', () => {
    expect(formatAmount('22945.28')).toBe('22\u00a0945,28');
    expect(formatAmount(0)).toBe('0,00');
    expect(formatAmount(null)).toBe('—');
    expect(formatAmount('-1500.50')).toBe('−1\u00a0500,50');
  });

  it('formats finance card and monthly flow amounts with mock precision', () => {
    expect(formatAmount0('1234.56')).toBe('1\u00a0235');
    expect(formatAmount0('0.4')).toBe('0');
    expect(formatAmount0(null)).toBe('—');
    expect(formatTodayExpenseLine('123.40', 5)).toBe(
      'Сегодня потрачено 123,40 BYN · до конца месяца 5 дн.',
    );
    expect(formatTodayExpenseLine(undefined, 0)).toBe(
      'Сегодня потрачено 0,00 BYN · до конца месяца 0 дн.',
    );
  });

  it('signs BYN values with U+2212 and keeps zero neutral', () => {
    expect(formatSignedByn('1260.00')).toMatch(/^\+/);
    expect(formatSignedByn('-260.00')).toMatch(/^−/);
    expect(formatSignedByn('-260.00')).not.toMatch(/^-/);
    expect(formatSignedByn('0.00')).not.toMatch(/^\+/);
    expect(formatSignedByn('1260.00', 0)).toMatch(/^\+1\u00a0260\b/);
    expect(formatSignedByn('-1260.00', 0)).toMatch(/^−1\u00a0260\b/);
  });

  it('maps dashboard range tabs to equity API ranges and labels', () => {
    expect(DASHBOARD_RANGE_TABS).toEqual([
      { value: 'week', label: '7д' },
      { value: 'day', label: '30д' },
      { value: 'quarter', label: '90д' },
      { value: 'month', label: '1г' },
    ]);
    expect(DASHBOARD_RANGE_TABS.some((tab) => tab.value === 'day')).toBe(true);
    expect(dashboardRangeLabel('week')).toBe('за 7 дней');
    expect(dashboardRangeLabel('day')).toBe('за 30 дней');
    expect(dashboardRangeLabel('quarter')).toBe('за 90 дней');
    expect(dashboardRangeLabel('month')).toBe('за год');
  });

  it('marks the first open task as next', () => {
    expect(dashboardTaskMetaSuffix(false, false, true)).toBe(' · следующая');
    expect(dashboardTaskMetaSuffix(false, false, false)).toBe('');
    expect(dashboardTaskMetaSuffix(true, false, false)).toBe(' · выполнено');
    expect(dashboardTaskMetaSuffix(false, true, true)).toBe(' · просрочена · следующая');
  });

  it('sums crypto equity and selected finance accounts in USD and BYN', () => {
    expect(computeCapitalTotals('18642.80', '10756.84', '3.0000')).toEqual({
      totalUsd: '22228.41',
      totalByn: '66685.24',
      rateMissing: false,
    });
  });

  it('keeps finance out of the USD total when the USD rate is missing', () => {
    expect(computeCapitalTotals('18642.80', '10756.84', null)).toEqual({
      totalUsd: '18642.80',
      totalByn: '10756.84',
      rateMissing: true,
    });
    expect(computeCapitalTotals('18642.80', '0.00', '0')).toEqual({
      totalUsd: '18642.80',
      totalByn: '0.00',
      rateMissing: true,
    });
  });

  it('formats header date without the year suffix', () => {
    const date = new Date(2026, 11, 25, 12, 0, 0);
    expect(formatDashboardDate(date)).toBe('Пятница, 25 декабря');
    expect(formatMonthYear(date)).toBe('Декабрь 2026');
  });

  it('maps chain codes to readable network labels', () => {
    expect(chainLabel('bsc')).toBe('BSC');
    expect(chainLabel('ethereum')).toBe('Ethereum');
    expect(chainLabel('tron')).toBe('Tron');
    expect(chainLabel('arbitrum')).toBe('ARBITRUM');
    expect(chainLabel('')).toBe('—');
  });

  it('counts habit days inclusively from the start date', () => {
    const now = new Date(2026, 11, 25, 12, 0, 0);
    expect(habitDays('2026-12-25', now)).toBe(1);
    expect(habitDays('2026-12-20', now)).toBe(6);
  });
});

describe('Signal dashboard Sparkline', () => {
  it('renders a labelled path with a dot for multiple values', () => {
    const html = renderToStaticMarkup(
      <Sparkline values={[10, 12, 11, 14]} tone="positive" label="Динамика капитала" />,
    );
    expect(html).toContain('<svg');
    expect(html).toContain('aria-label="Динамика капитала"');
    expect(html).toContain('<path');
    expect(html).toContain('<circle');
    expect(html).toContain('var(--nx-success)');
  });

  it('is decorative without a label and tolerates single/flat series', () => {
    const html = renderToStaticMarkup(<Sparkline values={[5]} filled={false} />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('aria-label=');
    expect(html).not.toContain('opacity="0.1"');
  });

  it('renders nothing without numeric values', () => {
    expect(renderToStaticMarkup(<Sparkline values={[]} />)).toBe('');
    expect(renderToStaticMarkup(<Sparkline values={[Number.NaN]} />)).toBe('');
  });
});

function dashboardTask(overrides: Partial<Task>): Task {
  return {
    id: 'task-1',
    title: 'Задача',
    description: null,
    status: 'open',
    priority: 2,
    tags: [],
    images: [],
    dueAt: new Date(2026, 11, 26, 9, 0, 0).toISOString(),
    dueHasTime: true,
    completedAt: null,
    relatedAssetId: null,
    seriesId: null,
    recurrence: null,
    recurrenceEndsAt: null,
    occurrenceIndex: 0,
    archivedAt: null,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...overrides,
  } as Task;
}

function marketEntry(id: string, symbol: string, change24hPct: string): WatchlistEntry {
  return {
    id,
    asset: {
      id: `asset-${id}`,
      chainId: 'chain-1',
      chainCode: 'bsc',
      symbol,
      name: `${symbol} token`,
      decimals: 18,
      contractAddress: null,
      coingeckoId: null,
      logoUrl: null,
      isStablecoin: false,
      isCashEquivalent: false,
      isVerified: true,
    },
    groupId: 'group-default',
    groupIds: ['group-default'],
    logoUrl: null,
    thesis: null,
    tags: [],
    twitterUrl: null,
    websiteUrl: null,
    telegramUrl: null,
    discordUrl: null,
    bscContractAddress: null,
    ethereumContractAddress: null,
    investors: [],
    priority: 0,
    swapEnabled: true,
    archivedAt: null,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    priceUsd: '1.23',
    price24hAgoUsd: null,
    change24hPct,
    change7dPct: null,
    change30dPct: null,
    change90dPct: null,
    change1yPct: null,
    marketCapUsd: null,
    sparkline: [],
    priceUpdatedAt: null,
    priceFetchedAt: null,
    priceSource: null,
  } as WatchlistEntry;
}

function dashboardProps(overrides: Record<string, unknown> = {}) {
  const noop = vi.fn();
  return {
    summary: {
      equityUsd: '18642.80',
      totalPnlUsd: '-80.00',
      roiPct: '-0.43',
      activePositionsCount: 2,
      priceUpdatedAt: '2026-12-26T10:00:00.000Z',
      priceFetchedAt: '2026-12-26T10:00:00.000Z',
    } as DashboardSummary,
    summaryLoading: false,
    summaryError: undefined as string | undefined,
    onRetrySummary: noop,
    finance: {
      incomeBase: '1234.00',
      expenseBase: '567.00',
      netBase: '-260.00',
      todayExpenseBase: '123.40',
      months: [
        { month: '2026-11', incomeBase: '100.00', expenseBase: '50.00' },
        { month: '2026-12', incomeBase: '200.00', expenseBase: '80.00' },
      ],
    } as FinanceSummary,
    financeLoading: false,
    financeError: undefined as string | undefined,
    onRetryFinance: noop,
    selectedAccounts: [],
    totalAccountsCount: 1,
    emptyAccountSelection: false,
    usdRate: '3.0000',
    tasks: [
      dashboardTask({ id: 'task-1', title: 'Первая' }),
      dashboardTask({ id: 'task-2', title: 'Вторая' }),
      dashboardTask({ id: 'task-3', title: 'Готовая', status: 'done' }),
    ],
    tasksLoading: false,
    taskError: undefined as string | undefined,
    onRetryTasks: noop,
    onOpenTask: noop,
    onNewTask: noop,
    onToggleTask: noop,
    onDeleteTask: noop,
    taskBusy: false,
    habits: [],
    habitsLoading: false,
    habitsError: undefined as string | undefined,
    onRetryHabits: noop,
    showArchivedHabits: false,
    onToggleArchivedHabits: noop,
    onOpenHabit: noop,
    onResetHabit: noop,
    onRestoreHabit: noop,
    onDeleteHabit: noop,
    habitBusy: false,
    notes: [] as Note[],
    notesLoading: false,
    notesError: undefined as string | undefined,
    onRetryNotes: noop,
    onOpenNote: noop,
    onNewNote: noop,
    onTogglePin: noop,
    notifications: [
      {
        id: 'n-1',
        type: 'system',
        title: 'Заголовок',
        body: 'Тело',
        href: null,
        payload: {},
        readAt: null,
        createdAt: '2026-12-26T10:00:00.000Z',
      } as Notification,
    ],
    unreadCount: 1,
    notificationsLoading: false,
    notificationsError: undefined as string | undefined,
    onRetryNotifications: noop,
    onReadAllNotifications: noop,
    readingNotifications: false,
    onOpenAllNotifications: noop,
    onNewOperation: noop,
    error: null as string | null,
    ...overrides,
  };
}

function renderDashboard(client: QueryClient, overrides: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <SignalDashboard {...(dashboardProps(overrides) as unknown as SignalDashboardProps)} />
    </QueryClientProvider>,
  );
}

function marketClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  client.setQueryData(['watchlist-groups'], {
    groups: [
      {
        id: 'group-default',
        name: 'Избранное',
        sortOrder: 0,
        isDefault: true,
        entryCount: 9,
        createdAt: '2026-12-20T00:00:00.000Z',
        updatedAt: '2026-12-20T00:00:00.000Z',
      },
    ],
  });
  const entries = [
    marketEntry('e1', 'TOK1', '-5.0'),
    marketEntry('e2', 'TOK2', '10.0'),
    marketEntry('e3', 'TOK3', '1.0'),
    marketEntry('e4', 'TOK4', '2.0'),
    marketEntry('e5', 'TOK5', '3.0'),
    marketEntry('e6', 'TOK6', '4.0'),
    marketEntry('e7', 'TOK7', '5.0'),
    marketEntry('e8', 'TOK8', '99.0'),
  ];
  client.setQueryData(signalMarketTodayQueryKey('group-default'), {
    data: entries,
    page: { hasMore: false, nextCursor: null },
  });
  return client;
}

describe('SignalDashboard rendered regression', () => {
  it('renders 7д/30д/90д/1г tabs with 30д active by default', () => {
    const html = renderDashboard(
      new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    );
    expect(html).toContain('data-range="week"');
    expect(html).toContain('data-range="day"');
    expect(html).toContain('data-range="quarter"');
    expect(html).toContain('data-range="month"');
    expect(html).toContain('>7д<');
    expect(html).toContain('>30д<');
    expect(html).toContain('>90д<');
    expect(html).toContain('>1г<');
    expect(html).toMatch(/data-range="day"[^>]*aria-selected="true"/);
    expect(html).toMatch(/data-range="week"[^>]*aria-selected="false"/);
  });

  it('shows finance today expense, zero-decimal card values and pending read-all label', () => {
    const html = renderDashboard(
      new QueryClient({ defaultOptions: { queries: { retry: false } } }),
      { readingNotifications: true },
    );
    expect(html).toContain('Сегодня потрачено 123,40 BYN · до конца месяца');
    expect(html).toContain('+1\u00a0234 BYN');
    expect(html).toContain('−567 BYN');
    expect(html).toContain('−260\u00a0BYN');
    expect(html).toContain('Отмечаю…');
    expect(html).not.toContain('Очищаю…');
  });

  it('marks only the first open task as следующая', () => {
    const html = renderDashboard(
      new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    );
    expect(html.match(/ · следующая/g)).toHaveLength(1);
    const first = html.slice(
      html.indexOf('data-task-id="task-1"'),
      html.indexOf('data-task-id="task-2"'),
    );
    const second = html.slice(
      html.indexOf('data-task-id="task-2"'),
      html.indexOf('data-task-id="task-3"'),
    );
    const done = html.slice(html.indexOf('data-task-id="task-3"'));
    expect(first).toContain(' · следующая');
    expect(second).not.toContain('следующая');
    expect(done).toContain(' · выполнено');
    expect(done).not.toContain('следующая');
  });

  it('keeps seven market tiles in watchlist order without 24h sorting', () => {
    const html = renderDashboard(marketClient());
    expect(html.match(/fa-market-tile/g)).toHaveLength(7);
    expect(html.indexOf('>TOK1<')).toBeGreaterThan(-1);
    expect(html.indexOf('>TOK1<')).toBeLessThan(html.indexOf('>TOK2<'));
    expect(html.indexOf('>TOK2<')).toBeLessThan(html.indexOf('>TOK3<'));
    expect(html).toContain('>TOK7<');
    expect(html).not.toContain('>TOK8<');
    expect(html).toContain('Топ-7 из Избранного');
  });

  it('shows a safe capital fallback instead of 0,00 $ when summary is missing', () => {
    const html = renderDashboard(
      new QueryClient({ defaultOptions: { queries: { retry: false } } }),
      { summary: undefined, summaryError: 'Не удалось загрузить капитал' },
    );
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(text).toContain('Не удалось загрузить капитал');
    expect(text).toContain('Крипто-портфель — $');
    expect(text).not.toContain('Крипто-портфель 0,00');
    expect(text).toContain('— PL за всё время');
  });
});
