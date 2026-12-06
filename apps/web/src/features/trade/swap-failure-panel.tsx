import { Card, CardTitle } from '@/components/ui/card';
import { fetchSwapOrders } from '@/lib/api';
import { formatDate, formatTokenAmount, formatUsd } from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { failedSwapMessage, recentFailedSwapOrders } from './swap-failure';

/**
 * Recent failed swap attempts. Terminal failures leave no ledger entry, so
 * without this block they would vanish from the processing panel entirely.
 */
export function SwapFailurePanel() {
  const query = useQuery({
    queryKey: ['swap-orders', 'recent-failed'],
    queryFn: () => fetchSwapOrders({ status: 'FAILED', limit: 20 }),
    refetchInterval: 30_000,
    retry: false,
  });
  const orders = recentFailedSwapOrders(query.data?.data ?? []);

  if (orders.length === 0) return null;

  return (
    <Card className="mb-4 border-rose-200 bg-rose-50/60">
      <div className="space-y-3 p-4">
        <div>
          <CardTitle>Неудачные обмены</CardTitle>
          <p className="mt-1 text-xs text-zinc-600">
            Транзакция не исполнена и не попала в операции. Если токены не списаны, обмен можно
            повторить.
          </p>
        </div>

        <div className="space-y-2">
          {orders.map((order) => (
            <div
              key={order.id}
              data-failed-swap={order.id}
              className="rounded-lg border border-rose-200 bg-white/70 p-3 text-sm"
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
                <span className="rounded-full bg-rose-100 px-2 py-1 text-xs font-medium text-rose-800">
                  Не исполнено
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-600">{failedSwapMessage(order)}</p>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
