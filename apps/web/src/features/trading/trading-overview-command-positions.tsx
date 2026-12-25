import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CheckIcon, ChevronDownIcon } from '@/components/ui/icons';
import { OmIcon } from '@/components/ui/om-icons';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Switch } from '@/components/ui/switch';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { TokenIcon } from '@/components/token-icon';
import { fetchPortfolioAsset, updateTradeGroupVisibility } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import {
  formatDate,
  formatPct,
  formatPrice,
  formatSignedUsd,
  formatUsd,
  pnlTone,
  pluralizeRu,
} from '@/lib/format';
import { formatTokenAmountForPrice } from '@/lib/token-amount';
import { cn } from '@/lib/utils';
import { useSignalDesign } from '@/lib/design';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import type { Asset, PortfolioTokenSummary, TradeGroupSummary } from '@nexter/contracts';
import { CommandCardHeader } from './trading-overview-command-cards';
import {
  filterCommandSummaries,
  type CommandPositionFilter,
} from './trading-overview-command-model';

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

const positionFilters: ReadonlyArray<{ value: CommandPositionFilter; label: string }> = [
  { value: 'all', label: 'Все' },
  { value: 'active', label: 'Активные' },
  { value: 'losing', label: 'Убыточные' },
  { value: 'profitable', label: 'Прибыльные' },
];

const signalPositionFilters: ReadonlyArray<{ value: CommandPositionFilter; label: string }> = [
  { value: 'all', label: 'Все' },
  { value: 'profitable', label: 'Прибыльные' },
  { value: 'losing', label: 'Убыточные' },
];

function positionPnlPercent(item: PortfolioTokenSummary): number | null {
  const invested = new Decimal(item.investedUsd || '0');
  if (invested.lte(0)) return null;
  return new Decimal(item.totalPnlUsd || '0').div(invested).mul(100).toNumber();
}

function CompactPnlBar({ percent }: { percent: number | null }) {
  const value = Number.isFinite(percent ?? NaN) ? (percent as number) : 0;
  const halfWidth = (Math.min(Math.abs(value), 100) / 100) * 50;
  const lossWidth = value < 0 ? halfWidth : 0;
  const profitWidth = value > 0 ? halfWidth : 0;

  return (
    <div className="toc-pos-bar" aria-hidden="true">
      <span
        className="toc-pos-bar-fill toc-pos-bar-fill--loss"
        style={{ width: `${lossWidth}%` }}
      />
      <span
        className="toc-pos-bar-fill toc-pos-bar-fill--profit"
        style={{ width: `${profitWidth}%` }}
      />
    </div>
  );
}

