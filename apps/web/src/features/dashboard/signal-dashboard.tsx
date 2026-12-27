import { TokenDrawer } from '../watchlist/token-drawer';
import { TokenTradeDrawer } from '../trade/token-trade-drawer';
import { closedTradePnl } from '../notifications/notification-pnl';
import { sumSelectedAccountsByn } from './dashboard-utils';
import {
  fetchSignalMarketToday,
  signalMarketTodayEntries,
  signalMarketTodayQueryKey,
} from '../trading/signal-market';
import {
  fetchEquitySeries,
  fetchTradingBots,
  fetchWatchlistGroups,
  updateWatchlist,
} from '@/lib/api';
import {
  formatByn,
  formatDateTime,
  formatPct,
  formatPrice,
  formatSignedUsd,
  pluralizeRu,
} from '@/lib/format';
import { isTaskOverdue, taskTimeLabel } from '@/lib/tasks';
import { cn } from '@/lib/utils';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Decimal } from 'decimal.js';
import { useMemo, useState, type CSSProperties } from 'react';
import type {
  Asset,
  DashboardSummary,
  EquitySeriesRange,
  FinanceAccountWithBalance,
  FinanceSummary,
  Habit,
  Note,
  Notification,
  Task,
  WatchlistEntry,
} from '@nexter/contracts';

const amountFormatter = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const amountFormatter0 = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const bynFormatter0 = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'BYN',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const clockFormatter = new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit',
  minute: '2-digit',
});

const shortMonthFormatter = new Intl.DateTimeFormat('ru-RU', { month: 'short' });

function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Plain number with two decimals (no currency symbol) for large airy hero figures. */
export function formatAmount(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return '—';
  return amountFormatter.format(number).replace('-', '−');
}

/** Mock finance precision for income/expense and monthly flow: whole BYN. */
export function formatAmount0(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return '—';
  return amountFormatter0.format(number).replace('-', '−');
}

export function formatSignedByn(value: string | null | undefined, digits: 0 | 2 = 2): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  const formatted =
    digits === 0 ? bynFormatter0.format(Math.abs(number)) : formatByn(Math.abs(number));
  const sign = number > 0 ? '+' : number < 0 ? '−' : '';
  return `${sign}${formatted}`;
}

export function formatTodayExpenseLine(
  todayExpenseBase: string | null | undefined,
  daysLeftInMonth: number,
): string {
  return `Сегодня потрачено ${formatAmount(todayExpenseBase ?? '0.00')} BYN · до конца месяца ${daysLeftInMonth} дн.`;
}

export const DASHBOARD_RANGE_TABS: ReadonlyArray<{ value: EquitySeriesRange; label: string }> = [
  { value: 'week', label: '7д' },
  { value: 'day', label: '30д' },
  { value: 'quarter', label: '90д' },
  { value: 'month', label: '1г' },
];

export function dashboardRangeLabel(range: EquitySeriesRange): string {
  switch (range) {
    case 'week':
      return 'за 7 дней';
    case 'day':
      return 'за 30 дней';
    case 'quarter':
      return 'за 90 дней';
    case 'month':
      return 'за год';
    case 'hour':
      return 'за 24 часа';
  }
}

export function dashboardTaskMetaSuffix(done: boolean, overdue: boolean, next: boolean): string {
  const parts: string[] = [];
  if (done) parts.push('выполнено');
  else if (overdue) parts.push('просрочена');
  if (!done && next) parts.push('следующая');
  return parts.length > 0 ? ` · ${parts.join(' · ')}` : '';
}

export function computeCapitalTotals(
  equityUsd: string,
  financeByn: string,
  usdRate: string | null,
): { totalUsd: string; totalByn: string; rateMissing: boolean } {
  const equity = new Decimal(equityUsd || '0');
  const finance = new Decimal(financeByn || '0');
  let rate: Decimal | null = null;
  if (usdRate) {
    try {
      const parsed = new Decimal(usdRate);
      if (parsed.isFinite() && parsed.gt(0)) rate = parsed;
    } catch {
      rate = null;
    }
  }
  if (!rate) {
    return {
      totalUsd: equity.toFixed(2),
      totalByn: finance.toFixed(2),
      rateMissing: true,
    };
  }
  return {
    totalUsd: equity.plus(finance.div(rate)).toFixed(2),
    totalByn: finance.plus(equity.times(rate)).toFixed(2),
    rateMissing: false,
  };
}

export function formatDashboardDate(date: Date = new Date()): string {
  const weekday = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return capitalize(weekday);
}

export function formatMonthYear(date: Date = new Date()): string {
  return capitalize(
    new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' })
      .format(date)
      .replace(/\s*г\.$/, ''),
  );
}

function formatClock(iso: string | null | undefined, fallback: Date): string {
  const date = iso ? new Date(iso) : fallback;
  if (Number.isNaN(date.getTime())) return clockFormatter.format(fallback);
  return clockFormatter.format(date);
}

function formatFeedTime(iso: string, now: Date): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  if (date.toDateString() === now.toDateString()) return clockFormatter.format(date);
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(date);
}

function shortMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return monthKey;
  return shortMonthFormatter.format(new Date(year, month - 1, 1)).replace('.', '');
}

export function chainLabel(chainCode: string): string {
  switch (chainCode) {
    case 'bsc':
      return 'BSC';
    case 'ethereum':
      return 'Ethereum';
    case 'tron':
      return 'Tron';
    case 'monad':
      return 'Monad';
    default:
      return chainCode ? chainCode.toUpperCase() : '—';
  }
}

export function habitDays(startedOn: string, now: Date = new Date()): number {
  const start = new Date(`${startedOn}T12:00:00`);
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  const todayDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (!Number.isFinite(startDay)) return 1;
  return Math.max(1, Math.floor((todayDay - startDay) / 86_400_000) + 1);
}

type SparkTone = 'primary' | 'positive' | 'negative';

/** Lightweight inline sparkline helper kept for the dashboard unit tests. */
export function Sparkline({
  values,
  tone = 'primary',
  width = 160,
  height = 44,
  filled = true,
  label,
}: {
  values: number[];
  tone?: SparkTone;
  width?: number;
  height?: number;
  filled?: boolean;
  label?: string;
}) {
  const finite = values.filter((value) => Number.isFinite(value));
  if (finite.length === 0) return null;
  const points = finite.length === 1 ? [finite[0]!, finite[0]!] : finite;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const pad = 2;
  const coords = points.map((value, index) => {
    const x = points.length > 1 ? (index / (points.length - 1)) * width : 0;
    const y = height - pad - ((value - min) / range) * (height - pad * 2);
    return [Number(x.toFixed(2)), Number(y.toFixed(2))] as const;
  });
  const line = coords.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x},${y}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  const color =
    tone === 'positive'
      ? 'var(--nx-success)'
      : tone === 'negative'
        ? 'var(--nx-danger)'
        : 'var(--nx-primary)';
  const last = coords[coords.length - 1]!;
  return (
    <svg
      className="sd-spark"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ color }}
    >
      {filled ? <path d={area} fill="currentColor" opacity="0.1" /> : null}
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last[0]} cy={last[1]} r="2.1" fill="currentColor" />
    </svg>
  );
}

