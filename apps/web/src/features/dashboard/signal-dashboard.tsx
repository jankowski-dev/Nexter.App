import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  BookmarkIcon,
  CheckIcon,
  ChevronRightIcon,
  CoinsIcon,
  NotebookIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { OmIcon } from '@/components/ui/om-icons';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TokenIcon } from '@/components/token-icon';
import {
  fetchEquitySeries,
  fetchTradingBots,
  fetchWatchlist,
  fetchWatchlistGroups,
  updateWatchlist,
} from '@/lib/api';
import {
  formatByn,
  formatDateTime,
  formatPct,
  formatPrice,
  formatSignedUsd,
  formatUsd,
  pluralizeRu,
} from '@/lib/format';
import { isTaskOverdue, taskTimeLabel } from '@/lib/tasks';
import { cn } from '@/lib/utils';
import { closedTradePnl } from '../notifications/notification-pnl';
import { sumSelectedAccountsByn } from './dashboard-utils';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Decimal } from 'decimal.js';
import { useMemo, useState } from 'react';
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
import { TokenDrawer } from '../watchlist/token-drawer';
import { TokenTradeDrawer } from '../trade/token-trade-drawer';
import './signal-dashboard.css';

const amountFormatter = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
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
  return amountFormatter.format(number);
}

