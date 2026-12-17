import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CheckIcon, ChevronDownIcon, ChevronRightIcon } from '@/components/ui/icons';
import { OmIcon, type OmIconName } from '@/components/ui/om-icons';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { TokenIcon } from '@/components/token-icon';
import { fetchAccounts, fetchAssets, fetchPortfolioAsset, fetchTransactions } from '@/lib/api';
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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import type {
  Account,
  Asset,
  PortfolioTokenSummary,
  TradeGroupSummary,
  Transaction,
} from '@nexter/contracts';
import { JournalEntryDrawer } from '../journal/journal-entry-drawer';
import { TradeGroupDrawer } from '../operations/trade-group-drawer';
import { CommandCardHeader } from './trading-overview-command-cards';
import {
  buildRecentOperationRows,
  filterCommandSummaries,
  type CommandPositionFilter,
  type RecentOperationRow,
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
  { value: 'losing', label: 'Убыточные' },
  { value: 'profitable', label: 'Прибыльные' },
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
      <div className="toc-order-cell">
        <span>Кол-во</span>
        <b title={`${formatTokenAmountForPrice(group.remainingAmount, price)} ${symbol}`}>
          {formatTokenAmountForPrice(group.remainingAmount, price)} {symbol}
        </b>
      </div>
      <div className="toc-order-cell">
        <span>Средняя</span>
        <b className={purchaseTone}>
          {purchasePrice ? formatPrice(purchasePrice.toFixed(18)) : '—'}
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
      <div className="toc-order-cell">
        <span>PL</span>
        <b className={pnlTone(group.totalPnlUsd)}>{formatSignedUsd(group.totalPnlUsd)}</b>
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
      className="toc-pos-group"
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
        className="toc-pos-row"
      >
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

        <div className="toc-pos-pl" data-label="PL / шкала">
          <div className="toc-pos-pl-top">
            <span className={pnlTone(item.totalPnlUsd)}>{formatSignedUsd(item.totalPnlUsd)}</span>
            {percent !== null ? (
              <small className={isPositive || percent === 0 ? 'text-positive' : 'text-negative'}>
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
  logoByAsset,
  marketPriceByAsset,
  onBuy,
  onOpenOrder,
  onSellOrders,
}: {
  summaries: readonly PortfolioTokenSummary[];
  logoByAsset?: ReadonlyMap<string, string | null>;
  marketPriceByAsset?: ReadonlyMap<string, string | null>;
  onBuy: (asset: Asset, marketPriceUsd: string | null) => void;
  onOpenOrder: (group: TradeGroupSummary) => void;
  onSellOrders: (groups: TradeGroupSummary[]) => void;
}) {
  const [filter, setFilter] = useState<CommandPositionFilter>('all');
  const visible = useMemo(() => filterCommandSummaries(summaries, filter), [summaries, filter]);
  const activeOrdersCount = summaries.reduce((total, item) => total + item.openOrdersCount, 0);
  const subtitle = `${activeOrdersCount} ${pluralizeRu(
    activeOrdersCount,
    'открытый ордер',
    'открытых ордера',
    'открытых ордеров',
  )} · ${summaries.length} ${pluralizeRu(summaries.length, 'токен', 'токена', 'токенов')}`;

  return (
    <Card id="trading-positions" className="toc-card toc-positions-card">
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
            <a className="toc-link" href="/trading/journal">
              Журнал
              <ChevronRightIcon className="h-3.5 w-3.5" />
            </a>
          </div>
        }
      />

      <div className="toc-pos-scroll">
        <div className="toc-pos-table">
          <div className="toc-pos-head" aria-hidden="true">
            <span>Токен</span>
            <span>PL / шкала</span>
            <span>Курс</span>
            <span>Кол-во</span>
            <span>Инвестировано</span>
            <span>Капитал</span>
            <span />
          </div>

          {summaries.length === 0 ? (
            <div className="toc-pos-empty">Открытых позиций нет.</div>
          ) : visible.length === 0 ? (
            <div className="toc-pos-empty">Нет позиций по выбранному фильтру.</div>
          ) : (
            <div className="toc-pos-list">
              {visible.map((item) => (
                <CommandPortfolioTokenRow
                  key={item.asset.id}
                  item={item}
                  logoFallback={logoByAsset?.get(item.asset.id) ?? null}
                  marketPriceUsd={marketPriceByAsset?.get(item.asset.id) ?? item.priceUsd}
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

const operationIconByKind: Record<RecentOperationRow['kind'], OmIconName> = {
  deposit: 'deposit',
  buy: 'arrow-down',
  sell: 'arrow-up',
  withdrawal: 'withdraw',
  adjustment: 'scale',
  other: 'swap-h',
};

const operationToneByKind: Record<RecentOperationRow['kind'], string> = {
  deposit: 'positive',
  buy: 'primary',
  sell: 'positive',
  withdrawal: 'negative',
  adjustment: 'neutral',
  other: 'primary',
};

function CommandOperationRow({ row, onOpen }: { row: RecentOperationRow; onOpen: () => void }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
      className="toc-op-row"
    >
      <span className={cn('toc-op-icon', `toc-op-icon--${operationToneByKind[row.kind]}`)}>
        <OmIcon name={operationIconByKind[row.kind]} className="h-4 w-4" />
      </span>
      <div className="toc-op-info">
        <b>{row.title}</b>
        <span>{row.subtitle}</span>
      </div>
      <span className={cn('toc-op-amount', pnlTone(row.signedUsd))}>
        {formatSignedUsd(row.signedUsd)}
      </span>
      <span className="toc-op-date">{formatDate(row.occurredAt)}</span>
    </div>
  );
}

export function CommandOperationsList({
  rows,
  loading,
  error,
  onRetry,
  onOpen,
}: {
  rows: readonly RecentOperationRow[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpen: (row: RecentOperationRow) => void;
}) {
  if (loading) {
    return <div className="toc-ops-state">Загружаю…</div>;
  }
  if (error) {
    return (
      <div className="toc-ops-state toc-ops-state--error">
        <span>Не удалось загрузить операции</span>
        <button type="button" className="toc-inline-action" onClick={onRetry}>
          Повторить
        </button>
      </div>
    );
  }
  if (rows.length === 0) {
    return <div className="toc-ops-state">Операций пока нет.</div>;
  }

  return (
    <div className="toc-ops-list">
      {rows.map((row) => (
        <CommandOperationRow key={row.id} row={row} onOpen={() => onOpen(row)} />
      ))}
    </div>
  );
}

export function CommandOperationsCard() {
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [orderGroupId, setOrderGroupId] = useState<string | null>(null);
  const transactions = useQuery({
    queryKey: ['journal', 'overview'],
    queryFn: () => fetchTransactions({ limit: 5 }),
    refetchInterval: 30_000,
  });
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });
  const assets = useQuery({ queryKey: ['assets'], queryFn: fetchAssets });
  const accountById = useMemo(
    () => new Map((accounts.data?.accounts ?? []).map((account) => [account.id, account])),
    [accounts.data],
  );
  const assetById = useMemo(
    () => new Map((assets.data?.assets ?? []).map((asset) => [asset.id, asset])),
    [assets.data],
  );
  const rows = useMemo(
    () =>
      buildRecentOperationRows(transactions.data?.transactions ?? [], assetById, accountById).slice(
        0,
        5,
      ),
    [transactions.data, assetById, accountById],
  );
  const loading = transactions.isPending || accounts.isPending || assets.isPending;
  const queryError = transactions.error ?? accounts.error ?? assets.error;
  const error = queryError ? toRussianError(queryError, 'Не удалось загрузить операции') : null;
  const retry = () => {
    void transactions.refetch();
    if (accounts.isError) void accounts.refetch();
    if (assets.isError) void assets.refetch();
  };

  return (
    <Card className="toc-card toc-ops-card">
      <CommandCardHeader
        icon={<OmIcon name="swap-h" className="h-[18px] w-[18px]" />}
        tone="neutral"
        title="Последние операции"
        subtitle="Пополнения, покупки, продажи и обмены"
        action={
          <a className="toc-link" href="/trading/journal">
            Журнал
            <ChevronRightIcon className="h-3.5 w-3.5" />
          </a>
        }
      />
      <CommandOperationsList
        rows={rows}
        loading={loading}
        error={error}
        onRetry={retry}
        onOpen={(row) => {
          const transaction = transactions.data?.transactions.find((item) => item.id === row.id);
          if (transaction) setSelectedTransaction(transaction);
        }}
      />
      {selectedTransaction ? (
        <JournalEntryDrawer
          transaction={selectedTransaction}
          accounts={accountById as Map<string, Account>}
          assets={assetById as Map<string, Asset>}
          onClose={() => setSelectedTransaction(null)}
          onOpenOrder={(groupId) => {
            setSelectedTransaction(null);
            setOrderGroupId(groupId);
          }}
        />
      ) : null}
      {orderGroupId ? (
        <TradeGroupDrawer
          groupId={orderGroupId}
          accounts={accountById as Map<string, Account>}
          onClose={() => setOrderGroupId(null)}
        />
      ) : null}
    </Card>
  );
}
