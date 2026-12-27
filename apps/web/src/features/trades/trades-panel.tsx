import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { ChevronRightIcon } from '@/components/ui/icons';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { LiveValue } from '@/components/ui/live-value';
import { PriceFreshness } from '@/components/ui/price-freshness';
import { TokenIcon } from '@/components/token-icon';
import { fetchTradeGroups } from '@/lib/api';
import { useSignalDesign } from '@/lib/design';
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
import { Decimal } from 'decimal.js';
import { useInfiniteQuery } from '@tanstack/react-query';
import { memo, useState } from 'react';
import type { TradeGroupSummary, TradeGroupView } from '@nexter/contracts';

const viewLabels: Record<TradeGroupView, string> = {
  active: 'Активные',
  profitable: 'Прибыльные',
  losing: 'Убыточные',
  closed: 'Закрытые',
};

const statusLabels: Record<string, string> = {
  open: 'Открыта',
  partial: 'Частично',
  closed: 'Закрыта',
  reserve: 'Резерв',
  for_sale: 'В продажу',
};

const statusTones: Record<string, 'neutral' | 'success' | 'warning' | 'info'> = {
  open: 'info',
  partial: 'warning',
  closed: 'neutral',
  reserve: 'neutral',
  for_sale: 'warning',
};

function TradeMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-right">
      <div className="text-[10px] text-zinc-500">{label}</div>
      <div className="mt-0.5 font-mono text-xs tabular-nums text-zinc-700">{value}</div>
    </div>
  );
}

function TradeGroupBlockComponent({
  group,
  logos,
  onOpen,
  showStatus = false,
  showClosedDate = false,
  live = true,
}: {
  group: TradeGroupSummary;
  logos: Map<string, string | null>;
  onOpen: (group: TradeGroupSummary) => void;
  showStatus?: boolean;
  showClosedDate?: boolean;
  live?: boolean;
}) {
  const remaining = new Decimal(group.remainingAmount);
  const initial = new Decimal(group.initialAmount);
  const averagePrice = remaining.gt(0)
    ? formatPrice(new Decimal(group.remainingCostBasisUsd).div(remaining).toFixed(18))
    : group.status === 'closed' && initial.gt(0)
      ? formatPrice(new Decimal(group.buyUsd).div(initial).toFixed(18))
      : '—';
  const investedUsd = group.status === 'closed' ? group.buyUsd : group.remainingCostBasisUsd;
  const returnDisplay = group.returnPct ? formatPct(group.returnPct) : '—';
  const pnlDisplay = formatSignedUsd(group.totalPnlUsd);
  const signal = useSignalDesign();
  const closed = group.status === 'closed';
  const totalPnlNumber = Number(group.totalPnlUsd ?? 0);

  if (signal) {
    return (
      <button
        type="button"
        onClick={() => onOpen(group)}
        aria-label={`Открыть сделку ${group.asset.symbol}`}
        className="ui2-trade-row st-order-row"
      >
        <span className="st-order-id">
          <TokenIcon
            logoUrl={group.asset.logoUrl ?? logos.get(group.asset.id) ?? null}
            symbol={group.asset.symbol}
            className="h-9 w-9 shrink-0 text-[10px]"
          />
          <span className="st-order-copy">
            <span className="st-order-title-line">
              <b>{group.asset.symbol}</b>
              <span className="st-order-kind">
                · {closed ? 'закрытая группа' : 'активный ордер'}
              </span>
              <Badge
                tone={
                  closed
                    ? totalPnlNumber > 0
                      ? 'success'
                      : totalPnlNumber < 0
                        ? 'danger'
                        : 'neutral'
                    : 'info'
                }
              >
                {closed ? (totalPnlNumber >= 0 ? 'Прибыльная' : 'Убыточная') : 'Открыт'}
              </Badge>
            </span>
            <span className="st-order-sub">
              {group.asset.name} · открыта {formatDate(group.openedAt)}
              {closed && group.closedAt ? ` · закрыта ${formatDate(group.closedAt)}` : ''} ·{' '}
              {group.holdingDays} дн.
            </span>
            {group.stopLossPct || group.takeProfitPct ? (
              <span className="st-order-protect">
                SL {group.stopLossPct ? `${group.stopLossPct}%` : '—'} · TP{' '}
                {group.takeProfitPct ? `${group.takeProfitPct}%` : '—'}
              </span>
            ) : null}
          </span>
        </span>

        <span className="st-order-metric">
          <small>Инвестировано</small>
          <b>{formatUsd(investedUsd)}</b>
        </span>
        <span className="st-order-metric">
          <small>Средний курс</small>
          <b>{averagePrice}</b>
        </span>
        <span className="st-order-metric st-order-metric--extra">
          <small>{closed ? 'Выручка' : 'Дней'}</small>
          <b>{closed ? formatUsd(group.sellUsd) : group.holdingDays}</b>
        </span>
        <span className="st-order-pl">
          <small>PL</small>
          <b className={pnlTone(group.totalPnlUsd)}>{pnlDisplay}</b>
          <em className={pnlTone(group.returnPct)}>{returnDisplay}</em>
        </span>
        <span className="st-order-action">
          <span className="st-order-details">Детали</span>
          <ChevronRightIcon className="h-4 w-4" />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(group)}
      aria-label={`Открыть сделку ${group.asset.symbol}`}
      className="ui2-trade-row block w-full rounded-xl border border-zinc-200 p-3.5 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 xl:flex-nowrap">
        <div className="flex w-full min-w-[150px] max-w-[220px] items-center gap-2.5 sm:w-[250px] sm:max-w-none sm:shrink-0">
          <TokenIcon
            logoUrl={group.asset.logoUrl ?? logos.get(group.asset.id) ?? null}
            symbol={group.asset.symbol}
            className="h-9 w-9 text-[10px]"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold text-zinc-900">
                {group.asset.symbol}
              </span>
              {showStatus ? (
                <Badge tone={statusTones[group.status] ?? 'neutral'}>
                  {statusLabels[group.status] ?? group.status}
                </Badge>
              ) : null}
            </div>
            <div className="truncate text-[11px] text-zinc-500">
              {group.asset.name} · {group.asset.chainCode}
            </div>
            {group.stopLossPct || group.takeProfitPct ? (
              <div className="mt-0.5 whitespace-nowrap text-[10px] text-zinc-500">
                SL {group.stopLossPct ? `${group.stopLossPct}%` : '—'} · TP{' '}
                {group.takeProfitPct ? `${group.takeProfitPct}%` : '—'}
              </div>
            ) : null}
          </div>
        </div>

        <div className="min-w-[130px]" title="Реализованный + нереализованный результат по сделке">
          <div className="text-[10px] text-zinc-500">Результат</div>
          <div
            className={`mt-0.5 font-mono text-xl font-semibold tracking-tight ${pnlTone(
              group.totalPnlUsd,
            )}`}
          >
            {live ? <LiveValue value={pnlDisplay}>{pnlDisplay}</LiveValue> : pnlDisplay}
          </div>
        </div>

        <div className="min-w-[95px]">
          <div className="text-[10px] text-zinc-500">Открыта</div>
          <div className="mt-0.5 text-sm font-medium text-zinc-800">
            {formatDate(group.openedAt)}
          </div>
        </div>

        <div className="min-w-[95px]">
          <div className="text-[10px] text-zinc-500">Доходность</div>
          <div className={`mt-0.5 font-mono text-sm font-semibold ${pnlTone(group.returnPct)}`}>
            {live ? <LiveValue value={returnDisplay}>{returnDisplay}</LiveValue> : returnDisplay}
          </div>
        </div>

        {showClosedDate && group.closedAt ? (
          <div className="min-w-[95px]">
            <div className="text-[10px] text-zinc-500">Закрыта</div>
            <div className="mt-0.5 text-sm font-medium text-zinc-800">
              {formatDate(group.closedAt)}
            </div>
          </div>
        ) : null}

        <div className="ml-auto grid grid-cols-2 gap-x-5 gap-y-1.5 text-right sm:grid-cols-3">
          <TradeMetric label="Средний курс" value={averagePrice} />
          <TradeMetric label="Инвестировано" value={formatUsd(investedUsd)} />
          <TradeMetric label="Дней" value={String(group.holdingDays)} />
        </div>

        <div className="min-w-[100px] text-right">
          <div className="text-[10px] text-zinc-500">Обновление</div>
          <PriceFreshness
            updatedAt={group.priceUpdatedAt}
            fetchedAt={group.priceFetchedAt}
            source={group.priceSource}
            className="justify-end text-zinc-500"
          />
        </div>
      </div>
    </button>
  );
}

