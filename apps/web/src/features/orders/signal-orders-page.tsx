import { fetchAccounts, fetchTradeGroup, fetchTradeGroups } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { Account, Asset, TradeGroupSummary, TradeGroupView } from '@nexter/contracts';
import { TokenTradeDrawer } from '../trade/token-trade-drawer';
import { TradeGroupDrawer } from '../operations/trade-group-drawer';
import { tokenNetworkLabel } from '../watchlist/token-block';
import {
  fmt,
  fmtDateShort,
  fmtDateTimeShort,
  fmtPrice,
  fmtQty,
  num,
  signed,
  SignalEmpty,
  SignalIcon,
  SignalPageFrame,
  SignalSearchInput,
  SignalTokenAvatar,
  tokenColor,
} from '../trading/signal-trading-ui';

type OrderFilter = 'all' | 'active' | 'closed' | 'loss' | 'profit';
type OrderSort = 'date_desc' | 'date_asc' | 'pl_desc' | 'pl_asc' | 'invested_desc';

async function fetchGroupsForView(view: TradeGroupView): Promise<TradeGroupSummary[]> {
  const all: TradeGroupSummary[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 50; page += 1) {
    const response = await fetchTradeGroups({ view, limit: 100, cursor });
    all.push(...response.data);
    if (!response.page.hasMore || !response.page.nextCursor) break;
    cursor = response.page.nextCursor;
  }
  return all;
}

async function fetchAllOrders(): Promise<TradeGroupSummary[]> {
  const [active, closed] = await Promise.all([
    fetchGroupsForView('active'),
    fetchGroupsForView('closed'),
  ]);
  const map = new Map<string, TradeGroupSummary>();
  for (const group of [...active, ...closed]) map.set(group.id, group);
  return [...map.values()];
}

function orderQty(group: TradeGroupSummary): number {
  return num(group.status === 'closed' ? group.initialAmount : group.remainingAmount);
}

function orderInvested(group: TradeGroupSummary): number {
  return num(group.status === 'closed' ? group.buyUsd : group.remainingCostBasisUsd);
}

function orderValue(group: TradeGroupSummary): number {
  if (group.status === 'closed') return num(group.sellUsd);
  const unrealized = group.unrealizedPnlUsd !== null ? num(group.unrealizedPnlUsd) : 0;
  return num(group.remainingCostBasisUsd) + unrealized;
}

function orderPlPct(group: TradeGroupSummary): number {
  if (group.returnPct !== null) return num(group.returnPct);
  const invested = orderInvested(group);
  return invested > 0 ? (num(group.totalPnlUsd) / invested) * 100 : 0;
}

function orderAveragePrice(group: TradeGroupSummary): number | null {
  const qty = orderQty(group);
  if (qty <= 0) return null;
  if (group.status === 'closed') return num(group.sellUsd) / qty;
  return orderInvested(group) / qty;
}

function orderDate(group: TradeGroupSummary): number {
  const raw = group.closedAt ?? group.openedAt;
  return new Date(raw).getTime() || 0;
}

