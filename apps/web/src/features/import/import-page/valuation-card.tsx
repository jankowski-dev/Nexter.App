import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { ImportSummary } from '@nexter/contracts';
import { countFormatter, formatUsd } from './helpers';
import { Metric } from './metric';

export function ValuationCard({ summary }: { summary: ImportSummary }) {
  const valuation = summary.valuation;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Текущая оценка по ценам Source</CardTitle>
          <CardDescription>
            Используются текущие значения `Курс [1]`. Контроль Phase 3 считал оценку на дату аудита,
            поэтому стоимость позиций и связанный P&L не входят в допуск ±$0.01.
          </CardDescription>
        </div>
      </CardHeader>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Активная себестоимость" value={formatUsd(valuation.activeCostUsd)} />
        <Metric label="Стоимость позиций" value={formatUsd(valuation.activeValueUsd)} />
        <Metric label="Нереализованный P&L" value={formatUsd(valuation.unrealizedPnlUsd)} />
        <Metric label="Капитал" value={formatUsd(valuation.equityUsd)} />
        <Metric label="Кэш" value={formatUsd(valuation.cashUsd)} />
        <Metric label="Реализованный P&L" value={formatUsd(valuation.realizedPnlUsd)} />
        <Metric label="Итого P&L" value={formatUsd(valuation.totalPnlUsd)} />
        <Metric
          label="Без цен"
          value={countFormatter.format(valuation.missingPrices.length)}
          hint={valuation.missingPrices.join(', ') || 'Все позиции оценены'}
        />
      </div>

      <div className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-600">
        Для сравнения, snapshot Phase 3: позиции{' '}
        {formatUsd(valuation.controlSnapshot.activeValueUsd)}, капитал{' '}
        {formatUsd(valuation.controlSnapshot.equityUsd)}, нереализованный P&L{' '}
        {formatUsd(valuation.controlSnapshot.unrealizedPnlUsd)}, итого P&L{' '}
        {formatUsd(valuation.controlSnapshot.totalPnlUsd)}. Разница объясняется изменением цен
        Source после аудита и четырьмя известными изменениями ордеров; транзакционные суммы и
        активная себестоимость сверены выше.
      </div>
    </Card>
  );
}