const ICON_PATHS: Record<string, string[]> = {
  plus: ['M12 5.5v13M5.5 12h13'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  note: ['M6 3.5h8l4 4v13H6z', 'M14 3.5v4.5h4.5', 'M9 12.5h6.5M9 16h4.5'],
  swap: ['M4 8.5h15M15.5 5l3.5 3.5-3.5 3.5', 'M20 15.5H5M8.5 12L5 15.5 8.5 19'],
  chevron: ['M9.5 6l6 6-6 6'],
  info: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M12 11v6M12 7.5h.01'],
  arrowUp: ['M7 17L17 7M9 7h8v8'],
  arrowDown: ['M17 7L7 17M15 17H7V9'],
  pin: ['M9 4h6l-1 6 3 3H7l3-3z', 'M12 13v7'],
};

function FaIcon({ name, size = 14 }: { name: keyof typeof ICON_PATHS; size?: number }) {
  return (
    <svg
      className="ic"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]!.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Mock-style polyline chart (fa-chart-svg / fa-chart-svg spark). */
function MockLine({
  values,
  width,
  height,
  color,
  dot = false,
  spark = false,
  preserve = false,
  strokeWidth,
}: {
  values: number[];
  width: number;
  height: number;
  color: string;
  dot?: boolean;
  spark?: boolean;
  preserve?: boolean;
  strokeWidth?: number;
}) {
  if (values.length === 0) return null;
  const points = values.length === 1 ? [values[0]!, values[0]!] : values;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const pad = 2;
  const coords = points.map((value, index) => {
    const x = (index / (points.length - 1)) * width;
    const y = height - pad - ((value - min) / range) * (height - pad * 2);
    return [Number(x.toFixed(1)), Number(y.toFixed(1))] as const;
  });
  const last = coords[coords.length - 1]!;
  return (
    <svg
      className={spark ? 'fa-chart-svg spark' : 'fa-chart-svg'}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio={preserve ? 'none' : undefined}
      aria-hidden="true"
    >
      <polyline
        points={coords.map(([x, y]) => `${x},${y}`).join(' ')}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth ?? (spark ? 1.6 : 2)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {dot ? <circle cx={last[0]} cy={last[1]} r="3" fill={color} /> : null}
    </svg>
  );
}

const FALLBACK_COLORS = ['#1f4fff', '#9945ff', '#f7931a', '#2a5ada', '#0ea5e9', '#0b7359'];
const TOKEN_COLORS: Record<string, string> = {
  SOL: '#9945ff',
  BTC: '#f7931a',
  LINK: '#2a5ada',
  ETH: '#627eea',
  BASED: '#6d5bff',
  DOGE: '#c2a633',
  POP: '#0ea5e9',
};

function tokenColor(symbol: string): string {
  if (TOKEN_COLORS[symbol]) return TOKEN_COLORS[symbol]!;
  let hash = 0;
  for (const char of symbol) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length]!;
}

export interface SignalDashboardProps {
  summary?: DashboardSummary;
  summaryLoading: boolean;
  summaryError?: string;
  onRetrySummary: () => void;
  finance?: FinanceSummary;
  financeLoading: boolean;
  financeError?: string;
  onRetryFinance: () => void;
  selectedAccounts: FinanceAccountWithBalance[];
  totalAccountsCount: number;
  emptyAccountSelection: boolean;
  usdRate: string | null;
  tasks: Task[];
  tasksLoading: boolean;
  taskError?: string;
  onRetryTasks: () => void;
  onOpenTask: (task: Task) => void;
  onNewTask: () => void;
  onToggleTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  taskBusy: boolean;
  habits: Habit[];
  habitsLoading: boolean;
  habitsError?: string;
  onRetryHabits: () => void;
  showArchivedHabits: boolean;
  onToggleArchivedHabits: () => void;
  onOpenHabit: (habit?: Habit) => void;
  onResetHabit: (habit: Habit) => void;
  onRestoreHabit: (habit: Habit) => void;
  onDeleteHabit: (habit: Habit) => void;
  habitBusy: boolean;
  notes: Note[];
  notesLoading: boolean;
  notesError?: string;
  onRetryNotes: () => void;
  onOpenNote: (note: Note) => void;
  onNewNote: () => void;
  onTogglePin: (note: Note) => void;
  notifications: Notification[];
  unreadCount: number;
  notificationsLoading: boolean;
  notificationsError?: string;
  onRetryNotifications: () => void;
  onReadAllNotifications: () => void;
  readingNotifications: boolean;
  onOpenAllNotifications: () => void;
  onNewOperation: () => void;
  error?: string | null;
}

export function SignalDashboard(props: SignalDashboardProps) {
  const {
    summary,
    summaryLoading,
    summaryError,
    onRetrySummary,
    finance,
    financeLoading,
    financeError,
    onRetryFinance,
    selectedAccounts,
    totalAccountsCount,
    emptyAccountSelection,
    usdRate,
    tasks,
    tasksLoading,
    taskError,
    onRetryTasks,
    onOpenTask,
    onNewTask,
    onToggleTask,
    taskBusy,
    notes,
    notesLoading,
    notesError,
    onRetryNotes,
    onOpenNote,
    onNewNote,
    notifications,
    unreadCount,
    notificationsLoading,
    notificationsError,
    onRetryNotifications,
    onReadAllNotifications,
    readingNotifications,
    onNewOperation,
    error,
  } = props;

  const queryClient = useQueryClient();
  const now = new Date();
  const [range, setRange] = useState<EquitySeriesRange>('day');
  const [marketToken, setMarketToken] = useState<WatchlistEntry | null>(null);
  const [buyTarget, setBuyTarget] = useState<{
    asset: Asset;
    marketPriceUsd: string | null;
  } | null>(null);

  const botsQuery = useQuery({
    queryKey: ['dashboard-bots'],
    queryFn: () => fetchTradingBots(false),
    staleTime: 60_000,
  });
  const seriesQuery = useQuery({
    queryKey: ['dashboard-equity-series', range],
    queryFn: () => fetchEquitySeries(range),
    staleTime: 60_000,
  });
  const groupsQuery = useQuery({
    queryKey: ['watchlist-groups'],
    queryFn: fetchWatchlistGroups,
    staleTime: 60_000,
  });
  const defaultGroupId = groupsQuery.data?.groups.find((group) => group.isDefault)?.id ?? null;
  const marketQuery = useQuery({
    queryKey: signalMarketTodayQueryKey(defaultGroupId),
    queryFn: () => fetchSignalMarketToday(defaultGroupId),
    enabled: !groupsQuery.isPending,
    staleTime: 60_000,
  });

  const changeGroupsMutation = useMutation({
    mutationFn: ({ id, groupIds }: { id: string; groupIds: string[] }) =>
      updateWatchlist(id, { groupIds }),
    onSuccess: (updated) => {
      setMarketToken(updated);
      void queryClient.invalidateQueries({ queryKey: ['signal-market-today'] });
    },
  });
  const swapMutation = useMutation({
    mutationFn: ({ id, swapEnabled }: { id: string; swapEnabled: boolean }) =>
      updateWatchlist(id, { swapEnabled }),
    onSuccess: (updated) => {
      setMarketToken(updated);
      void queryClient.invalidateQueries({ queryKey: ['signal-market-today'] });
    },
  });

  const financeByn = sumSelectedAccountsByn(selectedAccounts);
  const equityUsd = summary?.equityUsd ?? '0.00';
  const totals = computeCapitalTotals(equityUsd, financeByn, usdRate);
  const capitalNumber = Number(totals.totalUsd);
  const financeNonZero = Number(financeByn) !== 0;

  const seriesValues = useMemo(
    () =>
      (seriesQuery.data?.points ?? [])
        .map((point) => Number(point.equityUsd))
        .filter((value) => Number.isFinite(value)),
    [seriesQuery.data],
  );
  const hasSeries = seriesValues.length >= 2;
  const shiftedSeries = useMemo(() => {
    if (!hasSeries) return [];
    const lastRaw = seriesValues[seriesValues.length - 1]!;
    const shift = capitalNumber - lastRaw;
    return seriesValues.map((value) => value + shift);
  }, [capitalNumber, hasSeries, seriesValues]);
  const seriesDeltaPct = useMemo(() => {
    if (!hasSeries || shiftedSeries.length < 2) return null;
    const first = shiftedSeries[0]!;
    return Number.isFinite(first) && first !== 0
      ? ((shiftedSeries[shiftedSeries.length - 1]! - first) / first) * 100
      : null;
  }, [hasSeries, shiftedSeries]);
  const seriesMin = hasSeries ? Math.min(...shiftedSeries) : null;
  const seriesMax = hasSeries ? Math.max(...shiftedSeries) : null;
  const rangeLabel = dashboardRangeLabel(range);

  const bots = botsQuery.data?.data ?? [];
  const runningBots = bots.filter((bot) => bot.status === 'running').length;
  const botsToday = bots
    .reduce((sum, bot) => sum.plus(new Decimal(bot.todayStats?.plUsd ?? '0')), new Decimal(0))
    .toFixed(2);

  const monthCount = selectedAccounts.length;
  const monthLabel = formatMonthYear(now);
  const financeTitle = `Финансы · ${monthLabel}${
    emptyAccountSelection
      ? ''
      : totalAccountsCount > 0 && monthCount !== totalAccountsCount
        ? ` · ${monthCount} из ${totalAccountsCount} счетов`
        : ''
  }`;

  const months = (finance?.months ?? []).slice(-6);
  const maxMonth = Math.max(
    1,
    ...months.map((month) =>
      Math.max(Number(month.incomeBase) || 0, Number(month.expenseBase) || 0),
    ),
  );
  const daysLeftInMonth = Math.max(
    0,
    new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate(),
  );

  const marketEntries = signalMarketTodayEntries(marketQuery.data?.data ?? []);
  const doneToday = tasks.filter((task) => task.status === 'done').length;
  const todayTasks = tasks.slice(0, 5);
  const nextTaskId = tasks.find((task) => task.status !== 'done')?.id ?? null;

  const sortedNotes = useMemo(
    () =>
      [...notes].sort(
        (a, b) =>
          Number(b.pinned) - Number(a.pinned) ||
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      ),
    [notes],
  );
  const shownNotes = sortedNotes.slice(0, 4);
  const pinnedCount = sortedNotes.filter((note) => note.pinned).length;
  const notesSubtitle = `${sortedNotes.length} ${pluralizeRu(
    sortedNotes.length,
    'заметка',
    'заметки',
    'заметок',
  )} · ${pinnedCount} закреплено`;

  const updatedLabel = formatClock(summary?.priceUpdatedAt ?? summary?.priceFetchedAt, now);

  function refreshAfterTrade() {
    void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    void queryClient.invalidateQueries({ queryKey: ['portfolio-token-summaries'] });
    void queryClient.invalidateQueries({ queryKey: ['signal-market-today'] });
  }

  return (
    <div className="fa-page">
      <div className="view-head">
        <div>
          <div className="eyebrow">Dashboard</div>
          <h1 className="display-title">Капитал</h1>
        </div>
        <div className="head-side">
          <div className="head-meta">
            {formatDashboardDate(now)} · данные на {updatedLabel} · {monthLabel}
          </div>
          <div className="range-tabs" role="tablist" aria-label="Период">
            {DASHBOARD_RANGE_TABS.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                data-range={item.value}
                aria-selected={range === item.value}
                className={range === item.value ? 'active' : ''}
                onClick={() => setRange(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error ? (
        <div className="fa-inline-note" role="alert">
          <FaIcon name="info" size={14} />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="fa-dash-top">
        <section className="fa-card">
          {summaryLoading ? (
            <div className="fa-empty" aria-label="Загрузка капитала">
              Загрузка капитала…
            </div>
          ) : summaryError ? (
            <div className="fa-empty" role="alert">
              <span>{summaryError}</span>
              <button type="button" className="fa-btn sm" onClick={onRetrySummary}>
                Повторить
              </button>
            </div>
          ) : (
            <>
              <div className="fa-hero-compact">
                <div>
                  <div className="fa-small fa-muted" style={{ marginBottom: 5 }}>
                    Совокупный капитал
                  </div>
                  <div
                    className="fa-hero-num"
                    aria-label={`Совокупный капитал ${formatAmount(totals.totalUsd)} $`}
                  >
                    {formatAmount(totals.totalUsd)} <small>$</small>
                  </div>
                  <div className="fa-hero-meta">
                    {seriesDeltaPct !== null ? (
                      <>
                        <span className={cn('delta', seriesDeltaPct >= 0 ? 'pos' : 'neg')}>
                          <FaIcon name={seriesDeltaPct >= 0 ? 'arrowUp' : 'arrowDown'} size={13} />{' '}
                          {formatPct(seriesDeltaPct.toFixed(2))}
                        </span>
                        <span className="fa-muted">{rangeLabel}</span>
                        <span className="dot-sep">·</span>
                      </>
                    ) : null}
                    {totals.rateMissing && financeNonZero ? (
                      <span className="fa-muted">
                        курс USD не задан — финансы не включены в итог
                      </span>
                    ) : (
                      <span className="fa-muted">≈ {formatAmount(totals.totalByn)} BYN</span>
                    )}
                    <span className="dot-sep">·</span>
                    <span className="fa-muted">обновлено в {updatedLabel}</span>
                  </div>
                </div>
                <div style={{ minWidth: 180, maxWidth: 260, width: '32%', textAlign: 'right' }}>
                  {hasSeries ? (
                    <>
                      <MockLine
                        values={shiftedSeries}
                        width={250}
                        height={68}
                        color="var(--cobalt)"
                        dot
                        preserve
                        strokeWidth={2}
                      />
                      <div className="fa-small fa-muted" style={{ marginTop: 4 }}>
                        {formatAmount(seriesMin ?? 0)} — {formatAmount(seriesMax ?? 0)} $
                      </div>
                    </>
                  ) : (
                    <div className="fa-small fa-muted">
                      {seriesQuery.isPending
                        ? 'Загрузка динамики…'
                        : 'Динамика появится после первых снимков'}
                    </div>
                  )}
                </div>
              </div>
              <div className="fa-dash-stats">
                <div className="fa-dash-stat">
                  <small>Крипто-портфель</small>
                  <b>{formatAmount(summary?.equityUsd)} $</b>
                </div>
                <div className="fa-dash-stat">
                  <small>
                    Финансы
                    {financeTitle.includes(' из ')
                      ? financeTitle.slice(financeTitle.indexOf(' · '))
                      : ''}
                  </small>
                  <b>{formatAmount(financeByn)} BYN</b>
                </div>
                <div className="fa-dash-stat">
                  <small>PL крипты за всё время</small>
                  <b
                    className={cn(
                      Number(summary?.totalPnlUsd ?? 0) > 0
                        ? 'pos'
                        : Number(summary?.totalPnlUsd ?? 0) < 0
                          ? 'neg'
                          : undefined,
                    )}
                  >
                    {formatSignedUsd(summary?.totalPnlUsd)}
                    {summary?.roiPct ? ` · ${formatPct(summary.roiPct)}` : ''}
                  </b>
                </div>
                <div className="fa-dash-stat">
                  <small>Чистый поток месяца</small>
                  <b
                    className={cn(
                      Number(finance?.netBase ?? 0) > 0
                        ? 'pos'
                        : Number(finance?.netBase ?? 0) < 0
                          ? 'neg'
                          : undefined,
                    )}
                  >
                    {formatSignedByn(finance?.netBase ?? '0.00', 0)}
                  </b>
                </div>
              </div>
            </>
          )}
          <div className="fa-dash-actions">
            <button type="button" className="fa-btn" onClick={onNewOperation}>
              <FaIcon name="plus" /> Новая операция
            </button>
            <button type="button" className="fa-btn" onClick={onNewTask}>
              <FaIcon name="check" /> Задача
            </button>
            <button type="button" className="fa-btn" onClick={onNewNote}>
              <FaIcon name="note" /> Заметка
            </button>
            <Link className="fa-btn" to="/trading/journal">
              <FaIcon name="swap" /> Журнал Trading
            </Link>
          </div>
        </section>

        <section className="fa-card">
          <div className="fa-card-head">
            <div>
              <h3>Портфель и финансы</h3>
              <small>
                {runningBots}{' '}
                {pluralizeRu(runningBots, 'paper-робот', 'paper-робота', 'paper-роботов')} ·{' '}
                {summary?.activePositionsCount ?? 0}{' '}
                {pluralizeRu(summary?.activePositionsCount ?? 0, 'позиция', 'позиции', 'позиций')} ·{' '}
                {monthCount} {pluralizeRu(monthCount, 'счёт', 'счёта', 'счетов')}
              </small>
            </div>
            <Link className="fa-btn sm" to="/trading">
              Trading <FaIcon name="chevron" size={12} />
            </Link>
          </div>
          <div className="fa-grid-2" style={{ gap: 10 }}>
            <div style={{ background: 'var(--ice)', borderRadius: 12, padding: '12px 13px' }}>
              <div className="fa-small fa-muted">Крипто-портфель</div>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 24,
                  fontWeight: 400,
                  letterSpacing: '-.02em',
                  marginTop: 3,
                }}
              >
                {formatAmount(summary?.equityUsd)}{' '}
                <small style={{ fontSize: 12, color: 'var(--muted)' }}>$</small>
              </div>
              <div className="fa-small" style={{ marginTop: 5 }}>
                <span
                  className={cn(
                    Number(summary?.totalPnlUsd ?? 0) > 0
                      ? 'pos'
                      : Number(summary?.totalPnlUsd ?? 0) < 0
                        ? 'neg'
                        : undefined,
                  )}
                >
                  {formatSignedUsd(summary?.totalPnlUsd)}
                </span>{' '}
                <span className="fa-muted">PL за всё время</span>
              </div>
              <div style={{ marginTop: 8 }}>
                {hasSeries ? (
                  <MockLine
                    values={shiftedSeries.slice(-12)}
                    width={150}
                    height={30}
                    color="var(--cobalt)"
                    spark
                    strokeWidth={1.6}
                  />
                ) : null}
              </div>
            </div>
            <div style={{ background: 'var(--lavender)', borderRadius: 12, padding: '12px 13px' }}>
              <div className="fa-small fa-muted">{financeTitle}</div>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 24,
                  fontWeight: 400,
                  letterSpacing: '-.02em',
                  marginTop: 3,
                }}
              >
                {formatAmount(financeByn)}{' '}
                <small style={{ fontSize: 12, color: 'var(--muted)' }}>BYN</small>
              </div>
              <div className="fa-small" style={{ marginTop: 5 }}>
                {emptyAccountSelection || monthCount === 0 ? (
                  <span className="fa-muted">Выберите счета в настройках</span>
                ) : (
                  <>
                    <span
                      className={cn(
                        Number(finance?.netBase ?? 0) > 0
                          ? 'pos'
                          : Number(finance?.netBase ?? 0) < 0
                            ? 'neg'
                            : undefined,
                      )}
                    >
                      {formatSignedByn(finance?.netBase ?? '0.00', 0)}
                    </span>{' '}
                    <span className="fa-muted">чистый поток</span>
                  </>
                )}
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: 5,
                  height: 30,
                  marginTop: 8,
                }}
              >
                {months.length > 0 ? (
                  months.map((month) => {
                    const incomeH = Math.max(
                      4,
                      Math.round(((Number(month.incomeBase) || 0) / maxMonth) * 26),
                    );
                    const expenseH = Math.max(
                      4,
                      Math.round(((Number(month.expenseBase) || 0) / maxMonth) * 26),
                    );
                    return (
                      <span key={month.month} style={{ display: 'contents' }}>
                        <i
                          style={{
                            flex: 1,
                            display: 'block',
                            borderRadius: '3px 3px 1px 1px',
                            background: 'var(--cobalt)',
                            height: incomeH,
                            opacity: 0.75,
                          }}
                        />
                        <i
                          style={{
                            flex: 1,
                            display: 'block',
                            borderRadius: '3px 3px 1px 1px',
                            background: 'var(--danger)',
                            height: expenseH,
                            opacity: 0.7,
                            marginRight: 2,
                          }}
                        />
                      </span>
                    );
                  })
                ) : (
                  <span className="fa-small fa-muted">Нет данных за 6 месяцев</span>
                )}
              </div>
            </div>
          </div>
          <div className="fa-inline-note" style={{ marginTop: 12 }}>
            <FaIcon name="info" size={14} />
            <span>
              Бумажные роботы: <b>{formatSignedUsd(botsToday)}</b> за сегодня. Реальные ордера не
              отправляются.
            </span>
          </div>
        </section>
      </div>

      <div className="fa-grid-2">
        <section className="fa-card">
          <div className="fa-card-head">
            <div>
              <h3>Рынок сегодня</h3>
              <small>
                {marketEntries.length > 0
                  ? `Топ-${marketEntries.length} из Избранного`
                  : 'Избранное'}{' '}
                · клик открывает карточку токена
              </small>
            </div>
            <Link className="fa-btn sm" to="/trading/tokens">
              Все токены <FaIcon name="chevron" size={12} />
            </Link>
          </div>
          {marketQuery.isPending || groupsQuery.isPending ? (
            <div className="fa-empty">Загрузка рынка…</div>
          ) : marketQuery.isError ? (
            <div className="fa-empty" role="alert">
              <span>Не удалось загрузить рынок</span>
              <button
                type="button"
                className="fa-btn sm"
                onClick={() => void marketQuery.refetch()}
              >
                Повторить
              </button>
            </div>
          ) : marketEntries.length === 0 ? (
            <div className="fa-empty">
              В Избранном пока нет токенов. Добавьте токены в группу «Избранное» в разделе Токены.
            </div>
          ) : (
            <div className="fa-market-grid">
              {marketEntries.map((entry) => {
                const spark = entry.sparkline
                  .map((point) => Number(point.priceUsd))
                  .filter((value) => Number.isFinite(value));
                const change = entry.change24hPct === null ? null : Number(entry.change24hPct);
                const positive = change !== null && change >= 0;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className="fa-market-tile"
                    onClick={() => setMarketToken(entry)}
                    aria-label={`Открыть карточку ${entry.asset.symbol}`}
                  >
                    <span className="row">
                      <span
                        className="fa-tok"
                        style={{ '--c': tokenColor(entry.asset.symbol) } as CSSProperties}
                      >
                        {entry.asset.symbol.slice(0, 2)}
                      </span>
                      <b>{entry.asset.symbol}</b>
                      <span className="fa-small fa-muted" style={{ marginLeft: 'auto' }}>
                        {chainLabel(entry.asset.chainCode)}
                      </span>
                    </span>
                    <span className="val">{formatPrice(entry.priceUsd)} $</span>
                    <span className="chg">
                      <span className={positive ? 'pos' : 'neg'}>
                        {formatPct(change === null ? null : change.toFixed(2))}
                      </span>
                      {spark.length > 1 ? (
                        <MockLine
                          values={spark}
                          width={54}
                          height={18}
                          color={positive ? 'var(--success)' : 'var(--danger)'}
                          spark
                          strokeWidth={1.6}
                        />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="fa-card">
          <div className="fa-card-head">
            <div>
              <h3>Уведомления</h3>
              <small>
                {unreadCount > 0
                  ? `${unreadCount} ${pluralizeRu(unreadCount, 'непрочитанное', 'непрочитанных', 'непрочитанных')}`
                  : 'все прочитаны'}{' '}
                · {notifications.length} всего
              </small>
            </div>
            <button
              type="button"
              className="fa-btn sm"
              data-testid="dashboard-read-all"
              onClick={onReadAllNotifications}
              disabled={readingNotifications || notifications.length === 0}
            >
              {readingNotifications ? 'Отмечаю…' : 'Прочитать все'}
            </button>
          </div>
          {notificationsLoading ? (
            <div className="fa-empty">Загрузка уведомлений…</div>
          ) : notificationsError ? (
            <div className="fa-empty" role="alert">
              <span>{notificationsError}</span>
              <button type="button" className="fa-btn sm" onClick={onRetryNotifications}>
                Повторить
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="fa-empty">Уведомлений пока нет</div>
          ) : (
            <div>
              {notifications.slice(0, 5).map((notification) => {
                const pnl = closedTradePnl(notification.type, notification.payload);
                const pnlNumber = pnl === null ? null : Number(pnl);
                const dot =
                  pnlNumber !== null && pnlNumber < 0
                    ? 'danger'
                    : notificationDotTone(notification, pnlNumber);
                return (
                  <div
                    key={notification.id}
                    data-notification-row={notification.id}
                    className="fa-feed-row"
                  >
                    <span className={`dot ${dot}`} />
                    <div style={{ minWidth: 0 }}>
                      <b title={notification.title}>{notification.title}</b>
                      <small title={notification.body}>{notification.body}</small>
                    </div>
                    <span className="t" title={formatDateTime(notification.createdAt)}>
                      {formatFeedTime(notification.createdAt, now)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="fa-grid-3">
        <section className="fa-card">
          <div className="fa-card-head">
            <div>
              <h3>Задачи на сегодня</h3>
              <small>
                {doneToday} из {tasks.length} выполнено
              </small>
            </div>
            <Link className="fa-btn sm" to="/workspace/tasks">
              Все <FaIcon name="chevron" size={12} />
            </Link>
          </div>
          {tasksLoading ? (
            <div className="fa-empty">Загрузка задач…</div>
          ) : taskError ? (
            <div className="fa-empty" role="alert">
              <span>{taskError}</span>
              <button type="button" className="fa-btn sm" onClick={onRetryTasks}>
                Повторить
              </button>
            </div>
          ) : todayTasks.length === 0 ? (
            <div className="fa-empty">На сегодня задач нет</div>
          ) : (
            <div>
              {todayTasks.map((task) => {
                const done = task.status === 'done';
                const overdue = isTaskOverdue(task, now);
                const time =
                  task.dueHasTime && task.dueAt
                    ? taskTimeLabel(task.dueAt, true)
                    : task.dueAt
                      ? new Intl.DateTimeFormat('ru-RU', {
                          day: 'numeric',
                          month: 'short',
                        }).format(new Date(task.dueAt))
                      : '';
                return (
                  <div
                    key={task.id}
                    data-task-id={task.id}
                    data-task-status={task.status}
                    className={cn('fa-task-row', done && 'done')}
                  >
                    <button
                      type="button"
                      className={cn('fa-task-check', done && 'on')}
                      aria-label={done ? 'Вернуть задачу' : 'Выполнить задачу'}
                      onClick={() => onToggleTask(task)}
                      disabled={taskBusy}
                      data-task-toggle={task.id}
                    >
                      {done ? <FaIcon name="check" size={11} /> : null}
                    </button>
                    <button
                      type="button"
                      className="body"
                      data-task-open={task.id}
                      onClick={() => onOpenTask(task)}
                    >
                      <b>{task.title}</b>
                      <small>
                        {time}
                        {dashboardTaskMetaSuffix(done, overdue, !done && task.id === nextTaskId)}
                      </small>
                    </button>
                    <span className="meta">{time}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="fa-card">
          <div className="fa-card-head">
            <div>
              <h3>Финансы</h3>
              <small>Доходы и расходы за 6 месяцев</small>
            </div>
            <Link className="fa-btn sm" to="/finance">
              Открыть <FaIcon name="chevron" size={12} />
            </Link>
          </div>
          {financeLoading ? (
            <div className="fa-empty">Загрузка финансов…</div>
          ) : financeError ? (
            <div className="fa-empty" role="alert">
              <span>{financeError}</span>
              <button type="button" className="fa-btn sm" onClick={onRetryFinance}>
                Повторить
              </button>
            </div>
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 16,
                  marginBottom: 8,
                }}
              >
                <div>
                  <small className="fa-small fa-muted">Доходы</small>
                  <div className="fa-strong pos" style={{ fontSize: 15 }}>
                    +{formatAmount0(finance?.incomeBase ?? '0')} BYN
                  </div>
                </div>
                <div>
                  <small className="fa-small fa-muted">Расходы</small>
                  <div className="fa-strong neg" style={{ fontSize: 15 }}>
                    −{formatAmount0(finance?.expenseBase ?? '0')} BYN
                  </div>
                </div>
              </div>
              <div className="fa-bars" style={{ height: 118, paddingTop: 0 }}>
                {months.length > 0 ? (
                  months.map((month) => (
                    <div key={month.month} className="fa-bar-col">
                      <div className="fa-bar-pair">
                        <i
                          className="inc"
                          style={{
                            height: `${Math.round(
                              ((Number(month.incomeBase) || 0) / maxMonth) * 100,
                            )}%`,
                          }}
                        />
                        <i
                          className="exp"
                          style={{
                            height: `${Math.round(
                              ((Number(month.expenseBase) || 0) / maxMonth) * 100,
                            )}%`,
                          }}
                        />
                      </div>
                      <small>{shortMonthLabel(month.month)}</small>
                    </div>
                  ))
                ) : (
                  <div className="fa-empty">Нет данных за 6 месяцев</div>
                )}
              </div>
              <div className="fa-small fa-muted" style={{ marginTop: 6 }}>
                {formatTodayExpenseLine(finance?.todayExpenseBase, daysLeftInMonth)}
              </div>
            </>
          )}
        </section>

        <section className="fa-card">
          <div className="fa-card-head">
            <div>
              <h3>Заметки</h3>
              <small>{notesSubtitle}</small>
            </div>
            <Link className="fa-btn sm" to="/workspace/notes">
              Все <FaIcon name="chevron" size={12} />
            </Link>
          </div>
          {notesLoading ? (
            <div className="fa-empty">Загрузка заметок…</div>
          ) : notesError ? (
            <div className="fa-empty" role="alert">
              <span>{notesError}</span>
              <button type="button" className="fa-btn sm" onClick={onRetryNotes}>
                Повторить
              </button>
            </div>
          ) : shownNotes.length === 0 ? (
            <div className="fa-empty">Заметок пока нет</div>
          ) : (
            <div>
              {shownNotes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  className="fa-list-row"
                  style={{ padding: '9px 4px' }}
                  data-note-row={note.id}
                  onClick={() => onOpenNote(note)}
                >
                  <span
                    className={cn('fa-ic-square', note.pinned ? 'lav' : 'ice')}
                    data-note-icon={note.id}
                  >
                    <FaIcon name={note.pinned ? 'pin' : 'note'} size={14} />
                  </span>
                  <span className="fa-list-main">
                    <b>{note.title}</b>
                    <small>
                      {formatFeedTime(note.updatedAt, now)}
                      {note.audioCount ? ' · аудио' : ''}
                      {note.fileCount ? ' · файлы' : ''}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {marketToken ? (
        <TokenDrawer
          entry={marketToken}
          groups={groupsQuery.data?.groups ?? []}
          defaultGroupId={defaultGroupId}
          onGroupsChange={(entry, groupIds) =>
            changeGroupsMutation.mutate({ id: entry.id, groupIds })
          }
          groupBusy={changeGroupsMutation.isPending}
          onClose={() => setMarketToken(null)}
          onSwapChange={(entry, swapEnabled) => swapMutation.mutate({ id: entry.id, swapEnabled })}
          swapBusy={swapMutation.isPending}
          onBuy={(entry) => {
            setMarketToken(null);
            setBuyTarget({ asset: entry.asset, marketPriceUsd: entry.priceUsd });
          }}
        />
      ) : null}

      {buyTarget ? (
        <TokenTradeDrawer
          token={buyTarget.asset}
          initialMode="buy"
          marketPriceUsd={buyTarget.marketPriceUsd}
          onClose={() => setBuyTarget(null)}
          onCompleted={refreshAfterTrade}
        />
      ) : null}
    </div>
  );
}

function notificationDotTone(notification: Notification, pnl: number | null): string {
  if (pnl !== null) return pnl >= 0 ? 'success' : 'danger';
  if (
    notification.type === 'bot_trade_closed' ||
    notification.type === 'bot_positions_closed' ||
    notification.type === 'trade_closed'
  ) {
    return 'success';
  }
  if (notification.type === 'bot_stopped' || notification.type === 'system') return 'warning';
  if (notification.type.startsWith('swap')) return 'sky';
  return notification.readAt ? 'zinc' : 'sky';
}
