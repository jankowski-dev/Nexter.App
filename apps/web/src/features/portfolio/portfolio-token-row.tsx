import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckIcon } from '@/components/ui/icons';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { TokenIcon } from '@/components/token-icon';
import { fetchPortfolioAsset } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import {
  formatDate,
  formatPct,
  formatPrice,
  formatSignedUsd,
  formatUsd,
  pluralizeRu,
  pnlTone,
} from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { formatTokenAmountForPrice } from '@/lib/token-amount';
import { useEffect, useMemo, useState } from 'react';
import type { Asset, PortfolioTokenSummary, TradeGroupSummary } from '@nexter/contracts';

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

function Metric({
  label,
  value,
  tone,
  subvalue,
}: {
  label: string;
  value: string;
  tone?: string;
  subvalue?: string;
}) {
  return (
    <div className="min-w-0" data-metric={label}>
      <div className="text-[10px] text-zinc-500">{label}</div>
      <div
        className={`mt-0.5 break-words font-mono text-xs font-semibold tabular-nums ${tone ?? 'text-zinc-800'}`}
      >
        {value}
      </div>
      {subvalue ? <div className="mt-0.5 text-[10px] text-zinc-500">{subvalue}</div> : null}
    </div>
  );
}

export function PortfolioTokenRow({
  item,
  logoFallback,
  marketPriceUsd,
  onBuy,
  onOpenOrder,
  onSellOrders,
}: {
  item: PortfolioTokenSummary;
  logoFallback?: string | null;
  marketPriceUsd: string | null;
  onBuy: (asset: Asset) => void;
  onOpenOrder: (group: TradeGroupSummary) => void;
  onSellOrders: (groups: TradeGroupSummary[]) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const detail = useQuery({
    queryKey: ['portfolio-token-orders', item.asset.id],
    queryFn: () => fetchPortfolioAsset(item.asset.id),
    enabled: expanded,
    refetchInterval: expanded ? 15_000 : false,
  });

  const orders = useMemo(
    () => (detail.data?.tradeGroups ?? []).filter((group) => group.status !== 'closed'),
    [detail.data?.tradeGroups],
  );
  const selectedGroups = orders.filter((group) => selectedIds.has(group.id));
  const totalOrders = item.positiveOrdersCount + item.negativeOrdersCount;
  const positiveShare = totalOrders > 0 ? (item.positiveOrdersCount / totalOrders) * 100 : 0;
  const price = marketPriceUsd ?? item.priceUsd;
  const totalInvested = useMemo(
    () => orders.reduce((sum, group) => sum.plus(group.remainingCostBasisUsd), new Decimal(0)),
    [orders],
  );

  useEffect(() => {
    setSelectedIds((current) => {
      const active = new Set(orders.map((group) => group.id));
      const next = new Set([...current].filter((id) => active.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [orders]);

  function toggleOrder(groupId: string): void {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-200 transition-colors hover:border-emerald-300">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Свернуть' : 'Раскрыть'} ордера ${item.asset.symbol}`}
        onClick={() => setExpanded((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setExpanded((value) => !value);
          }
        }}
        className="block w-full cursor-pointer p-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 min-[1850px]:flex-nowrap">
          <div className="flex w-[190px] shrink-0 items-center gap-2.5 min-[1850px]:w-[210px]">
            <TokenIcon
              logoUrl={logoFallback ?? item.asset.logoUrl}
              symbol={item.asset.symbol}
              className="h-9 w-9 text-[10px]"
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-zinc-900">
                {item.asset.symbol}
              </div>
              <div className="truncate text-[11px] text-zinc-500">
                {item.asset.name} · {item.asset.chainCode}
              </div>
            </div>
          </div>

          <div
            className="w-[125px] shrink-0"
            title="Реализованный + нереализованный по активным ордерам"
          >
            <div className="text-[10px] text-zinc-500">P&L</div>
            <div
              className={`mt-0.5 font-mono text-xl font-semibold tracking-tight ${pnlTone(
                item.totalPnlUsd,
              )}`}
            >
              {formatSignedUsd(item.totalPnlUsd)}
            </div>
          </div>

          <div className="w-[160px] shrink-0" title="Текущий курс и изменение за 24 часа">
            <div className="text-[10px] text-zinc-500">Курс</div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span
                className={`font-mono text-lg font-semibold tracking-tight ${pnlTone(item.change24hPct)}`}
              >
                {formatPrice(price)}
              </span>
              <span className={`text-xs font-medium ${pnlTone(item.change24hPct)}`}>
                {item.change24hPct ? formatPct(item.change24hPct) : '—'}
              </span>
            </div>
          </div>

          <div
            className="flex w-[120px] shrink-0 items-center gap-2"
            title="Паритет прибыльных и убыточных активных ордеров"
          >
            <span className="font-mono text-[10px] text-emerald-700">
              {item.positiveOrdersCount}
            </span>
            <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-zinc-200">
              {totalOrders > 0 ? (
                <>
                  <span className="h-full bg-emerald-500" style={{ width: `${positiveShare}%` }} />
                  <span className="h-full flex-1 bg-red-500" />
                </>
              ) : null}
            </div>
            <span className="font-mono text-[10px] text-red-600">{item.negativeOrdersCount}</span>
          </div>

          <div className="hidden w-[120px] shrink-0 min-[1850px]:block" aria-hidden />

          <div className="ml-auto grid min-w-0 grid-cols-2 gap-x-4 gap-y-2 text-right sm:grid-cols-3 xl:grid-cols-[90px_100px_95px_95px_70px_70px] xl:justify-end min-[1850px]:ml-0">
            <Metric label="Кол-во" value={formatTokenAmountForPrice(item.remainingAmount, price)} />
            <Metric label="Инвестировано" value={formatUsd(item.investedUsd)} />
            <Metric label="Капитал" value={formatUsd(item.currentValueUsd)} />
            <Metric
              label="Средний курс"
              value={item.breakEvenPriceUsd ? formatPrice(item.breakEvenPriceUsd) : '—'}
            />
            <Metric
              label="Плюс"
              value={formatUsd(item.positiveUnrealizedUsd)}
              tone="text-emerald-700"
            />
            <Metric
              label="Минус"
              value={formatUsd(item.negativeUnrealizedUsd)}
              tone="text-red-700"
            />
          </div>

          <div className="hidden min-w-0 flex-1 min-[1850px]:block" aria-hidden />

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Button
              variant="secondary"
              className="h-8 px-2.5 text-xs"
              onClick={(event) => {
                event.stopPropagation();
                onBuy(item.asset);
              }}
            >
              Купить
            </Button>
          </div>
        </div>
      </div>

      <div
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="border-t border-zinc-200 bg-zinc-50/50 p-3">
            {detail.isPending ? <LoadingRows rows={2} /> : null}
            {detail.isError ? (
              <ErrorState
                message={toRussianError(detail.error, 'Не удалось загрузить ордера')}
                onRetry={() => void detail.refetch()}
              />
            ) : null}
            {!detail.isPending && !detail.isError && orders.length === 0 ? (
              <p className="text-sm text-zinc-600">Активных ордеров нет.</p>
            ) : null}
            {orders.length > 0 ? (
              <>
                <div className="mb-2 flex h-8 items-center justify-between gap-2">
                  <span className="text-xs text-zinc-500">
                    {orders.length} {pluralizeRu(orders.length, 'ордер', 'ордера', 'ордеров')}
                  </span>
                  {selectedGroups.length > 0 ? (
                    <Button
                      className="h-8 px-3 text-xs"
                      onClick={() => onSellOrders(selectedGroups)}
                    >
                      Продать · {selectedGroups.length}
                    </Button>
                  ) : null}
                </div>
                <div className="space-y-2">
                  {orders.map((group, index) => {
                    const selected = selectedIds.has(group.id);
                    const remaining = new Decimal(group.remainingAmount);
                    const invested = new Decimal(group.remainingCostBasisUsd);
                    const purchasePrice = remaining.gt(0) ? invested.div(remaining) : null;
                    const capital = price && remaining.gt(0) ? remaining.mul(price) : null;
                    const returnPct =
                      capital && invested.gt(0) ? capital.div(invested).minus(1).mul(100) : null;
                    const purchaseTone =
                      purchasePrice && price
                        ? purchasePrice.lt(price)
                          ? 'text-emerald-700'
                          : purchasePrice.gt(price)
                            ? 'text-red-600'
                            : 'text-zinc-800'
                        : undefined;
                    const investedShare = totalInvested.gt(0)
                      ? invested.div(totalInvested).mul(100).toNumber()
                      : 0;
                    const orderPnl = group.totalPnlUsd ? new Decimal(group.totalPnlUsd) : null;
                    const orderBarTone = orderPnl?.lt(0)
                      ? 'bg-red-500'
                      : orderPnl?.gt(0)
                        ? 'bg-emerald-500'
                        : 'bg-zinc-400';
                    return (
                      <div
                        key={group.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selected}
                        aria-label={`Ордер ${item.asset.symbol} №${index + 1}`}
                        onClick={() => toggleOrder(group.id)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            toggleOrder(group.id);
                          }
                        }}
                        className={`cursor-pointer rounded-lg border p-2.5 text-sm transition-colors min-[1850px]:-mx-[9px] ${
                          selected
                            ? 'border-emerald-400 bg-emerald-50/70'
                            : 'border-zinc-200 bg-white hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 min-[1850px]:flex-nowrap">
                          <div className="flex w-[190px] shrink-0 items-center gap-2.5 min-[1850px]:w-[210px]">
                            <button
                              type="button"
                              aria-pressed={selected}
                              aria-label={
                                selected
                                  ? `Снять выбор с ордера ${item.asset.symbol} №${index + 1}`
                                  : `Выбрать ордер ${item.asset.symbol} №${index + 1}`
                              }
                              onClick={(event) => {
                                event.stopPropagation();
                                toggleOrder(group.id);
                              }}
                              onKeyDown={(event) => event.stopPropagation()}
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                selected
                                  ? 'border-emerald-500 bg-emerald-500 text-white'
                                  : 'border-zinc-300 bg-white text-zinc-300 hover:border-emerald-400 hover:text-emerald-500'
                              }`}
                            >
                              <CheckIcon className="h-4 w-4" />
                            </button>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-zinc-900">
                                  Ордер #{index + 1}
                                </span>
                                <Badge tone={statusTones[group.status] ?? 'neutral'}>
                                  {statusLabels[group.status] ?? group.status}
                                </Badge>
                              </div>
                              <div className="text-[10px] text-zinc-500">
                                Открыт {formatDate(group.openedAt)} · {group.holdingDays} дн.
                              </div>
                            </div>
                          </div>

                          <div className="w-[125px] shrink-0 text-right">
                            <div className="text-[10px] text-zinc-500">P&L</div>
                            <div
                              className={`mt-0.5 font-mono text-[13px] font-semibold ${pnlTone(
                                group.totalPnlUsd,
                              )}`}
                            >
                              {formatSignedUsd(group.totalPnlUsd)}
                            </div>
                            {returnPct ? (
                              <div
                                className={`mt-0.5 font-mono text-[10px] ${pnlTone(
                                  returnPct.toString(),
                                )}`}
                              >
                                {formatPct(returnPct.toFixed(2))}
                              </div>
                            ) : null}
                          </div>

                          <div className="w-[160px] shrink-0 text-right">
                            <div className="text-[10px] text-zinc-500">Текущий курс</div>
                            <div className="mt-0.5 font-mono text-[13px] font-semibold text-zinc-800">
                              {formatPrice(price)}
                            </div>
                          </div>

                          <div className="w-[120px] shrink-0 text-right">
                            <div className="text-[10px] text-zinc-500">Курс покупки</div>
                            <div
                              className={`mt-0.5 font-mono text-[13px] font-semibold ${
                                purchaseTone ?? 'text-zinc-800'
                              }`}
                            >
                              {purchasePrice ? formatPrice(purchasePrice.toFixed(18)) : '—'}
                            </div>
                          </div>

                          <div className="w-[120px] shrink-0 text-right">
                            <div className="flex h-2 overflow-hidden rounded-full bg-zinc-200">
                              <span
                                className={`h-full ${orderBarTone}`}
                                style={{ width: `${Math.max(2, investedShare)}%` }}
                              />
                            </div>
                            <div className="mt-1 text-[10px] text-zinc-500">
                              {investedShare.toFixed(0)}%
                            </div>
                          </div>

                          <div className="ml-auto grid grid-cols-2 gap-x-4 gap-y-1 text-right sm:grid-cols-3 xl:grid-cols-[90px_100px_95px] min-[1850px]:ml-0">
                            <Metric
                              label="Токены"
                              value={`${formatTokenAmountForPrice(group.remainingAmount, price)} ${item.asset.symbol}`}
                            />
                            <Metric
                              label="Инвестировано"
                              value={formatUsd(group.remainingCostBasisUsd)}
                            />
                            <Metric
                              label="Капитал"
                              value={capital ? formatUsd(capital.toFixed(2)) : '—'}
                            />
                          </div>

                          <div className="hidden min-w-0 flex-1 min-[1850px]:block" aria-hidden />

                          <div className="ml-auto flex shrink-0 items-center gap-1">
                            <Button
                              variant="secondary"
                              className="h-8 px-2.5 text-xs"
                              onClick={(event) => {
                                event.stopPropagation();
                                onOpenOrder(group);
                              }}
                            >
                              Продать
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
