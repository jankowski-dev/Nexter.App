import { StatCard } from '@/components/ui/stat-card';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchDashboardSummary, fetchPositions, fetchReports } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatRatio, formatUsd } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { PortfolioEquityCard } from '../../portfolio/portfolio-equity-chart';
import { ReportsPage } from '../../reports/reports-page';
import { useRuntimeSettings } from '../../settings/use-settings';

export function CryptoStatistics() {
  const runtime = useRuntimeSettings();
  const positions = useQuery({
    queryKey: ['positions'],
    queryFn: fetchPositions,
    refetchInterval: runtime.portfolioPollSeconds * 1000,
  });
  const dashboardSummary = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: fetchDashboardSummary,
    refetchInterval: runtime.portfolioPollSeconds * 2000,
  });
  const reports = useQuery({
    queryKey: ['reports', 'all-time'],
    queryFn: () => fetchReports(),
    refetchInterval: runtime.reportsPollSeconds * 1000,
    staleTime: 60_000,
  });

  if (positions.isPending) {
    return <LoadingRows rows={8} />;
  }

  if (positions.isError || !positions.data) {
    return (
      <ErrorState
        message={toRussianError(positions.error, 'Не удалось загрузить статистику портфеля')}
        onRetry={() => void positions.refetch()}
      />
    );
  }

  const data = positions.data;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <PortfolioEquityCard
          current={{
            date: new Date().toISOString(),
            cashUsd: data.cashUsd,
            positionsValueUsd: data.positionsValueUsd,
            equityUsd: data.equityUsd,
          }}
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-2">
          <StatCard
            title="Стоимость позиций"
            value={formatUsd(data.positionsValueUsd)}
            description="По последним ценам"
            icon="portfolio"
            tone="emerald"
            size="dense"
          />
          <StatCard
            title="Капитал"
            value={formatUsd(data.equityUsd)}
            description="Позиции + свободный капитал"
            icon="statistics"
            tone="sky"
            size="dense"
          />
          <StatCard
            title="Профит-фактор"
            value={formatRatio(reports.data?.summary.profitFactor)}
            description="Валовая прибыль / валовый убыток"
            icon="statistics"
            tone="amber"
            size="dense"
          />
          <StatCard
            title="Мои инвестиции"
            value={dashboardSummary.data ? formatUsd(dashboardSummary.data.netDepositsUsd) : '—'}
            description="Пополнения минус выводы"
            icon="operations"
            tone="violet"
            size="dense"
          />
        </div>
      </div>

      <ReportsPage embedded />
    </div>
  );
}
