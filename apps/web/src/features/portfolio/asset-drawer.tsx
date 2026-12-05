import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { CheckIcon } from '@/components/ui/icons';
import { TokenIcon } from '@/components/token-icon';
import { fetchPortfolioAsset } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import {
  formatDate,
  formatPrice,
  formatSignedUsdTight,
  formatTokenAmountCompact,
  formatUsdTight,
  pluralizeRu,
  pnlTone,
} from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { TradeGroupSummary } from '@nexter/contracts';
import { TokenPriceChart } from '../watchlist/token-price-chart';

const statusLabels: Record<string, string> = {
  open: 'Открыта',
  partial: 'Частично',
  closed: 'Закрыта',
  reserve: 'Резерв',
  for_sale: 'В продажу',
};

const statusTones: Record<string, 'success' | 'warning' | 'neutral' | 'info'> = {
  open: 'success',
  partial: 'warning',
  closed: 'neutral',
  reserve: 'info',
  for_sale: 'warning',
};

type MetricSurface = 'emerald' | 'sky' | 'amber' | 'violet' | 'rose';

function Metric({
  label,
  value,
  hint,
  tone,
  surface,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
  surface: MetricSurface;
}) {
  return (
    <div className={`tone-surface tone-surface-${surface} rounded-xl border p-3`}>
      <div className="text-xs text-zinc-500">{label}</div>
      <div
        className={`mt-1 font-mono text-lg font-semibold tabular-nums ${tone ?? 'text-zinc-900'}`}
      >
        {value}
      </div>
      {hint ? <div className="mt-1 text-xs text-zinc-500">{hint}</div> : null}
    </div>
  );
}