function CommandOrderRow({
  group,
  index,
  symbol,
  price,
  selected,
  onSelect,
  onOpenOrder,
}: {
  group: TradeGroupSummary;
  index: number;
  symbol: string;
  price: string | null;
  selected: boolean;
  onSelect: (event: ReactMouseEvent<HTMLElement>) => void;
  onOpenOrder: () => void;
}) {
  const remaining = new Decimal(group.remainingAmount);
  const invested = new Decimal(group.remainingCostBasisUsd);
  const purchasePrice = remaining.gt(0) ? invested.div(remaining) : null;
  const capital = price && remaining.gt(0) ? remaining.mul(price) : null;
  const purchaseTone =
    purchasePrice && price
      ? purchasePrice.lt(price)
        ? 'text-positive'
        : purchasePrice.gt(price)
          ? 'text-negative'
          : undefined
      : undefined;
  const returnPct = capital && invested.gt(0) ? capital.div(invested).minus(1).mul(100) : null;
  const returnTone =
    returnPct === null ? undefined : returnPct.gte(0) ? 'text-positive' : 'text-negative';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`Ордер ${symbol} №${index + 1}`}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(event as unknown as ReactMouseEvent<HTMLElement>);
        }
      }}
      className={cn('toc-order-row', selected && 'is-selected')}
    >
      <div className="toc-order-id">
        <button
          type="button"
          aria-pressed={selected}
          aria-label={
            selected
              ? `Снять выбор с ордера ${symbol} №${index + 1}`
              : `Выбрать ордер ${symbol} №${index + 1}`
          }
          className="toc-order-check"
          onClick={(event) => {
            event.stopPropagation();
            onSelect(event);
          }}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <CheckIcon className="h-4 w-4" />
        </button>
        <div className="toc-order-title-wrap">
          <div className="toc-order-title">
            Ордер #{index + 1}
            <Badge tone={statusTones[group.status] ?? 'neutral'}>
              {statusLabels[group.status] ?? group.status}
            </Badge>
          </div>
          <div className="toc-order-sub">
            Открыт {formatDate(group.openedAt)} · {group.holdingDays} дн.
          </div>
        </div>
      </div>
      <div className="toc-pos-pl toc-order-pl">
        <div className="toc-pos-pl-top">
          <span className={pnlTone(group.totalPnlUsd)}>{formatSignedUsd(group.totalPnlUsd)}</span>
          {returnPct !== null ? (
            <small className={returnTone}>{formatPct(returnPct.toFixed(2))}</small>
          ) : null}
        </div>
        <CompactPnlBar percent={returnPct?.toNumber() ?? null} />
      </div>
      <div className="toc-order-cell">
        <span>Средняя</span>
        <b className={purchaseTone}>
          {purchasePrice ? formatPrice(purchasePrice.toFixed(18)) : '—'}
        </b>
      </div>
      <div className="toc-order-cell">
        <span>Кол-во</span>
        <b title={`${formatTokenAmountForPrice(group.remainingAmount, price)} ${symbol}`}>
          {formatTokenAmountForPrice(group.remainingAmount, price)} {symbol}
        </b>
      </div>
      <div className="toc-order-cell">
        <span>Инвестировано</span>
        <b>{formatUsd(group.remainingCostBasisUsd)}</b>
      </div>
      <div className="toc-order-cell">
        <span>Сейчас</span>
        <b>{capital ? formatUsd(capital.toFixed(2)) : '—'}</b>
      </div>
      <div className="toc-order-actions">
        <Button
          variant="danger"
          className="toc-row-btn toc-btn-soft-danger"
          aria-label={`Закрыть ордер ${symbol} №${index + 1}`}
          onClick={(event) => {
            event.stopPropagation();
            onOpenOrder();
          }}
        >
          Закрыть
        </Button>
      </div>
    </div>
  );
}

