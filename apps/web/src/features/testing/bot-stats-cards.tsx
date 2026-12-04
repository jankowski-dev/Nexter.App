import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { StatCard, type StatTone } from '@/components/ui/stat-card';
import { formatPct, formatRatio, formatSignedUsd, formatUsd } from '@/lib/format';
import type { BotAggregateStats, BotStatsPeriod } from '@nexter/contracts';

const periodOptions: ReadonlyArray<{ value: BotStatsPeriod; label: string }> = [
  { value: 'today', label: 'Сегодня' },
  { value: '7d', label: '7 дней' },
  { value: 'month', label: 'Месяц' },
];

function toneFor(value: string | null): StatTone {
  if (value === null) return 'emerald';
  return Number(value) < 0 ? 'rose' : 'emerald';
}

export function BotStatsCards({
  stats,
  period,
  onPeriodChange,
  loading = false,
  error,
  onRetry,
}: {
  stats?: BotAggregateStats;
  period: BotStatsPeriod;
  onPeriodChange: (period: BotStatsPeriod) => void;
  loading?: boolean;
  error?: string;
  onRetry: () => void;
}) {
  return (
    <section className="space-y-3" aria-labelledby="robot-stats-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="robot-stats-title" className="text-lg font-semibold text-zinc-900">
          Статистика роботов
        </h2>
        <SegmentedControl
          value={period}
          options={periodOptions}
          onChange={onPeriodChange}
          ariaLabel="Период статистики роботов"
          size="sm"
        />
      </div>

      {loading ? (
        <div
          aria-label="Загрузка статистики роботов"
          className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
        >
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-2xl bg-zinc-100" />
          ))}
        </div>
      ) : error ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
          <span className="text-sm text-red-700">{error}</span>
          <Button variant="secondary" className="h-7 shrink-0 px-2 text-xs" onClick={onRetry}>
            Повторить
          </Button>
        </div>
      ) : stats ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <StatCard
            title="PL"
            value={formatSignedUsd(stats.plUsd)}
            description={`${stats.botsCount} ботов · ${stats.activeBotsCount} с закрытыми сделками`}
            icon="statistics"
            tone={toneFor(stats.plUsd)}
            size="compact"
          />
          <StatCard
            title="Прибыль"
            value={formatUsd(stats.grossProfitUsd)}
            icon="portfolio"
            tone="emerald"
            size="compact"
          />
          <StatCard
            title="Убыток"
            value={formatUsd(stats.grossLossUsd)}
            icon="finance"
            tone="rose"
            size="compact"
          />
          <StatCard
            title="PF"
            value={formatRatio(stats.profitFactor)}
            description="Прибыль / Убыток за период"
            icon="testing"
            tone="sky"
            size="compact"
          />
          <StatCard
            title="Бюджет"
            value={formatUsd(stats.budgetUsd)}
            description="все неархивные боты, включая черновики и остановленных"
            icon="wallet"
            tone="violet"
            size="compact"
          />
          <StatCard
            title="PL %"
            value={formatPct(stats.plPct)}
            description="PL за период / суммарный бюджет"
            icon="statistics"
            tone={toneFor(stats.plPct)}
            size="compact"
          />
        </div>
      ) : null}
    </section>
  );
}
