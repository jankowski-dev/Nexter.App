import { Card, CardTitle } from '@/components/ui/card';
import { fetchSwapOrders } from '@/lib/api';
import { formatDate, formatTokenAmount, formatUsd } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import type { SwapOrderSummary } from '@nexter/contracts';

const PROCESSING_STATES = new Set([
  'PENDING',
  'CHAIN_UNKNOWN',
  'MATCHED',
  'ACCOUNTING',
  'REPAIRING',
  'NOT_FOUND',
  'ACTION_REQUIRED',
]);

function humanStatus(order: SwapOrderSummary): string {
  switch (order.reconciliationState) {
    case 'CHAIN_UNKNOWN':
      return 'Проверяем сеть: индексер ещё не подтвердил покрытие';
    case 'PENDING':
      return 'Проверяем сеть автоматически';
    case 'MATCHED':
    case 'ACCOUNTING':
      return 'Транзакция найдена, учитываем';
    case 'REPAIRING':
      return 'Исполнено, исправляем учёт автоматически';
    case 'NOT_FOUND':
      return 'Не найдено: средства не списаны, можно повторить';
    case 'ACTION_REQUIRED':
      return 'Исполнено, но учёт требует проверки';
    default:
      return order.status;
  }
}

/**
 * Read-only view of swaps that the server is still reconciling. There is no
 * hash input: the server-side watcher owns recovery.
 */
export function SwapRecoveryPanel() {
  const query = useQuery({
    queryKey: ['swap-orders', 'processing'],
    queryFn: () => fetchSwapOrders({ limit: 50 }),
    refetchInterval: 15_000,
    retry: false,
  });

  const orders = (query.data?.data ?? []).filter(
    (order) =>
      PROCESSING_STATES.has(order.reconciliationState) &&
      order.status !== 'QUOTED' &&
      order.status !== 'EXPIRED',
  );

  return (
    <Card className="mb-4 border-amber-200 bg-amber-50/60">
      <div className="space-y-3 p-4">
        <div>
          <CardTitle>Операции в обработке</CardTitle>
          <p className="mt-1 text-xs text-zinc-600">
            Система сама проверяет сеть и учитывает сделку. Ручной хеш не нужен.
          </p>
        </div>

        {orders.length === 0 ? (
          <p className="text-sm text-zinc-500">Сейчас нет операций в обработке.</p>
        ) : (
          <div className="space-y-2">
            {orders.map((order) => (
              <div
                key={order.id}
                className="rounded-lg border border-amber-200 bg-white/70 p-3 text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-zinc-900">
                      {formatTokenAmount(order.amountIn, 8)} {order.tokenIn.symbol} →{' '}
                      {formatTokenAmount(order.amountOut, 8)} {order.tokenOut.symbol}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {formatDate(order.createdAt)}
                      {order.amountInUsd ? ` · ${formatUsd(order.amountInUsd)}` : ''}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800">
                    {humanStatus(order)}
                  </span>
                </div>
                {order.reconciliationError ? (
                  <p className="mt-1 text-xs text-zinc-500">{order.reconciliationError}</p>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
