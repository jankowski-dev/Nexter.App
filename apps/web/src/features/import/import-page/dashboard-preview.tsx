import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchDashboardSummary } from '@/lib/api';
import { countFormatter, formatUsd } from './helpers';
import { Metric } from './metric';

export function DashboardPreview() {
  const dashboard = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: fetchDashboardSummary,
  });

  if (dashboard.isPending) {
    return (
      <Card>
        <CardTitle>Результат в учёте</CardTitle>
        <CardDescription>Загружаю итоги…</CardDescription>
      </Card>
    );
  }

  if (dashboard.isError || !dashboard.data) {
    return (
      <Card>
        <CardTitle>Результат в учёте</CardTitle>
        <CardDescription>Не удалось загрузить итоги. Обновите страницу.</CardDescription>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Результат в учёте</CardTitle>
          <CardDescription>
            Итоги рассчитаны по проводкам и лотам. Полный дашборд появится в следующей фазе.
          </CardDescription>
        </div>
        <Link
          to="/dashboard"
          className="shrink-0 text-sm font-medium text-emerald-700 hover:text-emerald-800"
        >
          Дашборд →
        </Link>
      </CardHeader>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Кэш" value={formatUsd(dashboard.data.cashUsd)} />
        <Metric label="Позиции" value={formatUsd(dashboard.data.positionsValueUsd)} />
        <Metric label="Капитал" value={formatUsd(dashboard.data.equityUsd)} />
        <Metric label="Чистые пополнения" value={formatUsd(dashboard.data.netDepositsUsd)} />
        <Metric label="Реализованный P&L" value={formatUsd(dashboard.data.realizedPnlUsd)} />
        <Metric label="Нереализованный P&L" value={formatUsd(dashboard.data.unrealizedPnlUsd)} />
        <Metric label="Итого P&L" value={formatUsd(dashboard.data.totalPnlUsd)} />
        <Metric
          label="Без цен"
          value={countFormatter.format(dashboard.data.missingPrices.length)}
          hint={dashboard.data.missingPrices.join(', ') || 'Все позиции оценены'}
        />
      </div>
    </Card>
  );
}