export const TradeGroupBlock = memo(TradeGroupBlockComponent);

export function TradesPanel({
  onOpenGroup,
  logos,
  mode = 'journal',
}: {
  onOpenGroup: (group: TradeGroupSummary) => void;
  logos: Map<string, string | null>;
  mode?: 'active' | 'journal';
}) {
  const activeMode = mode === 'active';
  const [view, setView] = useState<TradeGroupView>('active');
  const filters = {
    view: activeMode ? ('active' as const) : view,
  };

  const groups = useInfiniteQuery({
    queryKey: ['trade-groups', mode, filters],
    queryFn: ({ pageParam }) =>
      fetchTradeGroups({
        ...filters,
        limit: activeMode ? 50 : 25,
        cursor: pageParam ?? undefined,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : undefined),
    refetchInterval: 15_000,
  });

  const groupRows = groups.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <div className="space-y-4">
      {!activeMode ? (
        <SegmentedControl
          value={view}
          onChange={setView}
          ariaLabel="Вид сделок"
          role="tablist"
          options={(Object.keys(viewLabels) as TradeGroupView[]).map((value) => ({
            value,
            label: viewLabels[value],
          }))}
        />
      ) : null}

      {groups.isPending ? <LoadingRows rows={5} /> : null}
      {groups.isError ? (
        <ErrorState
          message={toRussianError(groups.error, 'Не удалось загрузить сделки')}
          onRetry={() => void groups.refetch()}
        />
      ) : null}

      {!groups.isPending && !groups.isError ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>{activeMode ? 'Активные сделки' : `${viewLabels[view]} сделки`}</CardTitle>
            <span className="text-xs text-zinc-500">
              {groupRows.length} {pluralizeRu(groupRows.length, 'сделка', 'сделки', 'сделок')}
            </span>
          </div>
          {groupRows.length > 0 ? (
            <div className="mt-4 space-y-2">
              {groupRows.map((group) => (
                <TradeGroupBlock
                  key={group.id}
                  group={group}
                  logos={logos}
                  onOpen={onOpenGroup}
                  showStatus={!activeMode && group.status !== 'closed'}
                  showClosedDate={!activeMode}
                />
              ))}
            </div>
          ) : null}
          {groups.hasNextPage ? (
            <div className="mt-4 flex justify-center">
              <Button
                variant="secondary"
                onClick={() => void groups.fetchNextPage()}
                disabled={groups.isFetchingNextPage}
              >
                {groups.isFetchingNextPage ? 'Загружаю…' : 'Загрузить ещё'}
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