export function formatSignedByn(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  const formatted = formatByn(value);
  return number > 0 ? `+${formatted}` : formatted;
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

function habitStartedLabel(startedOn: string): string {
  return startedOn.split('-').reverse().join('.');
}

type SparkTone = 'primary' | 'positive' | 'negative';

/** Lightweight inline sparkline for the airy dashboard cards (no chart library). */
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
  onClearNotifications: () => void;
  clearingNotifications: boolean;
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
    onDeleteTask,
    taskBusy,
    habits,
    habitsLoading,
    habitsError,
    onRetryHabits,
    showArchivedHabits,
    onToggleArchivedHabits,
    onOpenHabit,
    onResetHabit,
    onRestoreHabit,
    onDeleteHabit,
    habitBusy,
    notes,
    notesLoading,
    notesError,
    onRetryNotes,
    onOpenNote,
    onNewNote,
    onTogglePin,
    notifications,
    unreadCount,
    notificationsLoading,
    notificationsError,
    onRetryNotifications,
    onClearNotifications,
    clearingNotifications,
    onOpenAllNotifications,
    onNewOperation,
    error,
  } = props;

  const queryClient = useQueryClient();
  const now = new Date();
  const [range, setRange] = useState<EquitySeriesRange>('day');
  const [tasksExpanded, setTasksExpanded] = useState(false);
  const [habitsExpanded, setHabitsExpanded] = useState(false);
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
    queryKey: ['dashboard-market', defaultGroupId],
    queryFn: () => fetchWatchlist(false, undefined, defaultGroupId ?? undefined, 12),
    enabled: !groupsQuery.isPending,
    staleTime: 60_000,
  });

  const changeGroupsMutation = useMutation({
    mutationFn: ({ id, groupIds }: { id: string; groupIds: string[] }) =>
      updateWatchlist(id, { groupIds }),
    onSuccess: (updated) => {
      setMarketToken(updated);
      void queryClient.invalidateQueries({ queryKey: ['dashboard-market'] });
    },
  });
  const swapMutation = useMutation({
    mutationFn: ({ id, swapEnabled }: { id: string; swapEnabled: boolean }) =>
      updateWatchlist(id, { swapEnabled }),
    onSuccess: (updated) => {
      setMarketToken(updated);
      void queryClient.invalidateQueries({ queryKey: ['dashboard-market'] });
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
    const last = shiftedSeries[shiftedSeries.length - 1]!;
    if (!Number.isFinite(first) || first === 0) return null;
    return ((last - first) / first) * 100;
  }, [hasSeries, shiftedSeries]);
  const seriesMin = hasSeries ? Math.min(...shiftedSeries) : null;
  const seriesMax = hasSeries ? Math.max(...shiftedSeries) : null;
  const rangeLabel = range === 'day' ? 'за 30 дней' : 'за 12 месяцев';

  const bots = botsQuery.data?.data ?? [];
  const runningBots = bots.filter((bot) => bot.status === 'running').length;
  const botsToday = bots
    .reduce((sum, bot) => sum.plus(new Decimal(bot.todayStats?.plUsd ?? '0')), new Decimal(0))
    .toFixed(2);
  const botsReady = !botsQuery.isPending && !botsQuery.isError;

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

  const marketEntries = (marketQuery.data?.data ?? []).slice(0, 7);
  const marketTitle =
    marketEntries.length > 0 ? `Топ-${marketEntries.length} из Избранного` : 'Избранное';

  const doneToday = tasks.filter((task) => task.status === 'done').length;
  const totalToday = tasks.length;
  const percent = totalToday === 0 ? 0 : Math.round((doneToday / totalToday) * 100);
  const shownTasks = tasksExpanded ? tasks : tasks.slice(0, 5);
  const hiddenTasks = Math.max(0, totalToday - 5);

  const shownHabits = habitsExpanded ? habits : habits.slice(0, 5);
  const hiddenHabits = Math.max(0, habits.length - 5);

  const sortedNotes = useMemo(
    () =>
      [...notes].sort(
        (a, b) =>
          Number(b.pinned) - Number(a.pinned) ||
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      ),
    [notes],
  );
  const shownNotes = sortedNotes.slice(0, 5);
  const pinnedCount = sortedNotes.filter((note) => note.pinned).length;
  const notesSubtitle = `${sortedNotes.length} ${pluralizeRu(
    sortedNotes.length,
    'заметка',
    'заметки',
    'заметок',
  )} · ${pinnedCount} закреплено`;

  const updatedLabel = formatClock(summary?.priceUpdatedAt ?? summary?.priceFetchedAt, now);

  const marketSpy = entrySparkValues(marketEntries);

  function entrySparkValues(values: readonly WatchlistEntry[]): Map<string, number[]> {
    return new Map(
      values.map((entry) => [
        entry.id,
        entry.sparkline
          .map((point) => Number(point.priceUsd))
          .filter((value) => Number.isFinite(value)),
      ]),
    );
  }

  function refreshAfterTrade() {
    void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    void queryClient.invalidateQueries({ queryKey: ['portfolio-token-summaries'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-market'] });
  }

  return (
    <div className="sd-page">
      <div className="sd-head">
        <div>
          <div className="sd-eyebrow">Dashboard</div>
          <h1 className="sd-title">Капитал</h1>
        </div>
        <div className="sd-head-side">
          <div className="sd-meta">
            {formatDashboardDate(now)} · данные на {updatedLabel} · {monthLabel}
          </div>
          <div className="sd-range">
            <SegmentedControl
              value={range}
              onChange={setRange}
              size="sm"
              ariaLabel="Период динамики капитала"
              options={[
                { value: 'day', label: '30 дней' },
                { value: 'month', label: '12 месяцев' },
              ]}
            />
          </div>
        </div>
      </div>

      {error ? (
        <div className="sd-error" role="alert">
          <span>{error}</span>
        </div>
      ) : null}

      <div className="sd-top-grid">
        <Card className="sd-card sd-hero-card">
          {summaryLoading ? (
            <div className="sd-hero-main" aria-label="Загрузка капитала">
              <div>
                <div className="sd-skel" style={{ width: 120, height: 12 }} />
                <div className="sd-skel" style={{ width: 280, height: 56, marginTop: 12 }} />
                <div className="sd-skel" style={{ width: 220, height: 14, marginTop: 12 }} />
              </div>
              <div className="sd-skel" style={{ width: '100%', height: 62 }} />
            </div>
          ) : summaryError ? (
            <CardError message={summaryError} onRetry={onRetrySummary} />
          ) : (
            <div className="sd-hero-main">
              <div>
                <div className="sd-label">Совокупный капитал</div>
                <div
                  className="sd-hero-num"
                  aria-label={`Совокупный капитал ${formatUsd(totals.totalUsd)}`}
                >
                  {formatAmount(totals.totalUsd)} <small>$</small>
                </div>
                <div className="sd-hero-meta">
                  {seriesDeltaPct !== null ? (
                    <>
                      <span className={cn('sd-delta', seriesDeltaPct >= 0 ? 'sd-pos' : 'sd-neg')}>
                        {seriesDeltaPct >= 0 ? '↗' : '↘'} {formatPct(seriesDeltaPct.toFixed(2))}
                      </span>
                      <span>{rangeLabel}</span>
                      <span className="sd-dot-sep">·</span>
                    </>
                  ) : null}
                  {totals.rateMissing && financeNonZero ? (
                    <span>курс USD не задан — финансы не включены в итог</span>
                  ) : (
                    <span>≈ {formatAmount(totals.totalByn)} BYN</span>
                  )}
                  <span className="sd-dot-sep">·</span>
                  <span>обновлено в {updatedLabel}</span>
                </div>
              </div>
              <div className="sd-hero-chart">
                {hasSeries ? (
                  <>
                    <Sparkline
                      values={shiftedSeries}
                      width={236}
                      height={62}
                      tone={
                        (seriesDeltaPct ?? 0) > 0
                          ? 'positive'
                          : (seriesDeltaPct ?? 0) < 0
                            ? 'negative'
                            : 'primary'
                      }
                      label={`Динамика капитала ${rangeLabel}`}
                    />
                    <div className="sd-range-caption">
                      {formatAmount(seriesMin ?? 0)} — {formatAmount(seriesMax ?? 0)} $
                    </div>
                  </>
                ) : (
                  <div className="sd-range-caption">
                    {seriesQuery.isPending
                      ? 'Загрузка динамики…'
                      : 'Динамика появится после первых снимков'}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="sd-hero-stats">
            <div className="sd-stat">
              <span className="sd-stat-label">Крипто-портфель</span>
              <span className="sd-stat-value">{formatAmount(equityUsd)} $</span>
            </div>
            <div className="sd-stat">
              <span className="sd-stat-label">
                Финансы
                {!emptyAccountSelection && totalAccountsCount > 0
                  ? ` · ${monthCount} из ${totalAccountsCount} счетов`
                  : ''}
              </span>
              <span className="sd-stat-value">{formatAmount(financeByn)} BYN</span>
            </div>
            <div className="sd-stat">
              <span className="sd-stat-label">PL крипты за всё время</span>
              <span className={cn('sd-stat-value', pnlClass(summary?.totalPnlUsd))}>
                {formatSignedUsd(summary?.totalPnlUsd ?? '0.00')}
                {summary?.roiPct ? ` · ${formatPct(summary.roiPct)}` : ''}
              </span>
            </div>
            <div className="sd-stat">
              <span className="sd-stat-label">Чистый поток месяца</span>
              <span className={cn('sd-stat-value', pnlClass(finance?.netBase))}>
                {formatSignedByn(finance?.netBase ?? '0.00')}
              </span>
            </div>
          </div>

          <div className="sd-actions">
            <Button variant="secondary" className="sd-btn-sm" onClick={onNewOperation}>
              <CoinsIcon className="h-3.5 w-3.5" />
              Новая операция
            </Button>
            <Button variant="secondary" className="sd-btn-sm" onClick={onNewTask}>
              <CheckIcon className="h-3.5 w-3.5" />
              Задача
            </Button>
            <Button variant="secondary" className="sd-btn-sm" onClick={onNewNote}>
              <NotebookIcon className="h-3.5 w-3.5" />
              Заметка
            </Button>
            <Button variant="secondary" className="sd-btn-sm" asChild>
              <Link to="/trading/journal">
                <OmIcon name="swap-h" className="h-3.5 w-3.5" />
                Журнал Trading
              </Link>
            </Button>
          </div>
        </Card>

        <Card className="sd-card sd-portfolio-card">
          <div className="sd-card-head">
            <div>
              <h2>Портфель и финансы</h2>
              <div className="sd-card-sub">
                {runningBots}{' '}
                {pluralizeRu(runningBots, 'paper-робот', 'paper-робота', 'paper-роботов')} ·{' '}
                {summary?.activePositionsCount ?? 0}{' '}
                {pluralizeRu(summary?.activePositionsCount ?? 0, 'позиция', 'позиции', 'позиций')} ·{' '}
                {totalAccountsCount} {pluralizeRu(totalAccountsCount, 'счёт', 'счёта', 'счетов')}
              </div>
            </div>
            <div className="sd-card-actions">
              <Button variant="ghost" className="sd-btn-sm sd-link-btn" asChild>
                <Link to="/trading">
                  Trading <ChevronRightIcon className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="sd-tinted-grid">
            <div className="sd-tinted sd-tinted--ice">
              <span className="sd-tinted-label">Крипто-портфель</span>
              <span className="sd-tinted-value">
                {formatAmount(equityUsd)} <small>$</small>
              </span>
              <span className="sd-tinted-meta">
                <span className={pnlClass(summary?.totalPnlUsd)}>
                  {formatSignedUsd(summary?.totalPnlUsd ?? '0.00')}
                </span>
                <span>PL за всё время</span>
              </span>
              <div className="sd-tinted-foot">
                {hasSeries ? (
                  <Sparkline
                    values={shiftedSeries.slice(-12)}
                    width={150}
                    height={30}
                    tone={
                      (seriesDeltaPct ?? 0) > 0
                        ? 'positive'
                        : (seriesDeltaPct ?? 0) < 0
                          ? 'negative'
                          : 'primary'
                    }
                  />
                ) : (
                  <span className="sd-range-caption">Нет истории капитала</span>
                )}
              </div>
            </div>
            <div className="sd-tinted sd-tinted--lav">
              <span className="sd-tinted-label" title={financeTitle}>
                {financeTitle}
              </span>
              <span className="sd-tinted-value">
                {formatAmount(financeByn)} <small>BYN</small>
              </span>
              <span className="sd-tinted-meta">
                {emptyAccountSelection ? (
                  <Link to="/settings/finance" className="sd-link-btn">
                    Выберите счета в настройках
                  </Link>
                ) : (
                  <>
                    <span className={pnlClass(finance?.netBase)}>
                      {formatSignedByn(finance?.netBase ?? '0.00')}
                    </span>
                    <span>чистый поток</span>
                  </>
                )}
              </span>
              <div className="sd-tinted-foot">
                <div className="sd-bars" role="img" aria-label="Доходы и расходы по месяцам">
                  {months.map((month) => (
                    <span key={month.month} className="sd-bars-col">
                      <i
                        className="is-income"
                        style={{
                          height: `${Math.max(8, Math.round((Number(month.incomeBase) / maxMonth) * 100))}%`,
                        }}
                      />
                      <i
                        className="is-expense"
                        style={{
                          height: `${Math.max(8, Math.round((Number(month.expenseBase) / maxMonth) * 100))}%`,
                        }}
                      />
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="sd-inline-note">
            <OmIcon name="info" className="h-4 w-4" />
            <span>
              Бумажные роботы:{' '}
              <b className={botsReady ? pnlClass(botsToday) : undefined}>
                {botsReady ? `${formatSignedUsd(botsToday)} за сегодня` : 'данные недоступны'}
              </b>
              . Только paper-режим: реальные ордера не отправляются.
            </span>
          </div>
        </Card>
      </div>

      <div className="sd-row2">
        <Card className="sd-card sd-market-card">
          <div className="sd-card-head">
            <div>
              <h2>Рынок сегодня</h2>
              <div className="sd-card-sub">{marketTitle} · клик открывает карточку токена</div>
            </div>
            <div className="sd-card-actions">
              <Button variant="ghost" className="sd-btn-sm sd-link-btn" asChild>
                <Link to="/trading/tokens">
                  Все токены <ChevronRightIcon className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>
          {marketQuery.isPending || groupsQuery.isPending ? (
            <div className="sd-market-grid" aria-label="Загрузка рынка">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="sd-skel sd-skel--tile" />
              ))}
            </div>
          ) : marketQuery.isError ? (
            <div className="sd-state sd-state--error">
              <span>Не удалось загрузить рынок</span>
              <Button
                variant="secondary"
                className="sd-btn-sm"
                onClick={() => void marketQuery.refetch()}
              >
                Повторить
              </Button>
            </div>
          ) : marketEntries.length === 0 ? (
            <div className="sd-empty">
              <b>В Избранном пока нет токенов</b>
              <span>Добавьте токены в группу «Избранное» в разделе Токены.</span>
            </div>
          ) : (
            <div className="sd-market-grid">
              {marketEntries.map((entry) => {
                const spark = marketSpy.get(entry.id) ?? [];
                const change = entry.change24hPct;
                const tone =
                  change === null
                    ? 'primary'
                    : new Decimal(change).gte(0)
                      ? 'positive'
                      : 'negative';
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className="sd-market-tile"
                    onClick={() => setMarketToken(entry)}
                    aria-label={`Открыть карточку ${entry.asset.symbol}`}
                  >
                    <span className="sd-market-top">
                      <TokenIcon
                        logoUrl={entry.logoUrl ?? entry.asset.logoUrl}
                        symbol={entry.asset.symbol}
                        className="h-[22px] w-[22px] text-[8px]"
                      />
                      <span className="sd-market-sym">{entry.asset.symbol}</span>
                      <span className="sd-market-net">{chainLabel(entry.asset.chainCode)}</span>
                    </span>
                    <span className="sd-market-price">{formatPrice(entry.priceUsd)} $</span>
                    <span className="sd-market-chg">
                      <span className={pnlClass(change)}>{formatPct(change)}</span>
                      {spark.length > 1 ? (
                        <Sparkline
                          values={spark}
                          width={54}
                          height={18}
                          tone={tone}
                          filled={false}
                        />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="sd-card sd-notifications-card">
          <div className="sd-card-head">
            <div>
              <h2>Уведомления</h2>
              <div className="sd-card-sub">
                {unreadCount > 0
                  ? `${unreadCount} ${pluralizeRu(unreadCount, 'непрочитанное', 'непрочитанных', 'непрочитанных')}`
                  : 'все прочитаны'}
              </div>
            </div>
            <div className="sd-card-actions">
              <Button variant="ghost" className="sd-btn-sm" onClick={onOpenAllNotifications}>
                Все уведомления
              </Button>
              <Button
                variant="ghost"
                className="sd-btn-sm"
                onClick={onClearNotifications}
                disabled={clearingNotifications || notifications.length === 0}
              >
                {clearingNotifications ? 'Очищаю…' : 'Очистить'}
              </Button>
            </div>
          </div>
          {notificationsLoading ? (
            <LoadingRows count={5} />
          ) : notificationsError ? (
            <CardError message={notificationsError} onRetry={onRetryNotifications} />
          ) : notifications.length === 0 ? (
            <div className="sd-empty sd-empty--compact">
              <b>Уведомлений пока нет</b>
              <span>Здесь появятся важные события портфеля и роботов.</span>
            </div>
          ) : (
            <div>
              {notifications.slice(0, 5).map((notification) => {
                const pnl = closedTradePnl(notification.type, notification.payload);
                const pnlNumber = pnl === null ? null : Number(pnl);
                const [bodyHead, ...bodyTail] = (notification.body ?? '').split(' · ');
                return (
                  <div
                    key={notification.id}
                    data-notification-row={notification.id}
                    className="sd-feed-row"
                  >
                    <span
                      className={cn('sd-feed-dot', notificationDotClass(notification, pnlNumber))}
                      aria-hidden="true"
                    />
                    <div className="sd-feed-main">
                      <span className="sd-feed-title" title={notification.title}>
                        {notification.title}
                        {notification.readAt ? null : <span className="sd-sr"> новое</span>}
                      </span>
                      {notification.body ? (
                        <span
                          className={cn('sd-feed-body', pnlNumber !== null && pnlClass(pnlNumber))}
                          title={notification.body}
                        >
                          {bodyHead}
                          {bodyTail.length > 0 ? ` · ${bodyTail.join(' · ')}` : ''}
                        </span>
                      ) : null}
                    </div>
                    <span className="sd-feed-time" title={formatDateTime(notification.createdAt)}>
                      {formatFeedTime(notification.createdAt, now)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <div className="sd-row3">
        <Card className="sd-card sd-tasks-card">
          <div className="sd-card-head">
            <div>
              <h2>Задачи на сегодня</h2>
              <div className="sd-card-sub">
                {totalToday === 0
                  ? 'Задач на сегодня нет'
                  : `Выполнено ${doneToday} из ${totalToday} за сегодня`}
              </div>
            </div>
            <div className="sd-card-actions">
              {hiddenTasks > 0 ? (
                <>
                  <Button
                    variant="ghost"
                    className="sd-btn-sm"
                    onClick={() => setTasksExpanded((value) => !value)}
                  >
                    {tasksExpanded ? 'Свернуть' : 'Развернуть'}
                  </Button>
                  {tasksExpanded ? null : (
                    <Badge tone="neutral" className="shrink-0">
                      {hiddenTasks}
                    </Badge>
                  )}
                </>
              ) : null}
              <Button variant="ghost" className="sd-btn-sm sd-link-btn" asChild>
                <Link to="/workspace/tasks">
                  Все <ChevronRightIcon className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label="Выполнение задач на сегодня"
            className="sd-progress"
          >
            <i style={{ width: `${percent}%` }} />
          </div>
          {tasksLoading ? (
            <LoadingRows count={5} />
          ) : taskError ? (
            <CardError message={taskError} onRetry={onRetryTasks} />
          ) : tasks.length === 0 ? (
            <div className="sd-empty">
              <b>На сегодня задач нет</b>
              <span>Добавьте задачу со сроком на сегодня — она появится здесь.</span>
            </div>
          ) : (
            <div>
              {shownTasks.map((task) => {
                const done = task.status === 'done';
                const overdue = isTaskOverdue(task, now);
                const time =
                  task.dueHasTime && task.dueAt
                    ? taskTimeLabel(task.dueAt, true)
                    : task.dueAt
                      ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(
                          new Date(task.dueAt),
                        )
                      : null;
                return (
                  <div
                    key={task.id}
                    data-task-id={task.id}
                    data-task-status={task.status}
                    data-task-overdue={overdue ? 'true' : undefined}
                    className={cn('sd-task-row', done && 'is-done')}
                  >
                    <button
                      type="button"
                      className={cn('sd-check', done && 'is-on')}
                      aria-label={done ? 'Вернуть в работу' : 'Завершить задачу'}
                      title={done ? 'Вернуть в работу' : 'Завершить'}
                      onClick={() => onToggleTask(task)}
                      disabled={taskBusy}
                    >
                      {done ? <CheckIcon className="h-3 w-3" /> : null}
                    </button>
                    <button
                      type="button"
                      className="sd-row-body"
                      onClick={() => onOpenTask(task)}
                      aria-label={`Открыть задачу ${task.title}`}
                    >
                      <span className="sd-row-title">{task.title}</span>
                      <span className="sd-row-sub">
                        {done ? 'выполнено' : overdue ? 'просрочена' : 'сегодня'}
                      </span>
                    </button>
                    {time ? <span className="sd-row-time">{time}</span> : null}
                    <button
                      type="button"
                      className="sd-icon-btn"
                      aria-label={`Удалить задачу ${task.title}`}
                      title="Удалить"
                      onClick={() => onDeleteTask(task)}
                      disabled={taskBusy}
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="sd-card sd-finance-card">
          <div className="sd-card-head">
            <div>
              <h2>Финансы</h2>
              <div className="sd-card-sub">Доходы и расходы за 6 месяцев</div>
            </div>
            <div className="sd-card-actions">
              <Button variant="ghost" className="sd-btn-sm sd-link-btn" asChild>
                <Link to="/finance">
                  Открыть <ChevronRightIcon className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>
          {financeLoading ? (
            <LoadingRows count={4} />
          ) : financeError ? (
            <CardError message={financeError} onRetry={onRetryFinance} />
          ) : (
            <>
              <div className="sd-bars-title">
                <div>
                  <small>Доходы</small>
                  <b className="sd-pos">{formatSignedByn(finance?.incomeBase ?? '0.00')}</b>
                </div>
                <div>
                  <small>Расходы</small>
                  <b className="sd-neg">
                    {formatSignedByn(new Decimal(finance?.expenseBase ?? '0.00').neg().toFixed(2))}
                  </b>
                </div>
              </div>
              {months.length === 0 ? (
                <div className="sd-empty sd-empty--compact">
                  <span>Пока нет операций за последние месяцы.</span>
                </div>
              ) : (
                <div
                  className="sd-fin-chart"
                  role="img"
                  aria-label="Доходы и расходы по месяцам за 6 месяцев"
                >
                  {months.map((month) => (
                    <div
                      key={month.month}
                      className="sd-fin-col"
                      title={`${shortMonthLabel(month.month)}: доходы ${formatByn(month.incomeBase)}, расходы ${formatByn(month.expenseBase)}`}
                    >
                      <div className="sd-fin-pair">
                        <i
                          className="is-income"
                          style={{
                            height: `${Math.max(3, Math.round((Number(month.incomeBase) / maxMonth) * 100))}%`,
                          }}
                        />
                        <i
                          className="is-expense"
                          style={{
                            height: `${Math.max(3, Math.round((Number(month.expenseBase) / maxMonth) * 100))}%`,
                          }}
                        />
                      </div>
                      <small>{shortMonthLabel(month.month)}</small>
                    </div>
                  ))}
                </div>
              )}
              <div className="sd-fin-foot">
                <div>
                  <small>Средний расход</small>
                  <b>{formatByn(averagePerDay(expenseBase(finance), now.getDate()))}</b>
                </div>
                <div>
                  <small>Средний доход</small>
                  <b>{formatByn(averagePerDay(incomeBase(finance), now.getDate()))}</b>
                </div>
              </div>
            </>
          )}
        </Card>

        <Card className="sd-card sd-notes-card">
          <div className="sd-card-head">
            <div>
              <h2>Заметки</h2>
              <div className="sd-card-sub">{notesSubtitle}</div>
            </div>
            <div className="sd-card-actions">
              <Button variant="ghost" className="sd-btn-sm sd-link-btn" asChild>
                <Link to="/workspace/notes">
                  Все заметки <ChevronRightIcon className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </div>
          {notesLoading ? (
            <LoadingRows count={4} />
          ) : notesError ? (
            <CardError message={notesError} onRetry={onRetryNotes} />
          ) : shownNotes.length === 0 ? (
            <div className="sd-empty">
              <b>Заметок пока нет</b>
              <span>Нажмите «Заметка», чтобы быстро записать мысль.</span>
            </div>
          ) : (
            <div>
              {shownNotes.map((note) => (
                <div key={note.id} data-note-row={note.id} className="sd-note-row">
                  <span
                    data-note-icon={note.id}
                    className={cn(
                      'sd-ic-square',
                      note.pinned ? 'sd-ic-square--lav' : 'sd-ic-square--ice',
                    )}
                    aria-hidden="true"
                  >
                    {note.pinned ? (
                      <BookmarkIcon filled className="h-4 w-4" />
                    ) : (
                      <NotebookIcon className="h-4 w-4" />
                    )}
                  </span>
                  <button type="button" className="sd-row-body" onClick={() => onOpenNote(note)}>
                    <span className="sd-row-title">{note.title}</span>
                    <span className="sd-row-sub">
                      {formatDateTime(note.updatedAt)}
                      {note.audioCount ? ' · аудио' : ''}
                      {note.fileCount ? ' · файлы' : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-note-pin={note.id}
                    className={cn('sd-pin-btn', note.pinned && 'is-pinned')}
                    aria-label={note.pinned ? 'Открепить заметку' : 'Закрепить заметку'}
                    title={note.pinned ? 'Открепить' : 'Закрепить'}
                    onClick={() => onTogglePin(note)}
                  >
                    <BookmarkIcon filled={note.pinned} className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="sd-card sd-habits-card">
        <div className="sd-card-head">
          <div>
            <h2>Привычки</h2>
            <div className="sd-card-sub">
              {showArchivedHabits
                ? `Архив · ${habits.length} ${pluralizeRu(habits.length, 'привычка', 'привычки', 'привычек')}`
                : `${habits.length} ${pluralizeRu(habits.length, 'активная привычка', 'активные привычки', 'активных привычек')}`}
            </div>
          </div>
          <div className="sd-card-actions">
            {hiddenHabits > 0 ? (
              <>
                <Button
                  variant="ghost"
                  className="sd-btn-sm"
                  onClick={() => setHabitsExpanded((value) => !value)}
                >
                  {habitsExpanded ? 'Свернуть' : 'Развернуть'}
                </Button>
                {habitsExpanded ? null : (
                  <Badge tone="neutral" className="shrink-0">
                    {hiddenHabits}
                  </Badge>
                )}
              </>
            ) : null}
            <Button variant="ghost" className="sd-btn-sm" onClick={onToggleArchivedHabits}>
              {showArchivedHabits ? 'Активные' : 'Архив'}
            </Button>
            {showArchivedHabits ? null : (
              <Button variant="primary" className="sd-btn-sm" onClick={() => onOpenHabit()}>
                Добавить
              </Button>
            )}
          </div>
        </div>
        {habitsLoading ? (
          <LoadingRows count={2} />
        ) : habitsError ? (
          <CardError message={habitsError} onRetry={onRetryHabits} />
        ) : habits.length === 0 ? (
          <div className="sd-empty">
            <b>{showArchivedHabits ? 'Архив пуст' : 'Привычек пока нет'}</b>
            <span>
              {showArchivedHabits
                ? 'Удалённые привычки будут храниться здесь.'
                : 'Добавьте привычку и дату начала воздержания.'}
            </span>
          </div>
        ) : (
          <div className="sd-habits-grid">
            {shownHabits.map((habit) => (
              <div key={habit.id} data-habit-id={habit.id} className="sd-habit-row">
                <span className="sd-ic-square sd-ic-square--lav" aria-hidden="true">
                  <OmIcon name="shield-check" className="h-4 w-4" />
                </span>
                <div className="sd-habit-main">
                  <span className="sd-row-title">{habit.name}</span>
                  <span className="sd-habit-meta">
                    {habit.archivedAt ? (
                      <Badge tone="neutral">Архив</Badge>
                    ) : (
                      <Badge tone="success">{habitDays(habit.startedOn)} дн.</Badge>
                    )}
                    <span>с {habitStartedLabel(habit.startedOn)}</span>
                  </span>
                </div>
                <div className="sd-habit-actions">
                  {habit.archivedAt ? (
                    <>
                      <Button
                        variant="ghost"
                        className="sd-btn-sm"
                        onClick={() => onOpenHabit(habit)}
                      >
                        Изменить
                      </Button>
                      <Button
                        variant="secondary"
                        className="sd-btn-sm"
                        onClick={() => onRestoreHabit(habit)}
                        disabled={habitBusy}
                      >
                        Вернуть
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="ghost"
                        className="sd-btn-sm"
                        onClick={() => onResetHabit(habit)}
                        disabled={habitBusy}
                      >
                        Сбросить
                      </Button>
                      <Button
                        variant="ghost"
                        className="sd-btn-sm"
                        onClick={() => onOpenHabit(habit)}
                      >
                        Изменить
                      </Button>
                      <Button
                        variant="ghost"
                        className="sd-icon-btn"
                        aria-label={`Удалить привычку ${habit.name}`}
                        title="Удалить"
                        onClick={() => onDeleteHabit(habit)}
                        disabled={habitBusy}
                      >
                        <TrashIcon className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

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

function pnlClass(value: string | number | null | undefined): string | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number) || number === 0) return undefined;
  return number > 0 ? 'sd-pos' : 'sd-neg';
}

function notificationDotClass(notification: Notification, pnl: number | null): string {
  if (pnl !== null) return pnl >= 0 ? 'is-success' : 'is-danger';
  if (
    notification.type === 'bot_trade_closed' ||
    notification.type === 'bot_positions_closed' ||
    notification.type === 'trade_closed'
  ) {
    return 'is-success';
  }
  if (notification.type === 'bot_stopped') return 'is-warning';
  if (
    notification.type === 'system' ||
    notification.type === 'technical' ||
    notification.type === 'viber_test' ||
    notification.type === 'long_operation'
  ) {
    return 'is-warning';
  }
  if (notification.type.startsWith('swap')) return 'is-muted';
  return notification.readAt ? 'is-muted' : '';
}

function expenseBase(finance: FinanceSummary | undefined): string {
  return finance?.expenseBase ?? '0.00';
}

function incomeBase(finance: FinanceSummary | undefined): string {
  return finance?.incomeBase ?? '0.00';
}

function averagePerDay(totalBase: string, elapsedDays: number): string {
  try {
    return new Decimal(totalBase || '0').div(Math.max(1, elapsedDays)).toFixed(2);
  } catch {
    return '0.00';
  }
}

function LoadingRows({ count }: { count: number }) {
  return (
    <div aria-label="Загрузка">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="sd-skel sd-skel--row" />
      ))}
    </div>
  );
}

function CardError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="sd-state sd-state--error" role="alert">
      <span>{message}</span>
      <Button variant="secondary" className="sd-btn-sm" onClick={onRetry}>
        Повторить
      </Button>
    </div>
  );
}
