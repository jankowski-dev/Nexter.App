import { fetchPortfolioAsset, updateTradeGroupVisibility } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatTokenAmountForPrice } from '@/lib/token-amount';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Asset,
  BotSummary,
  PortfolioTokenSummary,
  TradeGroupSummary,
  WatchlistEntry,
} from '@nexter/contracts';
import { Decimal } from 'decimal.js';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { SignalJournalOperationsCard } from './signal-trading-overview';
import {
  fmt,
  fmtClock,
  fmtDateShort,
  fmtPrice,
  fmtQty,
  num,
  pluralRu,
  signed,
  SignalEmpty,
  SignalIcon,
  SignalPageFrame,
  SignalProgress,
  SignalSparkline,
  SignalTokenAvatar,
  tokenColor,
  tokenInitials,
} from './signal-trading-ui';

type PositionFilter = 'all' | 'profit' | 'loss';

function positionPct(item: PortfolioTokenSummary): number | null {
  const invested = num(item.investedUsd);
  if (invested <= 0) return null;
  return (num(item.totalPnlUsd) / invested) * 100;
}

function averagePrice(item: PortfolioTokenSummary): string | null {
  if (item.breakEvenPriceUsd) return item.breakEvenPriceUsd;
  const qty = num(item.remainingAmount);
  if (qty <= 0) return null;
  return new Decimal(item.investedUsd || '0').div(item.remainingAmount).toFixed(18);
}

function toggleSetSelection(
  current: Set<string>,
  groupId: string,
  index: number,
  orders: readonly TradeGroupSummary[],
  shiftKey: boolean,
  anchorRef: { current: number | null },
): Set<string> {
  const next = new Set(current);
  const anchor = anchorRef.current;
  if (shiftKey && anchor !== null) {
    const start = Math.min(anchor, index);
    const end = Math.max(anchor, index);
    for (let i = start; i <= end; i += 1) {
      const group = orders[i];
      if (group) next.add(group.id);
    }
    return next;
  }
  if (next.has(groupId)) next.delete(groupId);
  else next.add(groupId);
  anchorRef.current = index;
  return next;
}

