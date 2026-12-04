import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { fetchSwapOrders, resolveSwapOrder } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDate, formatTokenAmount } from '@/lib/format';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { SwapOrderSummary } from '@nexter/contracts';

function ReviewRow({ order }: { order: SwapOrderSummary }) {
  const queryClient = useQueryClient();
  const [manualOpen, setManualOpen] = useState(false);
  const [transactionId, setTransactionId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: (body: Parameters<typeof resolveSwapOrder>[1]) => resolveSwapOrder(order.id, body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['swap-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['swap-orders', 'review'] }),
        queryClient.invalidateQueries({ queryKey: ['swap-orders', 'processing'] }),
        queryClient.invalidateQueries({ queryKey: ['positions'] }),
        queryClient.invalidateQueries({ queryKey: ['operations'] }),
      ]);
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось разрешить сделку')),
  });

  return (
    <div className="rounded-lg border border-amber-200 bg-white/70 p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-zinc-900">
            {formatTokenAmount(order.amountIn, 8)} {order.tokenIn.symbol} →{' '}
            {formatTokenAmount(order.amountOut, 8)} {order.tokenOut.symbol}
          </p>
          <p className="text-xs text-zinc-500">
            {formatDate(order.createdAt)}
            {order.reconciliationError ? ` · ${order.reconciliationError}` : ''}
          </p>
          {order.txHash ? (
            <p className="mt-1 break-all font-mono text-[11px] text-zinc-500">{order.txHash}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            className="h-8 px-3 text-xs"
            disabled={mutation.isPending || !order.txHash}
            title={order.txHash ? undefined : 'Кандидат ещё не подтверждён сетью'}
            onClick={() => mutation.mutate({ action: 'confirm', txHash: order.txHash as string })}
          >
            Подтвердить
          </Button>
          <Button
            variant="secondary"
            className="h-8 px-3 text-xs"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate({ action: 'reject' })}
          >
            Отклонить
          </Button>
          <Button
            variant="ghost"
            className="h-8 px-3 text-xs"
            disabled={mutation.isPending}
            onClick={() => setManualOpen((value) => !value)}
          >
            Учесть вручную
          </Button>
        </div>
      </div>

      {manualOpen ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Input
            value={transactionId}
            onChange={(event) => setTransactionId(event.target.value)}
            placeholder="ID операции из журнала"
            className="h-9 max-w-sm font-mono text-xs"
            autoComplete="off"
            spellCheck={false}
          />
          <Button
            className="h-8 px-3 text-xs"
            disabled={mutation.isPending || !transactionId.trim()}
            onClick={() =>
              mutation.mutate({ action: 'manual', transactionId: transactionId.trim() })
            }
          >
            Привязать операцию
          </Button>
        </div>
      ) : null}

      {error ? <p className="mt-2 text-xs text-red-700">{error}</p> : null}
    </div>
  );
}

/** Minimal owner review surface for the rare ambiguous or blocked swap. */
export function SwapReviewPanel() {
  const query = useQuery({
    queryKey: ['swap-orders', 'review'],
    queryFn: () => fetchSwapOrders({ reconciliationState: 'ACTION_REQUIRED', limit: 50 }),
    refetchInterval: 30_000,
    retry: false,
  });

  const orders = query.data?.data ?? [];
  if (orders.length === 0) return null;

  return (
    <Card className="mb-4 border-amber-300 bg-amber-50/80">
      <div className="space-y-3 p-4">
        <div>
          <CardTitle>Требует проверки</CardTitle>
          <p className="mt-1 text-xs text-zinc-600">
            Автоматика не смогла однозначно сопоставить сделку. Подтвердите кандидата, отклоните или
            привяжите готовую операцию из журнала.
          </p>
        </div>
        <div className="space-y-2">
          {orders.map((order) => (
            <ReviewRow key={order.id} order={order} />
          ))}
        </div>
      </div>
    </Card>
  );
}