export function AssetDrawer({
  assetId,
  onClose,
  onOpenOrder,
  onSellOrders,
  logoFallback,
}: {
  assetId: string | null;
  onClose: () => void;
  onOpenOrder?: (group: TradeGroupSummary) => void;
  onSellOrders?: (groups: TradeGroupSummary[]) => void;
  logoFallback?: string | null;
}) {
  const detail = useQuery({
    queryKey: ['portfolio-asset', assetId],
    queryFn: () => fetchPortfolioAsset(assetId as string),
    enabled: Boolean(assetId),
  });
  const [ordersLimit, setOrdersLimit] = useState(10);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setOrdersLimit(10);
    setSelectedOrderIds(new Set());
  }, [assetId]);

  const data = detail.data;
  const position = data?.position;
  const activeOrders = (data?.tradeGroups ?? []).filter((group) => group.status !== 'closed');
  const selectedGroups = activeOrders.filter((group) => selectedOrderIds.has(group.id));

  useEffect(() => {
    const activeIds = new Set(
      (detail.data?.tradeGroups ?? [])
        .filter((group) => group.status !== 'closed')
        .map((group) => group.id),
    );
    setSelectedOrderIds((current) => {
      const next = new Set([...current].filter((id) => activeIds.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [detail.data]);

  function toggleOrder(groupId: string): void {
    setSelectedOrderIds((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }

  return (
    <Drawer
      open={Boolean(assetId)}
      onClose={onClose}
      title={data ? `${data.asset.symbol} · ${data.asset.name}` : 'Актив'}
      titleIcon={
        data ? (
          <TokenIcon
            logoUrl={data.asset.logoUrl ?? logoFallback ?? null}
            symbol={data.asset.symbol}
          />
        ) : undefined
      }
      description={
        data
          ? `${data.asset.chainCode} · ${data.asset.isVerified ? 'проверенный актив' : 'непроверенный актив'}`
          : undefined
      }
      footer={
        data ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" onClick={onClose}>
              Готово
            </Button>
            {selectedGroups.length > 0 && onSellOrders ? (
              <Button onClick={() => onSellOrders(selectedGroups)}>
                Продать · {selectedGroups.length}
              </Button>
            ) : null}
          </div>
        ) : null
      }
    >
      {detail.isPending ? <LoadingRows rows={6} /> : null}
      {detail.isError ? (
        <ErrorState
          message={toRussianError(detail.error, 'Не удалось загрузить актив')}
          onRetry={() => void detail.refetch()}
        />
      ) : null}

      {data ? (
        <div className="space-y-5">
          <Card>
            <div className="mt-1">
              <TokenPriceChart entryId={data.watchlistId} assetId={data.asset.id} />
            </div>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            <Metric
              surface="emerald"
              label="Количество"
              value={position ? formatTokenAmountCompact(position.amount, 8) : '—'}
              hint={data.asset.symbol}
            />
            <Metric
              surface="sky"
              label="Цена"
              value={formatPrice(position?.priceUsd ?? data.quote?.priceUsd ?? null)}
              hint="Последняя цена"
            />
            <Metric
              surface="amber"
              label="Стоимость"
              value={formatUsdTight(position?.valueUsd ?? null)}
              hint="По текущей цене"
            />
            <Metric
              surface="violet"
              label="Нереализованный P&L"
              value={formatSignedUsdTight(position?.unrealizedPnlUsd ?? null)}
              hint={`Себестоимость ${formatUsdTight(position?.costBasisUsd ?? null)}`}
              tone={pnlTone(position?.unrealizedPnlUsd)}
            />
          </div>

          <Card>
            <CardTitle hint="Галочка выбирает ордер для массовой продажи, клик по строке открывает один ордер.">
              Ордера
            </CardTitle>
            <CardDescription>
              {activeOrders.length === 0
                ? 'Активных ордеров нет.'
                : `${activeOrders.length} ${pluralizeRu(activeOrders.length, 'активный ордер', 'активных ордера', 'активных ордеров')} по активу.`}
            </CardDescription>
            {activeOrders.length === 0 ? (
              <p className="mt-3 text-sm text-zinc-600">
                Закрытые ордера доступны в журнале ордеров.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {activeOrders.slice(0, ordersLimit).map((group, index) => {
                  const selected = selectedOrderIds.has(group.id);
                  return (
                    <div
                      key={group.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Открыть ордер ${data.asset.symbol} №${index + 1}`}
                      title="Открыть закрытие ордера"
                      onClick={() => onOpenOrder?.(group)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onOpenOrder?.(group);
                        }
                      }}
                      className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
                        selected
                          ? 'border-emerald-400 bg-emerald-50/50 ring-1 ring-emerald-200'
                          : 'border-zinc-200 hover:border-emerald-300 hover:bg-zinc-50/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <button
                            type="button"
                            aria-pressed={selected}
                            aria-label={
                              selected
                                ? `Снять выбор с ордера ${data.asset.symbol} №${index + 1}`
                                : `Выбрать ордер ${data.asset.symbol} №${index + 1}`
                            }
                            title={selected ? 'Снять выбор' : 'Выбрать для массовой продажи'}
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleOrder(group.id);
                            }}
                            onKeyDown={(event) => event.stopPropagation()}
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
                              selected
                                ? 'border-emerald-500 bg-emerald-500 text-white'
                                : 'border-zinc-300 bg-white text-zinc-300 hover:border-emerald-400 hover:text-emerald-500'
                            }`}
                          >
                            <CheckIcon className="h-5 w-5" />
                          </button>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-zinc-900">
                                Ордер #{index + 1}
                              </span>
                              <Badge tone={statusTones[group.status] ?? 'neutral'}>
                                {statusLabels[group.status] ?? group.status}
                              </Badge>
                              <span className="text-[11px] text-zinc-500">{group.source}</span>
                            </div>
                            <div className="mt-0.5 text-xs text-zinc-500">
                              Открыт {formatDate(group.openedAt)} · {group.holdingDays} дн.
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div
                            className={`font-mono text-lg font-semibold ${pnlTone(group.totalPnlUsd)}`}
                          >
                            {formatSignedUsdTight(group.totalPnlUsd)}
                          </div>
                          <div className="text-xs text-zinc-500">
                            {group.returnPct ? `${group.returnPct}%` : '—'}
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border border-zinc-100 bg-zinc-50/60 p-2 text-[11px] sm:grid-cols-4">
                        <div className="min-w-0" title="Часть вложений, которая ещё не продана">
                          <div className="text-zinc-500">Вложено в остаток</div>
                          <div className="break-words font-mono text-zinc-800">
                            {formatUsdTight(group.remainingCostBasisUsd)}
                          </div>
                        </div>
                        <div className="min-w-0" title="Сколько токена осталось в этом ордере">
                          <div className="text-zinc-500">Остаток токена</div>
                          <div className="break-all font-mono text-zinc-800">
                            {formatTokenAmountCompact(group.remainingAmount, 8)} {data.asset.symbol}
                          </div>
                        </div>
                        <div className="min-w-0" title="Сумма всех покупок по ордеру">
                          <div className="text-zinc-500">Куплено всего</div>
                          <div className="break-words font-mono text-zinc-800">
                            {formatUsdTight(group.buyUsd)}
                          </div>
                        </div>
                        <div
                          className="min-w-0"
                          title="Сумма всех продаж по ордеру; у активного ордера может быть частичная продажа"
                        >
                          <div className="text-zinc-500">Продано всего</div>
                          <div className="break-words font-mono text-zinc-800">
                            {Number(group.sellUsd) > 0 ? formatUsdTight(group.sellUsd) : '—'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {activeOrders.length > ordersLimit ? (
              <div className="mt-3 flex justify-center">
                <Button
                  variant="secondary"
                  className="h-8 px-3 text-xs"
                  onClick={() => setOrdersLimit((current) => current + 10)}
                >
                  Ещё
                </Button>
              </div>
            ) : null}
          </Card>
        </div>
      ) : null}
    </Drawer>
  );
}