function SignalPositionOrderRow({
  group,
  index,
  symbol,
  price,
  selected,
  onSelect,
  onSell,
}: {
  group: TradeGroupSummary;
  index: number;
  symbol: string;
  price: number | null;
  selected: boolean;
  onSelect: (shiftKey: boolean) => void;
  onSell: () => void;
}) {
  const remaining = num(group.remainingAmount);
  const invested = num(group.remainingCostBasisUsd);
  const avg = remaining > 0 ? invested / remaining : null;
  const capital = price !== null && remaining > 0 ? remaining * price : null;
  const pl = num(group.totalPnlUsd);
  const pct = invested > 0 ? (pl / invested) * 100 : num(group.returnPct);
  const qtyLabel =
    price !== null
      ? formatTokenAmountForPrice(group.remainingAmount, String(price))
      : fmtQty(remaining);
  const statusLabel =
    group.status === 'partial'
      ? 'Частично'
      : group.status === 'closed'
        ? 'Закрыта'
        : group.status === 'reserve'
          ? 'Резерв'
          : group.status === 'for_sale'
            ? 'В продажу'
            : 'Открыта';
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Ордер ${symbol} №${index + 1}`}
      aria-pressed={selected}
      className={`fa-list-row${selected ? ' selected' : ''}`}
      style={{
        marginTop: 6,
        border: '1px solid var(--line)',
        borderRadius: 10,
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        background: 'var(--surface)',
      }}
      onClick={(event) => onSelect(event.shiftKey)}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(event.shiftKey);
        }
      }}
    >
      <span className={`fa-checkbox${selected ? ' on' : ''}`} aria-hidden="true">
        {selected ? <SignalIcon name="check" size={11} /> : null}
      </span>
      <span className="fa-list-main" style={{ minWidth: 120 }}>
        <b>
          Ордер #{index + 1}{' '}
          <span className={`fa-badge ${group.status === 'closed' ? 'neutral' : 'info'}`}>
            {statusLabel}
          </span>
        </b>
        <small>
          Открыт {fmtDateShort(group.openedAt)} · {group.holdingDays} дн.
        </small>
      </span>
      <span
        className="fa-order-meta"
        style={{ flex: '1 1 360px', margin: 0, gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}
      >
        <div className="toc-order-cell">
          <small>Средняя</small>
          <b>{avg !== null ? `${fmtPrice(avg)} $` : '—'}</b>
        </div>
        <div className="toc-order-cell">
          <small>Кол-во</small>
          <b title={`${qtyLabel} ${symbol}`}>
            {qtyLabel} {symbol}
          </b>
        </div>
        <div className="toc-order-cell">
          <small>Инвестировано</small>
          <b>{fmt(invested)} $</b>
        </div>
        <div className="toc-order-cell">
          <small>Сейчас</small>
          <b>{capital !== null ? `${fmt(capital)} $` : '—'}</b>
        </div>
      </span>
      <span className="fa-list-val toc-order-pl">
        <small className={pct >= 0 ? 'pos' : 'neg'}>{signed(pct)}%</small>
        <b className={pl >= 0 ? 'pos' : 'neg'}>{signed(pl)} $</b>
      </span>
      <span className="fa-pos-actions">
        <button
          type="button"
          className="fa-btn sm"
          aria-label={`Закрыть ордер ${symbol} №${index + 1}`}
          onClick={(event: MouseEvent<HTMLButtonElement>) => {
            event.stopPropagation();
            onSell();
          }}
          onKeyDown={(event) => event.stopPropagation()}
        >
          Закрыть
        </button>
      </span>
    </div>
  );
}

function SignalPositionRow({
  item,
  hidden,
  marketPriceUsd,
  sharePct,
  expanded,
  onToggleExpanded,
  highlighted,
  onHighlight,
  onBuy,
  onToggleHidden,
  hidePending,
  onOpenOrder,
  onSellOrders,
}: {
  item: PortfolioTokenSummary;
  hidden: boolean;
  marketPriceUsd: string | null;
  sharePct: number;
  expanded: boolean;
  onToggleExpanded: () => void;
  highlighted: boolean;
  onHighlight: () => void;
  onBuy: (asset: Asset) => void;
  onToggleHidden: () => void;
  hidePending: boolean;
  onOpenOrder: (group: TradeGroupSummary) => void;
  onSellOrders: (groups: TradeGroupSummary[]) => void;
}) {
  const queryClient = useQueryClient();
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const anchorRef = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const symbol = item.asset.symbol;
  const priceStr = marketPriceUsd ?? item.priceUsd;
  const price = priceStr !== null ? num(priceStr) : null;
  const pct = positionPct(item);
  const pl = num(item.totalPnlUsd);
  const avg = averagePrice(item);
  const qtyLabel =
    priceStr !== null
      ? formatTokenAmountForPrice(item.remainingAmount, priceStr)
      : fmtQty(num(item.remainingAmount));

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

  useEffect(() => {
    setSelectedIds((current) => {
      const active = new Set(orders.map((group) => group.id));
      const next = new Set([...current].filter((id) => active.has(id)));
      if (next.size === 0) anchorRef.current = null;
      return next.size === current.size ? current : next;
    });
  }, [orders]);

  useEffect(() => {
    if (!expanded || selectedIds.size === 0) return;
    function onPointerDown(event: globalThis.MouseEvent) {
      if (rootRef.current?.contains(event.target as Node)) return;
      setSelectedIds(new Set());
      anchorRef.current = null;
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [expanded, selectedIds.size]);

  function toggleExpanded(): void {
    if (expanded) {
      setSelectedIds(new Set());
      anchorRef.current = null;
    }
    onHighlight();
    onToggleExpanded();
  }

  async function handleClosePosition(event: MouseEvent<HTMLButtonElement>): Promise<void> {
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
    <div ref={rootRef} style={{ display: 'contents' }}>
      <div
        className={`fa-pos-row${highlighted && !expanded ? ' selected' : ''}`}
        data-testid={`command-position-${symbol}`}
        data-hidden={hidden || undefined}
        style={hidden ? { opacity: 0.55, cursor: 'pointer' } : { cursor: 'pointer' }}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('button')) return;
          toggleExpanded();
        }}
      >
        <button
          type="button"
          className="fa-pos-token"
          aria-label={`${expanded ? 'Свернуть' : 'Раскрыть'} ордера ${symbol}`}
          aria-expanded={expanded}
          onClick={toggleExpanded}
        >
          <SignalTokenAvatar symbol={symbol} color={tokenColor(symbol)} />
          <span>
            <b>{symbol}</b>
            <small>
              {item.asset.name} · {item.openOrdersCount}{' '}
              {pluralRu(item.openOrdersCount, 'ордер', 'ордера', 'ордеров')}
            </small>
          </span>
        </button>
        <span className="fa-num" title={`${qtyLabel} ${symbol}`}>
          {qtyLabel}
        </span>
        <span className="fa-num" title={avg ? `Средняя цена: ${fmtPrice(num(avg))} $` : undefined}>
          {avg ? `${fmtPrice(num(avg))} $` : '—'}
        </span>
        <span
          className="fa-num"
          title={`Текущая цена: ${price !== null ? fmtPrice(price) : '—'} $`}
        >
          {price !== null ? `${fmtPrice(price)} $` : '—'}
        </span>
        <span className="fa-num fa-strong" title={`Стоимость: ${fmt(num(item.currentValueUsd))} $`}>
          {fmt(num(item.currentValueUsd))} $
        </span>
        <span className={`fa-num ${pl >= 0 ? 'pos' : 'neg'}`}>
          <b>{signed(pl)} $</b>
          {pct !== null ? (
            <small style={{ display: 'block', fontSize: '10.5px' }}>{signed(pct)}%</small>
          ) : null}
        </span>
        <span className="fa-hide-md">
          <SignalProgress pct={sharePct} />
          <small className="fa-small fa-muted">{sharePct.toFixed(1).replace('.', ',')}%</small>
        </span>
        <span className="fa-pos-actions">
          <button
            type="button"
            className="fa-btn sm"
            aria-label={`Купить ${symbol}`}
            onClick={(event) => {
              event.stopPropagation();
              onBuy(item.asset);
            }}
          >
            Купить
          </button>
          <button
            type="button"
            className="fa-btn sm"
            aria-label={`Закрыть ${symbol}`}
            title={closeError ?? undefined}
            disabled={closing}
            onClick={(event) => void handleClosePosition(event)}
          >
            {closing ? 'Загрузка…' : 'Продать'}
          </button>
        </span>
        {closeError ? (
          <span className="sr-only" role="alert">
            {closeError}
          </span>
        ) : null}
      </div>
      {expanded ? (
        <div className="fa-expand-row" style={{ gridColumn: '1 / -1' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="fa-small fa-strong">
              {orders.length} {pluralRu(orders.length, 'ордер', 'ордера', 'ордеров')} · {symbol}
            </span>
            <span style={{ flex: 1 }} />
            {!hidden && selectedGroups.length > 0 ? (
              <button
                type="button"
                className="fa-btn sm primary"
                onClick={() => onSellOrders(selectedGroups)}
              >
                Продать · {selectedGroups.length}
              </button>
            ) : null}
            <button
              type="button"
              role="switch"
              aria-checked={hidden}
              aria-label={`Забыть позицию ${symbol}`}
              className="fa-btn sm"
              disabled={hidePending}
              onClick={(event) => {
                event.stopPropagation();
                onToggleHidden();
              }}
            >
              {hidden ? 'Вернуть позицию' : 'Забыть позицию'}
            </button>
          </div>
          {detail.isPending ? (
            <div className="fa-small fa-muted" style={{ marginTop: 6 }}>
              Загрузка ордеров…
            </div>
          ) : null}
          {detail.isError ? (
            <div className="fa-inline-note" role="alert" style={{ marginTop: 6 }}>
              <SignalIcon name="info" size={14} />
              <span>
                {toRussianError(detail.error, 'Не удалось загрузить ордера')}{' '}
                <button type="button" className="text-link" onClick={() => void detail.refetch()}>
                  Повторить
                </button>
              </span>
            </div>
          ) : null}
          {!detail.isPending && !detail.isError && orders.length === 0 ? (
            <div className="fa-small fa-muted" style={{ marginTop: 6 }}>
              Активных ордеров нет.
            </div>
          ) : null}
          {orders.map((group, index) => (
            <SignalPositionOrderRow
              key={group.id}
              group={group}
              index={index}
              symbol={symbol}
              price={price}
              selected={selectedIds.has(group.id)}
              onSelect={(shiftKey) =>
                setSelectedIds((current) =>
                  toggleSetSelection(current, group.id, index, orders, shiftKey, anchorRef),
                )
              }
              onSell={() => onSellOrders([group])}
            />
          ))}
          {selectedGroups.length === 0 && orders.length > 0 ? (
            <button
              type="button"
              className="fa-small text-link"
              style={{ marginTop: 6 }}
              onClick={() => onOpenOrder(orders[0]!)}
            >
              Открыть карточку ордера
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function SignalPositionsSection({
  summaries,
  hiddenSummaries,
  marketPriceByAsset,
  onBuy,
  onOpenOrder,
  onSellOrders,
}: {
  summaries: readonly PortfolioTokenSummary[];
  hiddenSummaries: readonly PortfolioTokenSummary[];
  marketPriceByAsset: ReadonlyMap<string, string | null>;
  onBuy: (asset: Asset, marketPriceUsd: string | null) => void;
  onOpenOrder: (group: TradeGroupSummary) => void;
  onSellOrders: (groups: TradeGroupSummary[]) => void;
}) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<PositionFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [highlightAssetId, setHighlightAssetId] = useState<string | null>(null);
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

  const filteredActive = useMemo(() => {
    if (filter === 'profit') return summaries.filter((item) => num(item.totalPnlUsd) >= 0);
    if (filter === 'loss') return summaries.filter((item) => num(item.totalPnlUsd) < 0);
    return [...summaries];
  }, [filter, summaries]);

  const visible = useMemo(
    () =>
      filter === 'all'
        ? [
            ...filteredActive.map((item) => ({ item, hidden: false as const })),
            ...hiddenSummaries.map((item) => ({ item, hidden: true as const })),
          ]
        : filteredActive.map((item) => ({ item, hidden: false as const })),
    [filter, filteredActive, hiddenSummaries],
  );

  const positionsTotal = useMemo(
    () =>
      summaries.reduce((total, item) => total.plus(item.currentValueUsd || '0'), new Decimal(0)),
    [summaries],
  );
  const visibleValue = useMemo(
    () =>
      visible.reduce((total, { item }) => total.plus(item.currentValueUsd || '0'), new Decimal(0)),
    [visible],
  );
  const filters: ReadonlyArray<{ id: PositionFilter; label: string }> = [
    { id: 'all', label: 'Все' },
    { id: 'profit', label: 'Прибыльные' },
    { id: 'loss', label: 'Убыточные' },
  ];
  const highlightedAsset = highlightAssetId ?? summaries[0]?.asset.id ?? null;

  return (
    <section className="block" id="trading-positions">
      <div className="block-head">
        <div>
          <h2 className="section-title">Позиции и ордера</h2>
          <div className="section-cap">
            {visible.length} {pluralRu(visible.length, 'позиция', 'позиции', 'позиций')} · стоимость{' '}
            {fmt(num(visibleValue.toFixed(2)))} $
          </div>
        </div>
        <div className="head-actions">
          <div className="chip-row" role="tablist" aria-label="Фильтр позиций">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`chip${filter === item.id ? ' active' : ''}`}
                role="tab"
                aria-selected={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {visibilityError ? (
        <div className="fa-inline-note warn" role="alert" style={{ marginBottom: 8 }}>
          <SignalIcon name="info" size={14} />
          <span>{visibilityError}</span>
        </div>
      ) : null}
      <div className="panel fa-pos-panel">
        <div className="fa-pos-row head">
          <span>Актив</span>
          <span>Количество</span>
          <span>Средняя</span>
          <span>Текущая</span>
          <span>Стоимость</span>
          <span>PL</span>
          <span className="fa-hide-md">Доля</span>
          <span />
        </div>
        {visible.map(({ item, hidden }) => (
          <SignalPositionRow
            key={`${hidden ? 'hidden' : 'active'}-${item.asset.id}`}
            item={item}
            hidden={hidden}
            marketPriceUsd={marketPriceByAsset.get(item.asset.id) ?? item.priceUsd}
            sharePct={
              positionsTotal.gt(0)
                ? new Decimal(item.currentValueUsd || '0').div(positionsTotal).mul(100).toNumber()
                : 0
            }
            expanded={expandedId === item.asset.id}
            onToggleExpanded={() =>
              setExpandedId((current) => (current === item.asset.id ? null : item.asset.id))
            }
            highlighted={highlightedAsset === item.asset.id}
            onHighlight={() => setHighlightAssetId(item.asset.id)}
            onBuy={(asset) => onBuy(asset, marketPriceByAsset.get(asset.id) ?? null)}
            onToggleHidden={() => visibility.mutate({ assetId: item.asset.id, hidden: !hidden })}
            hidePending={pendingAssetId === item.asset.id}
            onOpenOrder={onOpenOrder}
            onSellOrders={onSellOrders}
          />
        ))}
        {visible.length === 0 ? (
          <div className="fa-empty">
            {summaries.length === 0 && hiddenSummaries.length === 0
              ? 'Открытых позиций нет.'
              : 'Нет позиций под этот фильтр — попробуйте «Все».'}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function SignalOverviewTop({
  summary,
  updatedAt,
  bots,
  botsDaily,
  botsTotal,
  activeBots,
  botsWithOpen,
}: {
  summary: {
    capital: string;
    capitalDiff: string | null;
    total: string;
    daily: string;
    unrealized: string;
    currentValue: string;
    invested: string;
    cashUsd: string;
    deposits: string;
    activeOrdersCount: number;
    activeTokenCount: number;
  };
  updatedAt: string | null;
  bots: readonly BotSummary[];
  botsDaily: string;
  botsTotal: string;
  activeBots: number;
  botsWithOpen: number;
}) {
  const capital = num(summary.capital);
  const deposits = num(summary.deposits);
  const capitalPnl = deposits > 0 ? capital - deposits : num(summary.total);
  const roiPct = deposits > 0 ? (capitalPnl / deposits) * 100 : null;
  const dayPnl = num(summary.daily);
  const unrealized = num(summary.unrealized);
  const dailyBots = num(botsDaily);
  const totalBots = num(botsTotal);
  return (
    <section className="fin-overview-top trade-overview-top">
      <div className="fin-cap-card trade-cap-card">
        <div className="hero-label">Капитал портфеля</div>
        <div className="fin-cap-number">
          {fmt(capital)} <span className="cur">$</span>
        </div>
        <div className="hero-sub">
          <span className={`delta ${capitalPnl >= 0 ? 'pos' : 'neg'}`}>
            <SignalIcon name={capitalPnl >= 0 ? 'arrowUp' : 'arrowDown'} size={14} />{' '}
            {signed(capitalPnl)} $
          </span>
          {roiPct !== null ? <span className="muted">{signed(roiPct)}% к пополнению</span> : null}
          <span className="dot-sep">·</span>
          <span className={`delta ${dayPnl >= 0 ? 'pos' : 'neg'}`}>
            PL за сегодня {signed(dayPnl)} $
          </span>
          <span className="dot-sep">·</span>
          <span className="muted">обновлено в {fmtClock(updatedAt)}</span>
        </div>
      </div>
      <div className="soft-card ice trade-manual-card">
        <div className="soft-label">
          <span className="fin-card-label">
            <span className="fa-ic-square ice">
              <SignalIcon name="sliders" size={14} />
            </span>
            Ручная торговля
          </span>
          <span className="muted">
            {summary.activeTokenCount}{' '}
            {pluralRu(summary.activeTokenCount, 'позиция', 'позиции', 'позиций')}
          </span>
        </div>
        <div className="stat-grid trade-stat-grid">
          <div>
            <small>Текущий плюс/минус</small>
            <b className={unrealized >= 0 ? 'pos' : 'neg'}>{signed(unrealized)} $</b>
          </div>
          <div>
            <small>Текущая стоимость</small>
            <b>{fmt(num(summary.currentValue))} $</b>
          </div>
          <div>
            <small>Инвестиции</small>
            <b>{fmt(num(summary.invested))} $</b>
          </div>
          <div>
            <small>Свободные стейблы</small>
            <b>{fmt(num(summary.cashUsd))} $</b>
          </div>
          <div>
            <small>Общие инвестиции</small>
            <b>{fmt(deposits)} $</b>
          </div>
          <div>
            <small>Активных ордеров</small>
            <b>{summary.activeOrdersCount}</b>
          </div>
        </div>
      </div>
      <div className="soft-card lavender trade-bots-card">
        <div className="soft-label">
          <span className="fin-card-label">
            <span className="fa-ic-square lav">
              <SignalIcon name="robot" size={14} />
            </span>
            Автоматическая торговля · paper
          </span>
          <span className="muted">
            {activeBots} {pluralRu(activeBots, 'работает', 'работают', 'работают')}
          </span>
        </div>
        <div className="trade-bots-head">
          <span className="soft-value">
            {signed(dailyBots)} <small>$ сегодня</small>
          </span>
          <span className="trade-bots-total">
            <b className={totalBots >= 0 ? 'pos' : 'neg'}>{signed(totalBots)} $</b>{' '}
            <span className="muted">за всё время</span> <span className="dot-sep">·</span>{' '}
            <span className="muted">
              {botsWithOpen}{' '}
              {pluralRu(botsWithOpen, 'открытая позиция', 'открытые позиции', 'открытых позиций')}
            </span>
          </span>
        </div>
        <div className="bot-bars">
          {bots.slice(0, 4).map((bot) => {
            const daily = num(bot.todayStats.plUsd);
            return (
              <div key={bot.id} className="bot-bar-row">
                <span className="bname">{bot.name}</span>
                <span className="bbar">
                  <i
                    style={{
                      width: `${Math.min(100, Math.abs(daily) * 6 + 8)}%`,
                      background: daily >= 0 ? 'var(--success)' : 'var(--danger)',
                    }}
                  />
                </span>
                <span className={`bval ${daily >= 0 ? 'pos' : 'neg'}`}>{signed(daily)} $</span>
              </div>
            );
          })}
          {bots.length === 0 ? <div className="fa-small fa-muted">Роботов пока нет.</div> : null}
        </div>
      </div>
    </section>
  );
}

export function SignalMarketToday({
  entries,
  isLoading,
  isError,
  defaultGroupId,
  onOpen,
}: {
  entries: readonly WatchlistEntry[];
  isLoading: boolean;
  isError: boolean;
  defaultGroupId: string | null;
  onOpen: (entry: WatchlistEntry) => void;
}) {
  const market = useMemo(() => {
    if (defaultGroupId === null) return entries.slice(0, 7);
    const inDefault = entries.filter(
      (entry) => entry.groupId === defaultGroupId || entry.groupIds.includes(defaultGroupId),
    );
    const pool = inDefault.length > 0 ? inDefault : entries;
    return [...pool]
      .sort((left, right) => num(right.change24hPct) - num(left.change24hPct))
      .slice(0, 7);
  }, [defaultGroupId, entries]);

  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Рынок сегодня</h3>
        <Link className="text-link" to="/trading/tokens">
          Все токены <SignalIcon name="chevron" size={13} />
        </Link>
      </div>
      {isLoading ? (
        <SignalEmpty>Загружаю…</SignalEmpty>
      ) : isError ? (
        <SignalEmpty title="Не удалось загрузить рынок">Повторите позже.</SignalEmpty>
      ) : market.length === 0 ? (
        <SignalEmpty title="Нет данных">Добавьте токены в Избранное.</SignalEmpty>
      ) : (
        <div
          className="market-grid trade-market-grid"
          style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))' }}
        >
          {market.map((entry) => {
            const symbol = entry.asset.symbol;
            const change = num(entry.change24hPct);
            const color = tokenColor(symbol);
            const spark = entry.sparkline.map((point) => num(point.priceUsd));
            return (
              <button
                key={entry.id}
                type="button"
                className="fa-market-tile"
                onClick={() => onOpen(entry)}
                aria-label={`Открыть токен ${symbol}`}
              >
                <span className="row">
                  <SignalTokenAvatar
                    symbol={symbol}
                    color={color}
                    initials={tokenInitials(symbol)}
                  />
                  <b>{symbol}</b>
                </span>
                <span className="val">
                  {entry.priceUsd !== null ? `${fmtPrice(num(entry.priceUsd))} $` : '—'}
                </span>
                <span className="chg">
                  <span className={change >= 0 ? 'pos' : 'neg'}>{signed(change)}%</span>
                  <SignalSparkline
                    values={spark}
                    color={change >= 0 ? 'var(--success)' : 'var(--danger)'}
                    w={68}
                    h={20}
                  />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function SignalOverviewPage({
  summaries,
  hiddenSummaries,
  positions,
  cashUsd,
  depositsUsd,
  closedPnlTodayUsd,
  priceUpdatedAt,
  defaultGroupId,
  bots,
  marketEntries,
  marketLoading,
  marketError,
  onBuyTarget,
  onOpenMarketToken,
  onSellOrders,
  onOpenOrder,
}: {
  summaries: readonly PortfolioTokenSummary[];
  hiddenSummaries: readonly PortfolioTokenSummary[];
  positions: readonly { asset: Asset; priceUsd: string | null }[];
  cashUsd: string;
  depositsUsd: string;
  closedPnlTodayUsd: string;
  priceUpdatedAt: string | null;
  defaultGroupId: string | null;
  bots: readonly BotSummary[];
  marketEntries: readonly WatchlistEntry[];
  marketLoading: boolean;
  marketError: boolean;
  onBuyTarget: (asset: Asset, marketPriceUsd: string | null) => void;
  onOpenMarketToken: (entry: WatchlistEntry) => void;
  onSellOrders: (groups: TradeGroupSummary[]) => void;
  onOpenOrder: (group: TradeGroupSummary) => void;
}) {
  const summary = useMemo(() => {
    const sum = (values: readonly string[]) =>
      values.reduce((total, value) => total.plus(value || '0'), new Decimal(0));
    const invested = sum(summaries.map((item) => item.investedUsd));
    const currentValue = sum(summaries.map((item) => item.currentValueUsd));
    const positive = sum(summaries.map((item) => item.positiveUnrealizedUsd));
    const negative = sum(summaries.map((item) => item.negativeUnrealizedUsd));
    const unrealized = positive.minus(negative);
    const capital = new Decimal(cashUsd || '0').plus(currentValue);
    const deposits = new Decimal(depositsUsd || '0');
    const capitalDiff = deposits.gt(0) ? capital.div(deposits).minus(1).mul(100).toFixed(2) : null;
    return {
      capital: capital.toFixed(2),
      capitalDiff,
      total: unrealized.toFixed(2),
      daily: new Decimal(closedPnlTodayUsd || '0').toFixed(2),
      unrealized: unrealized.toFixed(2),
      currentValue: currentValue.toFixed(2),
      invested: invested.toFixed(2),
      cashUsd: new Decimal(cashUsd || '0').toFixed(2),
      deposits: deposits.toFixed(2),
      activeOrdersCount: summaries.reduce((total, item) => total + item.openOrdersCount, 0),
      activeTokenCount: summaries.filter((item) => item.openOrdersCount > 0).length,
    };
  }, [cashUsd, closedPnlTodayUsd, depositsUsd, summaries]);

  const botsDaily = bots
    .reduce((total, bot) => total.plus(bot.todayStats.plUsd || '0'), new Decimal(0))
    .toFixed(2);
  const botsTotal = bots
    .reduce((total, bot) => total.plus(bot.stats.totalPnlUsd || '0'), new Decimal(0))
    .toFixed(2);
  const activeBots = bots.filter((bot) => bot.status === 'running').length;
  const botsWithOpen = bots.filter((bot) => bot.stats.openPositions > 0).length;
  const priceByAsset = useMemo(
    () => new Map(positions.map((position) => [position.asset.id, position.priceUsd ?? null])),
    [positions],
  );

  const counts: Partial<Record<string, number>> = {
    tokens: marketEntries.length || undefined,
    sandbox: undefined,
  };

  return (
    <SignalPageFrame active="overview" title="Обзор" counts={counts}>
      <SignalOverviewTop
        summary={summary}
        updatedAt={priceUpdatedAt}
        bots={bots}
        botsDaily={botsDaily}
        botsTotal={botsTotal}
        activeBots={activeBots}
        botsWithOpen={botsWithOpen}
      />
      <SignalPositionsSection
        summaries={summaries}
        hiddenSummaries={hiddenSummaries}
        marketPriceByAsset={priceByAsset}
        onBuy={(asset, marketPriceUsd) => onBuyTarget(asset, marketPriceUsd)}
        onOpenOrder={onOpenOrder}
        onSellOrders={onSellOrders}
      />
      <SignalMarketToday
        entries={marketEntries}
        isLoading={marketLoading}
        isError={marketError}
        defaultGroupId={defaultGroupId}
        onOpen={onOpenMarketToken}
      />
      <SignalJournalOperationsCard />
    </SignalPageFrame>
  );
}