function SignalOrderRow({
  group,
  index,
  selected,
  onToggleSelect,
  onOpenGroup,
  onSell,
}: {
  group: TradeGroupSummary;
  index: number;
  selected: boolean;
  onToggleSelect: () => void;
  onOpenGroup: () => void;
  onSell: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const detail = useQuery({
    queryKey: ['trade-group-detail', group.id],
    queryFn: () => fetchTradeGroup(group.id),
    enabled: expanded,
  });
  const active = group.status !== 'closed';
  const symbol = group.asset.symbol;
  const pl = num(group.totalPnlUsd);
  const pct = orderPlPct(group);
  const qty = orderQty(group);
  const qtyLabel = qty >= 1000 ? fmt(qty, 0) : qty >= 1 ? fmt(qty, 2) : fmtPrice(qty);
  const avgPrice = orderAveragePrice(group);
  const network = tokenNetworkLabel(group.asset.chainCode);
  const protection =
    group.takeProfitPct || group.stopLossPct
      ? `TP ${group.takeProfitPct ?? '—'}% / SL ${group.stopLossPct ?? '—'}%`
      : 'не заданы';

  return (
    <div
      className={`fa-list-row${active ? ' active' : ''}`}
      style={{ alignItems: 'flex-start', flexWrap: 'wrap', padding: 0 }}
      data-testid={`order-row-${symbol}-${index + 1}`}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flex: '1 1 100%',
          minWidth: 0,
          padding: '11px 13px',
          width: '100%',
        }}
      >
        {active ? (
          <button
            type="button"
            className={`fa-checkbox${selected ? ' on' : ''}`}
            aria-label={`Выбрать ордер ${symbol} №${index + 1}`}
            aria-pressed={selected}
            onClick={onToggleSelect}
          >
            {selected ? <SignalIcon name="check" size={11} /> : null}
          </button>
        ) : (
          <span style={{ width: 16, flex: 'none' }} />
        )}
        <SignalTokenAvatar symbol={symbol} color={tokenColor(symbol)} />
        <button
          type="button"
          className="fa-list-main"
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={expanded}
          style={{ textAlign: 'left', background: 'transparent', border: 0, minWidth: 0 }}
        >
          <b>
            {symbol} · {active ? 'активный ордер' : 'закрытая группа'}{' '}
            <span className={`fa-badge ${active ? 'info' : pl >= 0 ? 'pos' : 'neg'}`}>
              {active ? 'Открыт' : pl >= 0 ? 'Прибыльная' : 'Убыточная'}
            </span>
          </b>
          <small>
            {group.asset.name} ·{' '}
            {active
              ? `открыт ${fmtDateTimeShort(group.openedAt)} · ${qtyLabel} ${symbol} · ${network}`
              : `открыта ${fmtDateShort(group.openedAt)} · закрыта ${group.closedAt ? fmtDateTimeShort(group.closedAt) : '—'} · ${group.holdingDays} дн.`}
          </small>
        </button>
        <span className="fa-list-val fa-hide-md">
          <small>Инвестировано</small>
          <b>{fmt(orderInvested(group))} $</b>
        </span>
        <span className="fa-list-val fa-hide-md">
          <small>{active ? 'Стоимость' : 'Выручка'}</small>
          <b>{fmt(orderValue(group))} $</b>
        </span>
        <span className="fa-list-val">
          <small>PL</small>
          <b className={pl >= 0 ? 'pos' : 'neg'}>{signed(pl)} $</b>
          <small className={pl >= 0 ? 'pos' : 'neg'}>{signed(pct)}%</small>
        </span>
        <span className="fa-pos-actions">
          <button
            type="button"
            className="fa-btn sm"
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? 'Скрыть' : 'Детали'}
          </button>
          {active ? (
            <button
              type="button"
              className="fa-btn sm primary"
              aria-label={`Продать ${symbol}`}
              onClick={onSell}
            >
              Продать
            </button>
          ) : null}
        </span>
      </div>
      {expanded ? (
        <div className="fa-expand-row" style={{ width: '100%' }}>
          <div className="fa-order-meta">
            <div>
              <small>{active ? 'Средняя покупка' : 'Средняя продажа'}</small>
              <b>{avgPrice !== null ? `${fmtPrice(avgPrice)} $` : '—'}</b>
            </div>
            <div>
              <small>Количество</small>
              <b>
                {qtyLabel} {symbol}
              </b>
            </div>
            <div>
              <small>Сеть</small>
              <b>{network}</b>
            </div>
            <div>
              <small>{active ? 'Защита TP / SL' : 'Комиссии'}</small>
              <b>{active ? protection : `${fmt(num(group.gasUsd))} $`}</b>
            </div>
          </div>
          {detail.isPending ? (
            <div className="fa-small fa-muted">Загрузка деталей…</div>
          ) : detail.isError ? (
            <div className="fa-inline-note warn" role="alert">
              <SignalIcon name="info" size={14} />
              <span>{toRussianError(detail.error, 'Не удалось загрузить детали ордера')}</span>
            </div>
          ) : (
            <div className="fa-grid-2">
              <div>
                <div className="fa-small fa-strong" style={{ margin: '6px 0 2px' }}>
                  FIFO-лоты
                </div>
                <table className="fa-mini-table">
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Кол-во</th>
                      <th>Цена входа</th>
                      <th>Стоимость</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(detail.data?.lots ?? []).length > 0 ? (
                      (detail.data?.lots ?? []).map((lot) => {
                        const lotQty =
                          num(lot.remainingAmount) > 0 ? num(lot.remainingAmount) : num(lot.amount);
                        const lotCost =
                          num(lot.remainingAmount) > 0
                            ? num(lot.remainingCostBasisUsd)
                            : num(lot.costBasisUsd);
                        const lotPrice = lotQty > 0 ? lotCost / lotQty : 0;
                        return (
                          <tr key={lot.id}>
                            <td>{fmtDateShort(lot.acquiredAt)}</td>
                            <td>{lotQty >= 1000 ? fmt(lotQty, 0) : fmtQty(lotQty)}</td>
                            <td>{fmtPrice(lotPrice)} $</td>
                            <td>{fmt(lotCost)} $</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={4}>Лоты не указаны</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div>
                <div className="fa-small fa-strong" style={{ margin: '6px 0 2px' }}>
                  Ноги сделки
                </div>
                <table className="fa-mini-table">
                  <thead>
                    <tr>
                      <th>Тип</th>
                      <th>Дата</th>
                      <th>Кол-во</th>
                      <th>Цена</th>
                      <th>Сумма</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(detail.data?.legs ?? []).length > 0 ? (
                      (detail.data?.legs ?? []).map((leg) => {
                        const posting =
                          leg.postings.find((item) => item.assetId === group.asset.id) ??
                          leg.postings[0];
                        const legQty = posting ? Math.abs(num(posting.amount)) : 0;
                        const legUsd = posting ? Math.abs(num(posting.usdValue)) : 0;
                        const legPrice = legQty > 0 ? legUsd / legQty : 0;
                        const isSell = leg.subtype === 'sell' || leg.type === 'withdrawal';
                        return (
                          <tr key={leg.id}>
                            <td>{isSell ? 'Продажа' : 'Покупка'}</td>
                            <td>{fmtDateShort(leg.occurredAt)}</td>
                            <td>{legQty >= 1000 ? fmt(legQty, 0) : fmtQty(legQty)}</td>
                            <td>{fmtPrice(legPrice)} $</td>
                            <td>{fmt(legUsd)} $</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={5}>Ноги не указаны</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="fa-main-action-bar" style={{ marginTop: 8 }}>
            <button type="button" className="fa-btn sm" onClick={onOpenGroup}>
              Открыть карточку ордера
            </button>
            {active ? (
              <button
                type="button"
                className="fa-btn sm primary"
                aria-label={`Продать ${symbol} через тикет`}
                onClick={onSell}
              >
                Продать через тикет
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function SignalOrdersPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [sort, setSort] = useState<OrderSort>('date_desc');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [sellTarget, setSellTarget] = useState<{ asset: Asset; groupIds: string[] } | null>(null);
  const [detailGroupId, setDetailGroupId] = useState<string | null>(null);

  const orders = useQuery({
    queryKey: ['orders', 'all'],
    queryFn: fetchAllOrders,
    refetchInterval: 30_000,
  });
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });

  const rows = useMemo(() => orders.data ?? [], [orders.data]);
  const activeRows = useMemo(() => rows.filter((row) => row.status !== 'closed'), [rows]);
  const closedRows = useMemo(() => rows.filter((row) => row.status === 'closed'), [rows]);
  const lossRows = useMemo(
    () => closedRows.filter((row) => num(row.totalPnlUsd) < 0),
    [closedRows],
  );
  const profitRows = useMemo(
    () => closedRows.filter((row) => num(row.totalPnlUsd) >= 0),
    [closedRows],
  );

  const counts: Record<OrderFilter, number> = {
    all: rows.length,
    active: activeRows.length,
    closed: closedRows.length,
    loss: lossRows.length,
    profit: profitRows.length,
  };

  const visibleRows = useMemo(() => {
    let list =
      filter === 'active'
        ? activeRows
        : filter === 'closed'
          ? closedRows
          : filter === 'loss'
            ? lossRows
            : filter === 'profit'
              ? profitRows
              : rows;
    const query = search.trim().toLowerCase();
    if (query) {
      list = list.filter((group) =>
        `${group.asset.symbol} ${group.asset.name} ${group.id} ${group.asset.chainCode} ${group.notes ?? ''}`
          .toLowerCase()
          .includes(query),
      );
    }
    return [...list].sort((left, right) => {
      if (sort === 'date_asc') return orderDate(left) - orderDate(right);
      if (sort === 'pl_desc') return num(right.totalPnlUsd) - num(left.totalPnlUsd);
      if (sort === 'pl_asc') return num(left.totalPnlUsd) - num(right.totalPnlUsd);
      if (sort === 'invested_desc') return orderInvested(right) - orderInvested(left);
      return orderDate(right) - orderDate(left);
    });
  }, [activeRows, closedRows, filter, lossRows, profitRows, rows, search, sort]);

  const selectedGroups = useMemo(
    () => activeRows.filter((group) => selectedIds.has(group.id)),
    [activeRows, selectedIds],
  );
  const accountById = useMemo(
    () => new Map<string, Account>((accounts.data?.accounts ?? []).map((item) => [item.id, item])),
    [accounts.data],
  );

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
    void queryClient.invalidateQueries({ queryKey: ['trade-groups'] });
    void queryClient.invalidateQueries({ queryKey: ['portfolio-token-summaries'] });
    void queryClient.invalidateQueries({ queryKey: ['positions'] });
    void queryClient.invalidateQueries({ queryKey: ['trade-group-detail'] });
  };

  function openSellForGroup(group: TradeGroupSummary): void {
    setSellTarget({ asset: group.asset, groupIds: [group.id] });
  }

  function openBulkClose(): void {
    const primary = selectedGroups[0];
    if (!primary) return;
    const sameAsset = selectedGroups
      .filter((group) => group.asset.id === primary.asset.id)
      .map((group) => group.id);
    setSellTarget({ asset: primary.asset, groupIds: sameAsset });
  }

  const filters: ReadonlyArray<{ id: OrderFilter; label: string }> = [
    { id: 'all', label: 'Все' },
    { id: 'active', label: 'Активные' },
    { id: 'closed', label: 'Закрытые' },
    { id: 'loss', label: 'Убыточные' },
    { id: 'profit', label: 'Прибыльные' },
  ];

  return (
    <>
      <SignalPageFrame active="orders" title="Ордера">
        <div className="fa-toolbar">
          <div className="fa-pill-row">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`fa-pill${filter === item.id ? ' active' : ''}`}
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
                <span className="c">{counts[item.id]}</span>
              </button>
            ))}
          </div>
          <span className="fa-spacer" />
          <SignalSearchInput
            value={search}
            onChange={setSearch}
            placeholder="Поиск по тикеру или ордеру…"
            ariaLabel="Поиск по ордерам"
          />
          <select
            className="fa-select"
            aria-label="Сортировка ордеров"
            value={sort}
            onChange={(event) => setSort(event.target.value as OrderSort)}
          >
            <option value="date_desc">Сначала новые</option>
            <option value="date_asc">Сначала старые</option>
            <option value="pl_desc">По PL ↓</option>
            <option value="pl_asc">По PL ↑</option>
            <option value="invested_desc">По инвестициям</option>
          </select>
        </div>

        {selectedGroups.length > 0 ? (
          <div
            className="fa-card tight"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: 'var(--ice)',
              borderColor: 'transparent',
              flexWrap: 'wrap',
            }}
          >
            <b style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <SignalIcon name="check" size={14} /> Выбрано: {selectedGroups.length}
            </b>
            <span className="fa-small fa-muted">
              Массовое закрытие откроет тикет продажи по выбранному активу.
            </span>
            <span className="fa-spacer" style={{ flex: 1 }} />
            <button type="button" className="fa-btn sm" onClick={() => setSelectedIds(new Set())}>
              Снять выбор
            </button>
            <button type="button" className="fa-btn sm primary" onClick={openBulkClose}>
              <SignalIcon name="swap" size={13} /> Закрыть выбранные
            </button>
          </div>
        ) : null}

        {orders.isPending ? (
          <section className="fa-list">
            <SignalEmpty>Загрузка ордеров…</SignalEmpty>
          </section>
        ) : orders.isError ? (
          <section className="fa-list">
            <div className="fa-empty" role="alert">
              <b>Не удалось загрузить ордера</b>
              {toRussianError(orders.error, 'Повторите позже')}{' '}
              <button type="button" className="text-link" onClick={() => void orders.refetch()}>
                Повторить
              </button>
            </div>
          </section>
        ) : (
          <section className="fa-list">
            {visibleRows.length === 0 ? (
              <div className="fa-empty">
                <b>Ордера не найдены</b>
                Сбросьте фильтр или измените поисковый запрос.
              </div>
            ) : (
              visibleRows.map((group, index) => (
                <SignalOrderRow
                  key={group.id}
                  group={group}
                  index={index}
                  selected={selectedIds.has(group.id)}
                  onToggleSelect={() =>
                    setSelectedIds((current) => {
                      const next = new Set(current);
                      if (next.has(group.id)) next.delete(group.id);
                      else next.add(group.id);
                      return next;
                    })
                  }
                  onOpenGroup={() => setDetailGroupId(group.id)}
                  onSell={() => openSellForGroup(group)}
                />
              ))
            )}
          </section>
        )}
      </SignalPageFrame>

      {sellTarget ? (
        <TokenTradeDrawer
          token={sellTarget.asset}
          initialMode="sell"
          tradeGroupIds={sellTarget.groupIds}
          marketPriceUsd={null}
          onClose={() => setSellTarget(null)}
          onCompleted={() => {
            invalidate();
            setSelectedIds(new Set());
            setSellTarget(null);
          }}
        />
      ) : null}

      {detailGroupId ? (
        <TradeGroupDrawer
          groupId={detailGroupId}
          accounts={accountById}
          onClose={() => setDetailGroupId(null)}
        />
      ) : null}
    </>
  );
}
