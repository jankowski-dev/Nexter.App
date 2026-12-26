import type { ImportResponse, ImportSummary } from '@nexter/contracts';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ControlCard } from './control-card';
import { DashboardPreview } from './dashboard-preview';
import { countFormatter } from './helpers';
import { StatusBadge } from './status-badge';
import { TotalsCard } from './totals-card';
import { ValuationCard } from './valuation-card';

export function ImportSummarySections({
  summary,
  preview,
  rowCounts,
}: {
  summary: ImportSummary;
  preview: ImportResponse | null;
  rowCounts: Record<string, number>;
}) {
  return (
    <>
      <TotalsCard summary={summary} />

      {summary.errors.length > 0 ? (
        <Card className="border-red-200 bg-red-50">
          <CardTitle className="text-red-700">Ошибки импорта</CardTitle>
          <CardDescription className="text-red-700">
            Импорт нельзя подтвердить, пока ошибки не устранены.
          </CardDescription>
          <ul className="mt-3 space-y-1 text-sm text-red-700">
            {summary.errors.map((error) => (
              <li key={error}>• {error}</li>
            ))}
          </ul>
        </Card>
      ) : null}

      {summary.warnings.length > 0 ? (
        <Card className="border-amber-200 bg-amber-50">
          <CardTitle className="text-amber-800">Предупреждения</CardTitle>
          <ul className="mt-3 space-y-1 text-sm text-amber-800">
            {summary.warnings.map((warning) => (
              <li key={warning}>• {warning}</li>
            ))}
          </ul>
        </Card>
      ) : null}

      <ControlCard summary={summary} />
      <ValuationCard summary={summary} />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Строки импорта</CardTitle>
            <CardDescription>
              {preview?.rows ? `${countFormatter.format(preview.rows.length)} строк` : '—'} ·{' '}
              {Object.entries(rowCounts)
                .map(([status, count]) => `${status}: ${count}`)
                .join(' · ') || 'нет данных'}
            </CardDescription>
          </div>
          <StatusBadge status={preview?.import.status ?? 'preview'} />
        </CardHeader>
        <div className="text-xs text-zinc-500">
          Source: {countFormatter.format(summary.counts.sourceAssets)} · Orders:{' '}
          {countFormatter.format(summary.counts.orders)} · Transactions:{' '}
          {countFormatter.format(summary.counts.transactions)}
        </div>
      </Card>

      {preview?.import.status === 'committed' ? <DashboardPreview /> : null}
    </>
  );
}
