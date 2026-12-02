import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatByn, formatUsd } from '@/lib/format';
import type { FinanceAccountWithBalance } from '@nexter/contracts';
import { averagePerDay, bynToUsd, sumCardCashByn, usdToByn } from './dashboard-utils';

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
}

// Compact labeled value row shared by the capital and finance grouped cards.
function MetricRow({
  label,
  caption,
  primary,
  secondary,
}: {
  label: string;
  caption?: string;
  primary: string;
  secondary?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className="text-sm text-zinc-600">{label}</div>
        {caption ? <div className="mt-0.5 text-xs text-zinc-400">{caption}</div> : null}
      </div>
      <div className="shrink-0 text-right">
        <div className="font-mono text-sm font-semibold tabular-nums text-zinc-900">{primary}</div>
        {secondary !== undefined ? (
          <div className="mt-0.5 font-mono text-xs tabular-nums text-zinc-500">{secondary}</div>
        ) : null}
      </div>
    </div>
  );
}

// Compact loading/error placeholder that keeps the card frame intact.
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
      {showStatus ? (
        <CardStatusView loading={loading} error={error} onRetry={onRetry} />
      ) : (
        <div>
          <MetricRow
            label="Капитал"
            primary={formatUsd(equityUsd)}
            secondary={formatByn(usdToByn(equityUsd, usdRate))}
          />
          <MetricRow
            label="Плюс в нереализованном"
            primary={formatUsd(positiveUnrealizedUsd)}
            secondary={formatByn(usdToByn(positiveUnrealizedUsd, usdRate))}
          />
          <MetricRow
            label="Минус в нереализованном"
            primary={formatUsd(negativeUnrealizedUsd)}
            secondary={formatByn(usdToByn(negativeUnrealizedUsd, usdRate))}
          />
        </div>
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
  loading,
  error,
  onRetry,
}: FinanceCardProps) {
  const financeByn = sumCardCashByn(accounts);
  const avgExpenseByn = averagePerDay(expenseBase, elapsedDays);
  const avgIncomeByn = averagePerDay(incomeBase, elapsedDays);
  const showStatus = Boolean(loading || error);

  return (
    <Card>
      {showStatus ? (
        <CardStatusView loading={loading} error={error} onRetry={onRetry} />
      ) : (
        <div>
          <MetricRow
            label="Финансы"
            caption="Карта и наличные"
            primary={formatByn(financeByn)}
            secondary={formatUsd(bynToUsd(financeByn, usdRate))}
          />
          <MetricRow
            label="Средний расход"
            primary={formatByn(avgExpenseByn)}
            secondary={formatUsd(bynToUsd(avgExpenseByn, usdRate))}
          />
          <MetricRow
            label="Средний доход"
            primary={formatByn(avgIncomeByn)}
            secondary={formatUsd(bynToUsd(avgIncomeByn, usdRate))}
          />
        </div>
      )}
    </Card>
  );
}