export function CommandPortfolioTokenRow({
  item,
  logoFallback,
  marketPriceUsd,
  hidden = false,
  onToggleHidden,
  hidePending = false,
  sharePct = 0,
  onBuy,
  onOpenOrder,
  onSellOrders,
}: {
  item: PortfolioTokenSummary;
  logoFallback?: string | null;
  marketPriceUsd: string | null;
  hidden?: boolean;
  onToggleHidden?: () => void;
  hidePending?: boolean;
  sharePct?: number;
  onBuy: (asset: Asset) => void;
  onOpenOrder: (group: TradeGroupSummary) => void;
  onSellOrders: (groups: TradeGroupSummary[]) => void;
}) {
  const signal = useSignalDesign();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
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
  const price = marketPriceUsd ?? item.priceUsd;
  const percent = positionPnlPercent(item);
  const isPositive = percent !== null && percent > 0;
  const priceTone = pnlTone(item.change24hPct);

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
    setExpanded((current) => !current);
  }

  function selectOrder(groupId: string, index: number, shiftKey: boolean): void {
    setSelectedIds((current) => {
      const next = new Set(current);
      const anchor = anchorIndexRef.current;
      if (shiftKey && anchor !== null) {
        const start = Math.min(anchor, index);
        const end = Math.max(anchor, index);
        for (let orderIndex = start; orderIndex <= end; orderIndex += 1) {
          const group = orders[orderIndex];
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

  async function handleClosePosition(event: ReactMouseEvent<HTMLButtonElement>): Promise<void> {
    event.stopPropagation();
    if (closing) return;
    setClosing(true);
    setCloseError(null);
    try {
      const detailData = await queryClient.fetchQuery({
        queryKey: ['portfolio-token-orders', item.asset.id],
        queryFn: () => fetchPortfolioAsset(item.asset.id),
      });
      const openGroups = detailData.tradeGroups.filter((group) => group.status !== 'closed');
      if (openGroups.length > 0) onSellOrders(openGroups);
    } catch (error) {
      setCloseError(toRussianError(error, 'Не удалось открыть ордера позиции'));
    } finally {
      setClosing(false);
    }
  }

  return (
    <div
      ref={rootRef}
      className={cn('toc-pos-group', hidden && 'is-hidden')}
      data-hidden={hidden || undefined}
      data-testid={`command-position-${item.asset.symbol}`}
    >
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Свернуть' : 'Раскрыть'} ордера ${item.asset.symbol}`}
        onClick={toggleExpanded}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            toggleExpanded();
          }
        }}
        className={cn('toc-pos-row', signal && 'st-pos-row')}
      >
        {signal ? (
          <>
            <div className="toc-pos-token st-pos-token">
              <TokenIcon
                logoUrl={logoFallback ?? item.asset.logoUrl}
                symbol={item.asset.symbol}
                className="h-9 w-9 shrink-0 text-[10px]"
              />
              <div className="min-w-0">
                <b>{item.asset.symbol}</b>
                <span>
                  {item.asset.name} · {item.openOrdersCount}{' '}
                  {pluralizeRu(item.openOrdersCount, 'ордер', 'ордера', 'ордеров')}
                </span>
              </div>
            </div>

            <div
              className="toc-pos-cell st-pos-cell st-pos-qty"
              data-label="Количество"
              title={`${formatTokenAmountForPrice(item.remainingAmount, price)} ${item.asset.symbol}`}
            >
              <b>{formatTokenAmountForPrice(item.remainingAmount, price)}</b>
            </div>

            <div
              className="toc-pos-cell toc-pos-avg st-pos-cell"
              data-label="Средняя"
              title={`Средняя цена: ${formatUsd(item.breakEvenPriceUsd ?? '0')}`}
            >
              <b>{item.breakEvenPriceUsd ? formatPrice(item.breakEvenPriceUsd) : '—'}</b>
            </div>

            <div className="toc-pos-cell toc-pos-price st-pos-cell" data-label="Текущая">
              <b>{formatPrice(price)}</b>
              <small className={item.change24hPct ? priceTone : undefined}>
                {item.change24hPct ? formatPct(item.change24hPct) : '—'}
              </small>
            </div>

            <div
              className="toc-pos-cell st-pos-cell"
              data-label="Стоимость"
              title={`Стоимость: ${formatUsd(item.currentValueUsd)}`}
            >
              <b>{formatUsd(item.currentValueUsd)}</b>
            </div>

            <div className="toc-pos-pl st-pos-pl" data-label="PL">
              <div className="toc-pos-pl-top">
                <span className={pnlTone(item.totalPnlUsd)}>
                  {formatSignedUsd(item.totalPnlUsd)}
                </span>
                {percent !== null ? (
                  <small
                    className={
                      percent > 0 ? 'text-positive' : percent < 0 ? 'text-negative' : undefined
                    }
                  >
                    {formatPct(percent.toFixed(2))}
                  </small>
                ) : null}
              </div>
            </div>

            <div className="st-pos-share" data-label="Доля">
              <span className="st-share-track" aria-hidden="true">
                <i style={{ width: `${Math.min(100, Math.max(0, sharePct)).toFixed(1)}%` }} />
              </span>
              <small>{sharePct.toFixed(1)}%</small>
            </div>

            <div className="toc-pos-actions">
              {onToggleHidden ? (
                <span
                  className="toc-forget-toggle"
                  title={
                    hidden
                      ? 'Позиция забыта и скрыта из активных — нажмите, чтобы вернуть'
                      : 'Скрыть позицию из активных и сводных карточек Обзора'
                  }
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                >
                  <Switch
                    checked={hidden}
                    onChange={() => onToggleHidden()}
                    label={`Забыть позицию ${item.asset.symbol}`}
                    disabled={hidePending}
                  />
                  <span className="toc-forget-text">Забыть</span>
                </span>
              ) : null}
              {selectedGroups.length > 0 ? (
                <Button
                  variant="danger"
                  className="toc-row-btn"
                  onClick={(event) => {
                    event.stopPropagation();
                    onSellOrders(selectedGroups);
                  }}
                >
                  Продать · {selectedGroups.length}
                </Button>
              ) : (
                <>
                  <Button
                    variant="info"
                    className="toc-row-btn"
                    aria-label={`Купить ${item.asset.symbol}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onBuy(item.asset);
                    }}
                  >
                    Купить
                  </Button>
                  <Button
                    variant="danger"
                    className="toc-row-btn toc-btn-soft-danger"
                    aria-label={`Закрыть ${item.asset.symbol}`}
                    title={closeError ?? undefined}
                    disabled={closing}
                    onClick={(event) => void handleClosePosition(event)}
                  >
                    {closing ? 'Загрузка…' : 'Закрыть'}
                  </Button>
                </>
              )}
              <span className={cn('toc-pos-chevron', expanded && 'is-expanded')} aria-hidden="true">
                <ChevronDownIcon className="h-4 w-4" />
              </span>
            </div>
            {closeError ? (
              <span className="sr-only" role="alert">
                {closeError}
              </span>
            ) : null}
          </>
        ) : (
          <>
            <div className="toc-pos-token">
              <TokenIcon
                logoUrl={logoFallback ?? item.asset.logoUrl}
                symbol={item.asset.symbol}
                className="h-10 w-10 shrink-0 text-[11px]"
              />
              <div className="min-w-0">
                <b>{item.asset.symbol}</b>
                <span>
                  {item.asset.name} · {item.asset.chainCode}
                </span>
              </div>
            </div>

            <div className="toc-pos-pl">
              <div className="toc-pos-pl-top">
                <span className={pnlTone(item.totalPnlUsd)}>
                  {formatSignedUsd(item.totalPnlUsd)}
                </span>
                {percent !== null ? (
                  <small
                    className={isPositive || percent === 0 ? 'text-positive' : 'text-negative'}
                  >
                    {formatPct(percent.toFixed(2))}
                  </small>
                ) : null}
              </div>
              <CompactPnlBar percent={percent} />
            </div>

            <div className="toc-pos-cell toc-pos-price" data-label="Курс">
              <b>{formatPrice(price)}</b>
              <small className={item.change24hPct ? priceTone : 'text-zinc-500'}>
                {item.change24hPct ? formatPct(item.change24hPct) : '—'}
              </small>
            </div>

            <div className="toc-pos-cell" data-label="Кол-во">
              <b
                title={`${formatTokenAmountForPrice(item.remainingAmount, price)} ${item.asset.symbol}`}
              >
                {formatTokenAmountForPrice(item.remainingAmount, price)}
              </b>
            </div>
            <div
              className="toc-pos-cell"
              data-label="Инвестировано"
              title={`Инвестировано: ${formatUsd(item.investedUsd)}`}
            >
              <b>{formatUsd(item.investedUsd)}</b>
            </div>
            <div
              className="toc-pos-cell"
              data-label="Капитал"
              title={`Капитал: ${formatUsd(item.currentValueUsd)}`}
            >
              <b>{formatUsd(item.currentValueUsd)}</b>
            </div>

            <div className="toc-pos-actions">
              {onToggleHidden ? (
                <span
                  className="toc-forget-toggle"
                  title={
                    hidden
                      ? 'Позиция забыта и скрыта из активных — нажмите, чтобы вернуть'
                      : 'Скрыть позицию из активных и сводных карточек Обзора'
                  }
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                >
                  <Switch
                    checked={hidden}
                    onChange={() => onToggleHidden()}
                    label={`Забыть позицию ${item.asset.symbol}`}
                    disabled={hidePending}
                  />
                  <span className="toc-forget-text">Забыть</span>
                </span>
              ) : null}
              {selectedGroups.length > 0 ? (
                <Button
                  variant="danger"
                  className="toc-row-btn"
                  onClick={(event) => {
                    event.stopPropagation();
                    onSellOrders(selectedGroups);
                  }}
                >
                  Продать · {selectedGroups.length}
                </Button>
              ) : (
                <>
                  <Button
                    variant="info"
                    className="toc-row-btn"
                    aria-label={`Купить ${item.asset.symbol}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onBuy(item.asset);
                    }}
                  >
                    Купить
                  </Button>
                  <Button
                    variant="danger"
                    className="toc-row-btn toc-btn-soft-danger"
                    aria-label={`Закрыть ${item.asset.symbol}`}
                    title={closeError ?? undefined}
                    disabled={closing}
                    onClick={(event) => void handleClosePosition(event)}
                  >
                    {closing ? 'Загрузка…' : 'Закрыть'}
                  </Button>
                </>
              )}
              <span className={cn('toc-pos-chevron', expanded && 'is-expanded')} aria-hidden="true">
                <ChevronDownIcon className="h-4 w-4" />
              </span>
            </div>
          </>
        )}
      </div>

      <div className={cn('toc-orders-wrap', expanded && 'is-expanded')} aria-hidden={!expanded}>
        <div className="toc-orders-clip">
          <div className="toc-orders">
            {detail.isPending ? <LoadingRows rows={2} /> : null}
            {detail.isError ? (
              <ErrorState
                message={toRussianError(detail.error, 'Не удалось загрузить ордера')}
                onRetry={() => void detail.refetch()}
              />
            ) : null}
            {!detail.isPending && !detail.isError && orders.length === 0 ? (
              <p className="toc-orders-empty">Активных ордеров нет.</p>
            ) : null}
            {!detail.isPending && !detail.isError && orders.length > 0 ? (
              <>
                <div className="toc-orders-count">
                  {orders.length} {pluralizeRu(orders.length, 'ордер', 'ордера', 'ордеров')}
                </div>
                <div className="toc-order-list">
                  {orders.map((group, index) => {
                    const selected = selectedIds.has(group.id);
                    return (
                      <CommandOrderRow
                        key={group.id}
                        group={group}
                        index={index}
                        symbol={item.asset.symbol}
                        price={price}
                        selected={selected}
                        onSelect={(event) => selectOrder(group.id, index, Boolean(event.shiftKey))}
                        onOpenOrder={() => onOpenOrder(group)}
                      />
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

export function CommandPositionsCard({
  summaries,
  hiddenSummaries = [],
  logoByAsset,
  marketPriceByAsset,
  onBuy,
  onOpenOrder,
  onSellOrders,
}: {
  summaries: readonly PortfolioTokenSummary[];
  hiddenSummaries?: readonly PortfolioTokenSummary[];
  logoByAsset?: ReadonlyMap<string, string | null>;
  marketPriceByAsset?: ReadonlyMap<string, string | null>;
  onBuy: (asset: Asset, marketPriceUsd: string | null) => void;
  onOpenOrder: (group: TradeGroupSummary) => void;
  onSellOrders: (groups: TradeGroupSummary[]) => void;
}) {
  const queryClient = useQueryClient();
  const signal = useSignalDesign();
  const [filter, setFilter] = useState<CommandPositionFilter>(signal ? 'all' : 'active');
  const [pendingAssetId, setPendingAssetId] = useState<string | null>(null);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  const visibility = useMutation({
    mutationFn: ({ assetId, hidden }: { assetId: string; hidden: boolean }) =>
      updateTradeGroupVisibility({ assetId, hidden }),
    onMutate: ({ assetId }) => {
      setPendingAssetId(assetId);
      setVisibilityError(null);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['portfolio-token-summaries'] });
      void queryClient.invalidateQueries({ queryKey: ['portfolio-token-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['trade-group-detail'] });
    },
    onError: (error) =>
      setVisibilityError(toRussianError(error, 'Не удалось изменить видимость позиции')),
    onSettled: () => setPendingAssetId(null),
  });
  const activeVisible = useMemo(
    () => filterCommandSummaries(summaries, filter),
    [summaries, filter],
  );
  const visible = useMemo(
    () =>
      filter === 'all'
        ? [
            ...activeVisible.map((item) => ({ item, hidden: false as const })),
            ...hiddenSummaries.map((item) => ({ item, hidden: true as const })),
          ]
        : activeVisible.map((item) => ({ item, hidden: false as const })),
    [activeVisible, filter, hiddenSummaries],
  );
  const positionsTotal = useMemo(
    () =>
      [...summaries, ...hiddenSummaries].reduce(
        (total, item) => total.plus(new Decimal(item.currentValueUsd || '0')),
        new Decimal(0),
      ),
    [hiddenSummaries, summaries],
  );
  const activeOrdersCount = summaries.reduce((total, item) => total + item.openOrdersCount, 0);
  const subtitle = `${activeOrdersCount} ${pluralizeRu(
    activeOrdersCount,
    'открытый ордер',
    'открытых ордера',
    'открытых ордеров',
  )} · ${summaries.length} ${pluralizeRu(summaries.length, 'токен', 'токена', 'токенов')}${
    hiddenSummaries.length > 0 ? ` · Забытых: ${hiddenSummaries.length}` : ''
  }`;
  const hasAny = summaries.length > 0 || hiddenSummaries.length > 0;

  return (
    <Card id="trading-positions" className="toc-card toc-positions-card">
      {signal ? (
        <div className="st-section-head st-positions-head">
          <div className="min-w-0">
            <h2 className="st-section-title toc-card-title">Позиции и ордера</h2>
            <div className="st-section-sub">{subtitle}</div>
          </div>
          <div className="toc-positions-tools">
            <SegmentedControl
              value={filter}
              onChange={setFilter}
              options={signalPositionFilters}
              ariaLabel="Фильтр позиций"
              size="sm"
            />
          </div>
        </div>
      ) : (
        <CommandCardHeader
          icon={<OmIcon name="pie" className="h-[18px] w-[18px]" />}
          tone="primary"
          title="Позиции и ордера"
          subtitle={subtitle}
          action={
            <div className="toc-positions-tools">
              <SegmentedControl
                value={filter}
                onChange={setFilter}
                options={positionFilters}
                ariaLabel="Фильтр позиций"
                size="sm"
              />
            </div>
          }
        />
      )}

      {visibilityError ? (
        <div className="toc-visibility-error" role="alert">
          {visibilityError}
        </div>
      ) : null}

      <div className="toc-pos-scroll">
        <div className="toc-pos-table">
          <div className="toc-pos-head" aria-hidden="true">
            {signal ? (
              <>
                <span>Актив</span>
                <span>Количество</span>
                <span>Средняя</span>
                <span>Текущая</span>
                <span>Стоимость</span>
                <span>PL</span>
                <span>Доля</span>
                <span />
              </>
            ) : (
              <>
                <span />
                <span />
                <span>Курс</span>
                <span>Кол-во</span>
                <span>Инвестировано</span>
                <span>Капитал</span>
                <span />
              </>
            )}
          </div>

          {!hasAny ? (
            <div className="toc-pos-empty">Открытых позиций нет.</div>
          ) : visible.length === 0 ? (
            <div className="toc-pos-empty">
              {filter === 'active' && hiddenSummaries.length > 0
                ? 'Нет активных позиций. Забытые позиции доступны во вкладке «Все».'
                : filter === 'all'
                  ? 'Открытых позиций нет.'
                  : 'Нет позиций по выбранному фильтру.'}
            </div>
          ) : (
            <div className="toc-pos-list">
              {visible.map(({ item, hidden }) => (
                <CommandPortfolioTokenRow
                  key={`${hidden ? 'hidden' : 'active'}-${item.asset.id}`}
                  item={item}
                  hidden={hidden}
                  hidePending={pendingAssetId === item.asset.id}
                  onToggleHidden={() =>
                    visibility.mutate({ assetId: item.asset.id, hidden: !hidden })
                  }
                  logoFallback={logoByAsset?.get(item.asset.id) ?? null}
                  marketPriceUsd={marketPriceByAsset?.get(item.asset.id) ?? item.priceUsd}
                  sharePct={
                    positionsTotal.gt(0)
                      ? new Decimal(item.currentValueUsd || '0')
                          .div(positionsTotal)
                          .mul(100)
                          .toNumber()
                      : 0
                  }
                  onBuy={(asset) => onBuy(asset, marketPriceByAsset?.get(asset.id) ?? null)}
                  onOpenOrder={onOpenOrder}
                  onSellOrders={onSellOrders}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
