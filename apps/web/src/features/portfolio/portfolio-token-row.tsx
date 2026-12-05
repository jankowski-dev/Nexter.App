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
  formatTokenAmountCompact,
  formatUsd,
  pluralizeRu,
  pnlTone,
} from '@/lib/format';
import { useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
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
    <div className="min-w-0">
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
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 xl:flex-nowrap">
          <div className="flex min-w-[150px] max-w-[210px] items-center gap-2.5">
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
            className="min-w-[120px]"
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

          <div className="min-w-[145px]" title="Текущий курс и изменение за 24 часа">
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
            className="min-w-[130px] shrink-0"
            title="Суммарное количество токена во всех активных ордерах"
          >
            <div className="text-[10px] text-zinc-500">Количество</div>
            <div className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums text-zinc-800">
              {formatTokenAmountCompact(item.remainingAmount, 8)}{' '}
              <span className="text-xs font-normal text-zinc-500">{item.asset.symbol}</span>
            </div>
          </div>

          <div
            className="min-w-[126px] shrink-0 border-l border-zinc-200 pl-3"
            title="Паритет прибыльных и убыточных активных ордеров"
          >
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-mono text-emerald-700">{item.positiveOrdersCount}</span>
              <span className="font-mono text-red-600">{item.negativeOrdersCount}</span>
            </div>
            <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-zinc-200">
              {totalOrders > 0 ? (
                <>
                  <span className="h-full bg-emerald-500" style={{ width: `${positiveShare}%` }} />
                  <span className="h-full flex-1 bg-red-500" />
                </>
              ) : null}
            </div>
            <div className="mt-1 text-[10px] text-zinc-500">прибыльные / убыточные</div>
          </div>

          <div className="ml-auto grid min-w-0 grid-cols-2 gap-x-4 gap-y-2 text-right sm:grid-cols-3 xl:grid-cols-[110px_105px_85px_85px_125px] xl:justify-end">
            <div
              className="text-right"
              title={`${formatUsd(item.investedUsd)} — инвестировано в активные ордера`}
            >
              <div className="text-[10px] text-zinc-500">Инвестировано</div>
              <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-zinc-800">
                {formatUsd(item.investedUsd)}
              </div>
            </div>
            <Metric label="Капитал" value={formatUsd(item.currentValueUsd)} />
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
            <Metric
              label="Средний курс"
              value={item.breakEvenPriceUsd ? formatPrice(item.breakEvenPriceUsd) : '—'}
            />
          </div>

          <div className="flex shrink-0 items-center gap-1">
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
            <span className="w-4 text-center text-xs text-zinc-400" aria-hidden>
              {expanded ? '▴' : '▾'}
            </span>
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
                <div className="mb-2 flex items-center justify-between gap-2">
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
                    const purchasePrice = remaining.gt(0)
                      ? new Decimal(group.remainingCostBasisUsd).div(remaining)
                      : null;
                    const capital = price && remaining.gt(0) ? remaining.mul(price) : null;
                    return (
                      <div
                        key={group.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Открыть ордер ${item.asset.symbol} №${index + 1}`}
                        onClick={() => onOpenOrder(group)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onOpenOrder(group);
                          }
                        }}
                        className={`cursor-pointer rounded-lg border p-2.5 text-sm transition-colors ${
                          selected
                            ? 'border-emerald-400 bg-emerald-50/70'
                            : 'border-zinc-200 bg-white hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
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
                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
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
                            <div className="ml-auto grid flex-1 grid-cols-2 gap-x-3 gap-y-1 text-right sm:grid-cols-3 xl:grid-cols-[85px_85px_80px_80px_80px_90px]">
                              <Metric
                                label="P&L"
                                value={formatSignedUsd(group.totalPnlUsd)}
                                tone={pnlTone(group.totalPnlUsd)}
                              />
                              <Metric label="Текущий курс" value={formatPrice(price)} />
                              <Metric
                                label="Курс покупки"
                                value={purchasePrice ? formatPrice(purchasePrice.toFixed(18)) : '—'}
                              />
                              <Metric
                                label="Капитал"
                                value={capital ? formatUsd(capital.toFixed(2)) : '—'}
                              />
                              <Metric
                                label="Инвестиции"
                                value={formatUsd(group.remainingCostBasisUsd)}
                              />
                              <Metric
                                label="Остаток"
                                value={`${formatTokenAmountCompact(group.remainingAmount, 8)} ${item.asset.symbol}`}
                              />
                            </div>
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
