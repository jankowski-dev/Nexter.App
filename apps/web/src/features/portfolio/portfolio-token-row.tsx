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
  formatUsdCompact,
  pnlTone,
} from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { formatTokenAmountForPrice } from '@/lib/token-amount';
import { useEffect, useMemo, useRef, useState } from 'react';
import { OrderReturnBar } from './order-return-bar';
import type { Asset, PortfolioTokenSummary, TradeGroupSummary } from '@nexter/contracts';

export function orderPnlSplit(
  positiveUsd: string,
  negativeUsd: string,
): { positiveShare: number; negativeShare: number } {
  const positive = new Decimal(positiveUsd || '0').abs();
  const negative = new Decimal(negativeUsd || '0').abs();
  const total = positive.plus(negative);
  if (total.isZero()) return { positiveShare: 0, negativeShare: 0 };
  return {
    positiveShare: positive.div(total).mul(100).toNumber(),
    negativeShare: negative.div(total).mul(100).toNumber(),
  };
}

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
  const rootRef = useRef<HTMLDivElement>(null);
  const anchorIndexRef = useRef<number | null>(null);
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
  const split = orderPnlSplit(item.positiveUnrealizedUsd, item.negativeUnrealizedUsd);
  const price = marketPriceUsd ?? item.priceUsd;

  useEffect(() => {
    setSelectedIds((current) => {
      const active = new Set(orders.map((group) => group.id));
      const next = new Set([...current].filter((id) => active.has(id)));
      if (next.size === 0) anchorIndexRef.current = null;
      return next.size === current.size ? current : next;
    });
  }, [orders]);

  useEffect(() => {
    if (!expanded || selectedIds.size === 0) return;

    function onPointerDown(event: MouseEvent) {
      if (rootRef.current?.contains(event.target as Node)) return;
      setSelectedIds(new Set());
      anchorIndexRef.current = null;
    }

    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [expanded, selectedIds.size]);

  function toggleExpanded(): void {
    if (expanded) {
      setSelectedIds(new Set());
      anchorIndexRef.current = null;
    }
    setExpanded(!expanded);
  }

  function selectOrder(groupId: string, index: number, shiftKey: boolean): void {
    setSelectedIds((current) => {
      const next = new Set(current);
      const anchor = anchorIndexRef.current;
      if (shiftKey && anchor !== null) {
        const start = Math.min(anchor, index);
        const end = Math.max(anchor, index);
        for (let item = start; item <= end; item += 1) {
          const group = orders[item];
          if (group) next.add(group.id);
        }
        return next;
      }

      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      anchorIndexRef.current = index;
      return next;
    });
  }

  return (
    <div
      ref={rootRef}
      className="ui2-portfolio-token overflow-hidden rounded-xl bg-zinc-50 transition-colors hover:bg-zinc-100"
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Свернуть' : 'Раскрыть'} ордера ${item.asset.symbol}`}
        onClick={toggleExpanded}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            toggleExpanded();
          }
        }}
        className="block w-full cursor-pointer p-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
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
            <div className="text-[10px] text-zinc-500">PL</div>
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

          <div className="hidden w-[8px] shrink-0 min-[1850px]:block" aria-hidden />

          <div
            className="flex w-[240px] shrink-0 items-center gap-2"
            title={`Прибыльные: ${formatUsd(item.positiveUnrealizedUsd)} (${item.positiveOrdersCount}) · Убыточные: ${formatUsd(item.negativeUnrealizedUsd)} (${item.negativeOrdersCount})`}
          >
            <span className="w-[58px] shrink-0 truncate text-right font-mono text-[13px] font-semibold tabular-nums text-positive">
              {formatUsdCompact(item.positiveUnrealizedUsd)}
            </span>
            <div className="flex h-2.5 w-[108px] shrink-0 overflow-hidden rounded-full bg-zinc-200">
              {split.positiveShare + split.negativeShare > 0 ? (
                <>
                  <span
                    className="h-full bg-positive"
                    style={{ width: `${split.positiveShare}%` }}
                  />
                  <span
                    className="h-full bg-negative"
                    style={{ width: `${split.negativeShare}%` }}
                  />
                </>
              ) : null}
            </div>
            <span className="w-[58px] shrink-0 truncate text-left font-mono text-[13px] font-semibold tabular-nums text-negative">
              {formatUsdCompact(item.negativeUnrealizedUsd)}
            </span>
          </div>

          <div className="hidden w-[8px] shrink-0 min-[1850px]:block" aria-hidden />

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
              tone="text-sky-600"
            />
            <Metric
              label="Минус"
              value={formatUsd(item.negativeUnrealizedUsd)}
              tone="text-red-700"
            />
          </div>

          <div className="hidden min-w-0 flex-1 min-[1850px]:block" aria-hidden />

          <div className="ml-auto flex shrink-0 items-center gap-1">
            {selectedGroups.length > 0 ? (
              <Button
                variant="danger"
                className="h-8 px-2.5 text-xs"
                onClick={(event) => {
                  event.stopPropagation();
                  onSellOrders(selectedGroups);
                }}
              >
                Продать · {selectedGroups.length}
              </Button>
            ) : (
              <Button
                variant="info"
                className="h-8 px-2.5 text-xs"
                onClick={(event) => {
                  event.stopPropagation();
                  onBuy(item.asset);
                }}
              >
                Купить
              </Button>
            )}
          </div>
        </div>
      </div>

      <div
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
          expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="ui2-portfolio-orders bg-white px-3 pb-3 pt-0.5">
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
                          ? 'text-sky-600'
                          : purchasePrice.gt(price)
                            ? 'text-red-600'
                            : 'text-zinc-800'
                        : undefined;
                    const returnValue = returnPct?.toNumber() ?? null;
                    return (
                      <div
                        key={group.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selected}
                        aria-label={`Ордер ${item.asset.symbol} №${index + 1}`}
                        onClick={(event) => selectOrder(group.id, index, event.shiftKey)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            selectOrder(group.id, index, event.shiftKey);
                          }
                        }}
                        className={`ui2-portfolio-order cursor-pointer select-none rounded-lg border p-2.5 text-sm transition-colors min-[1850px]:-mx-[9px] ${
                          selected
                            ? 'border-sky-600 bg-sky-50/70'
                            : 'border-zinc-200 bg-white hover:border-sky-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 min-[1850px]:flex-nowrap">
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
                                selectOrder(group.id, index, event.shiftKey);
                              }}
                              onKeyDown={(event) => event.stopPropagation()}
                              className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                                selected
                                  ? 'border-sky-600 bg-sky-600 text-white'
                                  : 'border-zinc-300 bg-white text-zinc-300 hover:border-sky-400 hover:text-sky-500'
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

                          <div className="w-[116px] shrink-0 text-right">
                            <div className="text-[10px] text-zinc-500">PL</div>
                            <div
                              className={`mt-0.5 font-mono text-[13px] font-semibold ${pnlTone(
                                group.totalPnlUsd,
                              )}`}
                            >
                              {formatSignedUsd(group.totalPnlUsd)}
                            </div>
                          </div>

                          <div className="w-[119px] shrink-0 text-right">
                            <div className="text-[10px] text-zinc-500">Курс покупки</div>
                            <div
                              className={`mt-0.5 font-mono text-[13px] font-semibold ${
                                purchaseTone ?? 'text-zinc-800'
                              }`}
                            >
                              {purchasePrice ? formatPrice(purchasePrice.toFixed(18)) : '—'}
                            </div>
                          </div>

                          <OrderReturnBar value={returnValue} />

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
                              variant="danger"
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
