import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { ImportSummary } from '@nexter/contracts';
import {
  countFormatter,
  formatSignedCount,
  formatSignedUsd,
  formatUsd,
  valueTone,
} from './helpers';

export function ControlCard({ summary }: { summary: ImportSummary }) {
  const rows: Array<{
    label: string;
    baseline: string | number;
    expected: string | number;
    delta: string | number;
    usd?: boolean;
  }> = [
    {
      label: 'Ордера',
      baseline: summary.control.baseline.orders,
      expected: summary.control.expected.orders,
      delta: summary.control.deltas.orders,
    },
    {
      label: 'Закрытые',
      baseline: summary.control.baseline.closedOrders,
      expected: summary.control.expected.closedOrders,
      delta: summary.control.deltas.closedOrders,
    },
    {
      label: 'Активные',
      baseline: summary.control.baseline.activeOrders,
      expected: summary.control.expected.activeOrders,
      delta: summary.control.deltas.activeOrders,
    },
    {
      label: 'Покупки',
      baseline: summary.control.baseline.buyUsd,
      expected: summary.control.expected.buyUsd,
      delta: summary.control.deltas.buyUsd,
      usd: true,
    },
    {
      label: 'Продажи',
      baseline: summary.control.baseline.sellUsd,
      expected: summary.control.expected.sellUsd,
      delta: summary.control.deltas.sellUsd,
      usd: true,
    },
    {
      label: 'Пополнения',
      baseline: summary.control.baseline.depositsUsd,
      expected: summary.control.expected.depositsUsd,
      delta: summary.control.deltas.depositsUsd,
      usd: true,
    },
    {
      label: 'Выводы',
      baseline: summary.control.baseline.withdrawalsUsd,
      expected: summary.control.expected.withdrawalsUsd,
      delta: summary.control.deltas.withdrawalsUsd,
      usd: true,
    },
    {
      label: 'Реализованный P&L',
      baseline: summary.control.baseline.realizedPnlUsd,
      expected: summary.control.expected.realizedPnlUsd,
      delta: summary.control.deltas.realizedPnlUsd,
      usd: true,
    },
    {
      label: 'Кэш',
      baseline: summary.control.baseline.cashUsd,
      expected: summary.control.expected.cashUsd,
      delta: summary.control.deltas.cashUsd,
      usd: true,
    },
    {
      label: 'Активная себестоимость',
      baseline: summary.control.baseline.activeCostUsd,
      expected: summary.control.expected.activeCostUsd,
      delta: summary.control.deltas.activeCostUsd,
      usd: true,
    },
  ];
  const display = (value: string | number, usd?: boolean) =>
    usd ? formatUsd(String(value)) : countFormatter.format(Number(value));

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Сверка с контролем 429 ордеров</CardTitle>
          <CardDescription>
            Базовый снимок Phase 3 восстанавливается из текущего экспорта с учётом известных
            изменений.
          </CardDescription>
        </div>
        {summary.control.applicable ? (
          <span
            className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
              summary.control.matches
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {summary.control.matches ? 'Сходится' : 'Расхождение'}
          </span>
        ) : (
          <span className="inline-flex shrink-0 rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
            Не применимо
          </span>
        )}
      </CardHeader>

      {summary.control.applicable ? (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                  <th className="py-2 pr-4 font-medium">Показатель</th>
                  <th className="py-2 pr-4 text-right font-medium">Снимок 429</th>
                  <th className="py-2 pr-4 text-right font-medium">Эталон</th>
                  <th className="py-2 text-right font-medium">Δ</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.label}
                    className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                  >
                    <td className="py-2 pr-4 text-zinc-600">{row.label}</td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums text-zinc-800">
                      {display(row.baseline, row.usd)}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums text-zinc-600">
                      {display(row.expected, row.usd)}
                    </td>
                    <td
                      className={`py-2 text-right font-mono tabular-nums ${valueTone(row.delta)}`}
                    >
                      {row.usd
                        ? formatSignedUsd(String(row.delta))
                        : formatSignedCount(Number(row.delta))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-600">
            <div className="font-medium text-zinc-700">Известные изменения после снимка</div>
            <div className="mt-1">
              Новые ордера: {summary.control.adjustments.addedOrderIds.join(', ') || '—'}. Закрыты
              после снимка:{' '}
              {summary.control.adjustments.closedAfterSnapshotOrderIds.join(', ') || '—'}.
            </div>
          </div>
        </>
      ) : (
        <p className="text-sm text-zinc-600">
          Сверка с базовым снимком 429 ордеров применима только к исходному экспорту из 431 ордера
          (ID до 466 включительно). Для этого экспорта она не выполняется; итоги текущего экспорта
          показаны выше.
        </p>
      )}
    </Card>
  );
}
