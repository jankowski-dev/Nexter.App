import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatByn, formatUsd } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { FinanceAccountWithBalance } from '@nexter/contracts';
import { DashboardSectionTitle } from './dashboard-section-title';
import { averagePerDay, bynToUsd, sumSelectedAccountsByn, usdToByn } from './dashboard-utils';

interface CardStatus {
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}

interface CapitalCardProps extends CardStatus {
  equityUsd: string;
  positiveUnrealizedUsd: string;
  negativeUnrealizedUsd: string;
  usdRate: string | null;
}

interface FinanceCardProps extends CardStatus {
  accounts: FinanceAccountWithBalance[];
  incomeBase: string;
  expenseBase: string;
  elapsedDays: number;
  usdRate: string | null;
  emptySelection?: boolean;
}

const miniTones = {
  emerald: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
  rose: 'border-rose-200 bg-rose-50/70 text-rose-900',
} as const;

function MiniMetric({
  label,
  primary,
  secondary,
  tone,
}: {
  label: string;
  primary: string;
  secondary: string;
  tone: keyof typeof miniTones;
}) {
  return (
    <div className={cn('rounded-xl border p-2.5', miniTones[tone])}>
      <div className="text-[11px] font-medium leading-4 opacity-70">{label}</div>
      <div className="mt-1 font-mono text-sm font-semibold tabular-nums">{primary}</div>
      <div className="mt-0.5 font-mono text-[11px] tabular-nums opacity-60">{secondary}</div>
    </div>
  );
}

function CardStatusView({ loading, error, onRetry }: CardStatus) {
  if (loading) {
    return (
      <div className="space-y-2" aria-label="Загрузка">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-9 animate-pulse rounded-lg bg-zinc-100" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
        <span className="text-sm text-red-700">{error}</span>
        {onRetry ? (
          <Button variant="secondary" className="h-7 shrink-0 px-2 text-xs" onClick={onRetry}>
            Повторить
          </Button>
        ) : null}
      </div>
    );
  }

  return null;
}

export function CapitalCard({
  equityUsd,
  positiveUnrealizedUsd,
  negativeUnrealizedUsd,
  usdRate,
  loading,
  error,
  onRetry,
}: CapitalCardProps) {
  const showStatus = Boolean(loading || error);
  return (
    <Card>
      <DashboardSectionTitle icon="portfolio" title="Капитал" />
      {showStatus ? (
        <CardStatusView loading={loading} error={error} onRetry={onRetry} />
      ) : (
        <>
          <div className="font-mono text-3xl font-semibold tracking-tight text-zinc-900 tabular-nums">
            {formatUsd(equityUsd)}
          </div>
          <div className="mt-0.5 text-xs text-zinc-500">
            {formatByn(usdToByn(equityUsd, usdRate))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <MiniMetric
              label="Плюс в нереализованном"
              primary={formatUsd(positiveUnrealizedUsd)}
              secondary={formatByn(usdToByn(positiveUnrealizedUsd, usdRate))}
              tone="emerald"
            />
            <MiniMetric
              label="Минус в нереализованном"
              primary={formatUsd(negativeUnrealizedUsd)}
              secondary={formatByn(usdToByn(negativeUnrealizedUsd, usdRate))}
              tone="rose"
            />
          </div>
        </>
      )}
    </Card>
  );
}

export function FinanceCard({
  accounts,
  incomeBase,
  expenseBase,
  elapsedDays,
  usdRate,
  emptySelection = false,
  loading,
  error,
  onRetry,
}: FinanceCardProps) {
  const financeByn = sumSelectedAccountsByn(accounts);
  const avgExpenseByn = averagePerDay(expenseBase, elapsedDays);
  const avgIncomeByn = averagePerDay(incomeBase, elapsedDays);
  const showStatus = Boolean(loading || error);

  return (
    <Card>
      <DashboardSectionTitle
        icon="finance"
        title="Финансы"
        actions={<span className="text-[11px] text-zinc-400">Карта и наличные</span>}
      />
      {showStatus ? (
        <CardStatusView loading={loading} error={error} onRetry={onRetry} />
      ) : (
        <>
          <div className="font-mono text-3xl font-semibold tracking-tight text-zinc-900 tabular-nums">
            {formatByn(financeByn)}
          </div>
          <div className="mt-0.5 text-xs text-zinc-500">
            {formatUsd(bynToUsd(financeByn, usdRate))}
          </div>
          {emptySelection ? (
            <div className="mt-1 text-[11px] text-zinc-400">Выберите счета в настройках</div>
          ) : null}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <MiniMetric
              label="Средний расход"
              primary={formatByn(avgExpenseByn)}
              secondary={formatUsd(bynToUsd(avgExpenseByn, usdRate))}
              tone="rose"
            />
            <MiniMetric
              label="Средний доход"
              primary={formatByn(avgIncomeByn)}
              secondary={formatUsd(bynToUsd(avgIncomeByn, usdRate))}
              tone="emerald"
            />
          </div>
        </>
      )}
    </Card>
  );
}
