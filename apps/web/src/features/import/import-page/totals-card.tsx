import type { ImportSummary } from '@nexter/contracts';
import { countFormatter, formatUsd } from './helpers';
import { Metric } from './metric';

export function TotalsCard({ summary }: { summary: ImportSummary }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric
        label="Ордера"
        value={countFormatter.format(summary.counts.orders)}
        hint={`${countFormatter.format(summary.counts.closedOrders)} закрытых · ${countFormatter.format(
          summary.counts.activeOrders,
        )} активных`}
      />
      <Metric
        label="Покупки / продажи"
        value={formatUsd(summary.totals.buyUsd)}
        hint={`Продажи: ${formatUsd(summary.totals.sellUsd)}`}
      />
      <Metric
        label="Пополнения / выводы"
        value={formatUsd(summary.totals.depositsUsd)}
        hint={`Выводы: ${formatUsd(summary.totals.withdrawalsUsd)}`}
      />
      <Metric
        label="Кэш после импорта"
        value={formatUsd(summary.totals.cashUsd)}
        hint="USDT как денежный эквивалент, $1"
      />
      <Metric
        label="Реализованный P&L"
        value={formatUsd(summary.totals.realizedPnlUsd)}
        hint="По закрытым ордерам Notion"
      />
      <Metric
        label="Транзакции"
        value={countFormatter.format(summary.counts.transactions)}
        hint={`${countFormatter.format(summary.counts.newTransactions)} новых · ${countFormatter.format(
          summary.counts.skippedTransactions,
        )} уже было`}
      />
      <Metric
        label="Новые сделки"
        value={`${countFormatter.format(summary.counts.newOrders)} / ${countFormatter.format(
          summary.counts.updatedOrders,
        )}`}
        hint="Новые / обновлённые ордера"
      />
      <Metric
        label="Активы"
        value={countFormatter.format(summary.counts.sourceAssets)}
        hint={`${countFormatter.format(summary.counts.newAssets)} новых · ${countFormatter.format(
          summary.counts.reusedAssets,
        )} переиспользовано`}
      />
    </div>
  );
}
