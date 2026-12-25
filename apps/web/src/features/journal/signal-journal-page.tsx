import { fetchAccounts, fetchAssets, fetchTransactions } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type KeyboardEvent } from 'react';
import type { Account, Asset, Transaction } from '@nexter/contracts';
import { ManualOperationDialog } from '../operations/manual-operation-dialog';
import { TradeGroupDrawer } from '../operations/trade-group-drawer';
import {
  fmt,
  fmtClock,
  fmtDateLong,
  fmtQty,
  num,
  pluralRu,
  signed,
  SignalEmpty,
  SignalIcon,
  SignalPageFrame,
  SignalSearchInput,
} from '../trading/signal-trading-ui';

type JournalKind = 'all' | 'exchange' | 'deposit' | 'withdraw' | 'adjustment' | 'other';

const TYPE_LABELS: Record<string, string> = {
  trade: 'Сделка',
  transfer: 'Перевод',
  deposit: 'Пополнение',
  withdrawal: 'Вывод',
  fee: 'Сбор',
  income: 'Доход',
  adjustment: 'Корректировка',
};

const SUBTYPE_LABELS: Record<string, string> = {
  buy: 'Покупка',
  sell: 'Продажа',
  swap: 'Обмен',
  transfer: 'Перевод',
  deposit: 'Пополнение',
  withdrawal: 'Вывод',
  fee: 'Сбор',
  income: 'Доход',
  adjustment: 'Корректировка',
};

interface JournalOp {
  id: string;
  kind: JournalKind;
  description: string;
  dateLabel: string;
  occurredAt: string;
  walletName: string;
  comment: string;
  amount: string;
  usd: number;
  feeUsd: number;
  tone: 'mint' | 'rose' | 'lav' | 'ice';
  icon: string;
  signTone: '' | 'pos' | 'neg';
  transaction: Transaction;
}

async function fetchAllTransactions(): Promise<Transaction[]> {
  const all: Transaction[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 50; page += 1) {
    const response = await fetchTransactions({ limit: 100, cursor });
    all.push(...response.transactions);
    if (!response.page.hasMore || !response.page.nextCursor) break;
    cursor = response.page.nextCursor;
  }
  return all;
}

function kindFor(transaction: Transaction): JournalKind {
  if (transaction.subtype === 'swap') return 'exchange';
  if (transaction.type === 'deposit') return 'deposit';
  if (transaction.type === 'withdrawal') return 'withdraw';
  if (transaction.type === 'adjustment') return 'adjustment';
  return 'other';
}

function describeOp(transaction: Transaction, assetMap: ReadonlyMap<string, Asset>): JournalOp {
  const kind = kindFor(transaction);
  const postings = transaction.postings;
  const nonZero = postings.filter((posting) => num(posting.amount) !== 0);
  const active = nonZero.length > 0 ? nonZero : postings;
  const labelled = active.map((posting) => {
    const asset = assetMap.get(posting.assetId);
    return {
      symbol: asset?.symbol ?? '',
      amount: num(posting.amount),
      usd: num(posting.usdValue),
      accountId: posting.accountId,
    };
  });
  let description = TYPE_LABELS[transaction.type] ?? transaction.type;
  if (transaction.subtype === 'swap') description = 'Обмен';
  else if (
    transaction.type === 'trade' ||
    transaction.type === 'transfer' ||
    transaction.type === 'fee' ||
    transaction.type === 'income'
  ) {
    description = SUBTYPE_LABELS[transaction.subtype] ?? description;
  } else if (
    transaction.type === 'deposit' ||
    transaction.type === 'withdrawal' ||
    transaction.type === 'adjustment'
  ) {
    description = SUBTYPE_LABELS[transaction.subtype] ?? description;
  }
  let amount = '—';
  let signTone: '' | 'pos' | 'neg' = '';
  if (kind === 'exchange' && labelled.length >= 2) {
    const outgoing = labelled.find((item) => item.amount < 0) ?? labelled[0]!;
    const incoming =
      labelled.find((item) => item.amount > 0 && item !== outgoing) ??
      labelled.find((item) => item !== outgoing) ??
      labelled[1]!;
    amount = `${fmtQty(Math.abs(outgoing.amount))} ${outgoing.symbol} → ${fmtQty(Math.abs(incoming.amount))} ${incoming.symbol}`;
  } else if (kind === 'adjustment') {
    const usd = labelled.reduce((sum, item) => sum + item.usd, 0);
    amount = `${signed(usd)} $${labelled[0]?.symbol ? ` · ${labelled[0].symbol}` : ''}`;
    signTone = usd >= 0 ? 'pos' : 'neg';
  } else {
    const primary = labelled[0];
    if (primary) {
      amount = `${fmtQty(Math.abs(primary.amount))} ${primary.symbol}`.trim();
    }
  }
  const usd = labelled.reduce((max, item) => Math.max(max, Math.abs(item.usd)), 0);
  if (kind === 'deposit') signTone = 'pos';
  if (kind === 'withdraw') signTone = 'neg';
  const tone: JournalOp['tone'] =
    kind === 'deposit'
      ? 'mint'
      : kind === 'withdraw'
        ? 'rose'
        : kind === 'adjustment'
          ? 'lav'
          : 'ice';
  const icon =
    kind === 'exchange'
      ? 'swap'
      : kind === 'deposit'
        ? 'arrowDown'
        : kind === 'withdraw'
          ? 'arrowUp'
          : 'sliders';
  return {
    id: transaction.id,
    kind,
    description,
    dateLabel: `${fmtDateLong(transaction.occurredAt)}, ${fmtClock(transaction.occurredAt)}`,
    occurredAt: transaction.occurredAt,
    walletName: '',
    comment: transaction.notes?.trim() ?? '',
    amount,
    usd,
    feeUsd: num(transaction.feesUsd),
    tone,
    icon,
    signTone,
    transaction,
  };
}

function SignalJournalDetailModal({
  op,
  assetMap,
  accountMap,
  onClose,
  onOpenOrder,
}: {
  op: JournalOp;
  assetMap: ReadonlyMap<string, Asset>;
  accountMap: ReadonlyMap<string, Account>;
  onClose: () => void;
  onOpenOrder: (groupId: string) => void;
}) {
  const kindLabel =
    op.kind === 'exchange'
      ? 'Обмен'
      : op.kind === 'deposit'
        ? 'Пополнение'
        : op.kind === 'withdraw'
          ? 'Вывод'
          : op.kind === 'adjustment'
            ? 'Корректировка'
            : op.description;
  const postings = op.transaction.postings;
  return (
    <div
      className="overlay"
      data-modal-overlay
      style={{ zIndex: 70 }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal size-800"
        role="dialog"
        aria-modal="true"
        aria-label={op.description || 'Проводка'}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose();
        }}
      >
        <div className="modal-head">
          <div className="m-head-main">
            <span className="fa-ic-square ice" style={{ width: 42, height: 42, borderRadius: 12 }}>
              <SignalIcon name={op.icon} size={18} />
            </span>
            <div className="m-head-text">
              <div className="modal-eyebrow">Trading · журнал</div>
              <h2 className="modal-title">{op.description || 'Операция журнала'}</h2>
              <div className="modal-sub">
                {op.dateLabel}
                {op.walletName ? ` · ${op.walletName}` : ''} · Проведено
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn modal-x" aria-label="Закрыть" onClick={onClose}>
            <SignalIcon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body pad">
          <div className="fa-modal-grid">
            <div className="fa-modal-main">
              <div className="fa-grid-4" style={{ gap: 9 }}>
                <div className="fa-kpi">
                  <small>Сумма</small>
                  <b style={{ fontSize: 16 }}>{op.amount}</b>
                </div>
                <div className="fa-kpi">
                  <small>Оценка</small>
                  <b>{fmt(op.usd)} $</b>
                </div>
                <div className="fa-kpi">
                  <small>Комиссия</small>
                  <b>{fmt(op.feeUsd)} $</b>
                </div>
                <div className="fa-kpi">
                  <small>Кошелёк</small>
                  <b style={{ fontSize: 15 }}>{op.walletName || '—'}</b>
                </div>
              </div>
              {postings.length > 0 ? (
                <div>
                  <div className="fa-small fa-strong" style={{ margin: '8px 0 4px' }}>
                    Проводки
                  </div>
                  <table className="fa-mini-table">
                    <thead>
                      <tr>
                        <th>Актив</th>
                        <th>Направление</th>
                        <th>Количество</th>
                        <th>Оценка USD</th>
                        <th>Кошелёк</th>
                        <th>Примечание</th>
                      </tr>
                    </thead>
                    <tbody>
                      {postings.map((posting) => {
                        const asset = assetMap.get(posting.assetId);
                        const account = accountMap.get(posting.accountId);
                        const amount = num(posting.amount);
                        return (
                          <tr key={posting.id}>
                            <td>{asset?.symbol ?? '—'}</td>
                            <td>{amount >= 0 ? 'Приход' : 'Списание'}</td>
                            <td>{fmtQty(Math.abs(amount))}</td>
                            <td>{fmt(Math.abs(num(posting.usdValue)))} $</td>
                            <td>{account?.name ?? '—'}</td>
                            <td>{op.comment}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="fa-inline-note">
                  <SignalIcon name="info" size={14} />
                  <span>Детализация проводок для этой записи не сохранена.</span>
                </div>
              )}
              {op.comment ? (
                <div className="fa-inline-note lav">
                  <SignalIcon name="info" size={14} />
                  <span>{op.comment}</span>
                </div>
              ) : null}
            </div>
            <aside className="fa-modal-side">
              <div>
                <div className="fa-small fa-muted">Тип</div>
                <b>
                  <span className="fa-badge neutral">{kindLabel}</span>
                </b>
              </div>
              <div>
                <div className="fa-small fa-muted">Баланс влияния</div>
                <b>{op.amount}</b>
              </div>
              {op.transaction.tradeGroupId ? (
                <button
                  type="button"
                  className="fa-btn"
                  onClick={() => onOpenOrder(op.transaction.tradeGroupId!)}
                >
                  Открыть карточку ордера
                </button>
              ) : null}
            </aside>
          </div>
        </div>
        <div className="modal-footer">
          <span className="fa-small fa-muted">Журнал крипто-проводок</span>
          <div className="m-foot-actions">
            <button type="button" className="fa-btn" onClick={onClose}>
              Закрыть
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SignalJournalPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<JournalKind>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'date_desc' | 'date_asc'>('date_desc');
  const [manualOpen, setManualOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [orderGroupId, setOrderGroupId] = useState<string | null>(null);

  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });
  const assets = useQuery({ queryKey: ['assets'], queryFn: fetchAssets });
  const transactions = useQuery({
    queryKey: ['journal', 'all'],
    queryFn: fetchAllTransactions,
    refetchInterval: 30_000,
  });

  const accountMap = useMemo(
    () => new Map<string, Account>((accounts.data?.accounts ?? []).map((item) => [item.id, item])),
    [accounts.data],
  );
  const assetMap = useMemo(
    () => new Map<string, Asset>((assets.data?.assets ?? []).map((item) => [item.id, item])),
    [assets.data],
  );

  const allOps = useMemo(() => {
    const list = transactions.data ?? [];
    return list
      .map((transaction) => {
        const op = describeOp(transaction, assetMap);
        const primaryPosting =
          transaction.postings.find((posting) => num(posting.amount) !== 0) ??
          transaction.postings[0];
        const account = primaryPosting ? accountMap.get(primaryPosting.accountId) : undefined;
        return {
          ...op,
          walletName: account?.name ?? '',
          occurredAtMs: new Date(transaction.occurredAt).getTime() || 0,
        };
      })
      .sort((left, right) => right.occurredAtMs - left.occurredAtMs);
  }, [accountMap, assetMap, transactions.data]);

  const counts = useMemo(() => {
    const exchanges = allOps.filter((op) => op.kind === 'exchange');
    const deposits = allOps.filter((op) => op.kind === 'deposit');
    const withdrawals = allOps.filter((op) => op.kind === 'withdraw');
    const adjustments = allOps.filter((op) => op.kind === 'adjustment');
    return {
      all: allOps.length,
      exchange: exchanges.length,
      deposit: deposits.length,
      withdraw: withdrawals.length,
      adjustment: adjustments.length,
      exchanges,
      deposits,
      withdrawals,
      depositTotal: deposits.reduce((sum, op) => sum + op.usd, 0),
      withdrawTotal: withdrawals.reduce((sum, op) => sum + op.usd, 0),
      totalFees: allOps.reduce((sum, op) => sum + op.feeUsd, 0),
    };
  }, [allOps]);

  const visibleOps = useMemo(() => {
    let list = allOps;
    if (filter !== 'all') list = list.filter((op) => op.kind === filter);
    const query = search.trim().toLowerCase();
    if (query) {
      list = list.filter((op) =>
        `${op.description} ${op.comment} ${op.walletName} ${op.amount}`
          .toLowerCase()
          .includes(query),
      );
    }
    return sort === 'date_asc' ? [...list].reverse() : list;
  }, [allOps, filter, search, sort]);

  const selectedOp = selectedId ? (allOps.find((op) => op.id === selectedId) ?? null) : null;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['journal'] });
    void queryClient.invalidateQueries({ queryKey: ['transactions'] });
    void queryClient.invalidateQueries({ queryKey: ['overview-transactions'] });
    void queryClient.invalidateQueries({ queryKey: ['portfolio-token-summaries'] });
    void queryClient.invalidateQueries({ queryKey: ['positions'] });
  };

  const filters: ReadonlyArray<{ id: JournalKind; label: string; count: number }> = [
    { id: 'all', label: 'Все', count: counts.all },
    { id: 'exchange', label: 'Обмен', count: counts.exchange },
    { id: 'deposit', label: 'Пополнение', count: counts.deposit },
    { id: 'withdraw', label: 'Вывод', count: counts.withdraw },
    { id: 'adjustment', label: 'Корректировка', count: counts.adjustment },
  ];

  return (
    <>
      <SignalPageFrame
        active="journal"
        title="Журнал"
        actions={
          <button type="button" className="fa-btn primary" onClick={() => setManualOpen(true)}>
            <SignalIcon name="plus" size={14} /> Новая операция
          </button>
        }
      >
        <div className="fa-summary-strip">
          <div className="fa-kpi">
            <small>Всего проводок</small>
            <b>{counts.all}</b>
            <span className="sub">
              {counts.exchanges.length}{' '}
              {pluralRu(counts.exchanges.length, 'обмен', 'обмена', 'обменов')} ·{' '}
              {counts.deposits.length}{' '}
              {pluralRu(counts.deposits.length, 'пополнение', 'пополнения', 'пополнений')}
            </span>
          </div>
          <div className="fa-kpi">
            <small>Пополнения</small>
            <b className="pos">+{fmt(counts.depositTotal)} $</b>
            <span className="sub">
              {counts.deposits.length}{' '}
              {pluralRu(counts.deposits.length, 'операция', 'операции', 'операций')} · по всем
              кошелькам
            </span>
          </div>
          <div className="fa-kpi">
            <small>Выводы</small>
            <b className="neg">−{fmt(counts.withdrawTotal)} $</b>
            <span className="sub">
              {counts.withdrawals.length}{' '}
              {pluralRu(counts.withdrawals.length, 'операция', 'операции', 'операций')} · по всем
              кошелькам
            </span>
          </div>
          <div className="fa-kpi">
            <small>Комиссии</small>
            <b>{fmt(counts.totalFees)} $</b>
            <span className="sub">сеть и обмен</span>
          </div>
        </div>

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
                <span className="c">{item.count}</span>
              </button>
            ))}
          </div>
          <span className="fa-spacer" />
          <SignalSearchInput
            value={search}
            onChange={setSearch}
            placeholder="Поиск по активу, кошельку, комментарию…"
            ariaLabel="Поиск по журналу"
          />
          <select
            className="fa-select"
            aria-label="Сортировка журнала"
            value={sort}
            onChange={(event) => setSort(event.target.value as 'date_desc' | 'date_asc')}
          >
            <option value="date_desc">Сначала новые</option>
            <option value="date_asc">Сначала старые</option>
          </select>
        </div>

        {transactions.isPending ? (
          <section className="fa-list">
            <SignalEmpty>Загрузка журнала…</SignalEmpty>
          </section>
        ) : transactions.isError ? (
          <section className="fa-list">
            <div className="fa-empty" role="alert">
              <b>Не удалось загрузить журнал</b>
              {toRussianError(transactions.error, 'Повторите позже')}{' '}
              <button
                type="button"
                className="text-link"
                onClick={() => void transactions.refetch()}
              >
                Повторить
              </button>
            </div>
          </section>
        ) : (
          <section className="fa-list">
            {visibleOps.length === 0 ? (
              <div className="fa-empty">
                <b>Проводок не найдено</b>
                Измените фильтр или поисковый запрос.
              </div>
            ) : (
              visibleOps.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  className="fa-list-row"
                  data-testid={`journal-row-${op.id}`}
                  onClick={() => setSelectedId(op.id)}
                  onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setSelectedId(op.id);
                    }
                  }}
                >
                  <span className={`fa-ic-square ${op.tone}`}>
                    <SignalIcon name={op.icon} size={15} />
                  </span>
                  <span className="fa-list-main">
                    <b>{op.description}</b>
                    <small>
                      {op.dateLabel}
                      {op.walletName ? ` · ${op.walletName}` : ''}
                      {op.comment ? ` · ${op.comment}` : ''}
                    </small>
                  </span>
                  <span className="fa-list-val">
                    <b className={op.signTone}>{op.amount}</b>
                    <small>
                      {op.feeUsd ? `комиссия ${fmt(op.feeUsd)} $` : 'без комиссии'} · проведено
                    </small>
                  </span>
                  <span className="fa-list-val fa-hide-md">
                    <small>{fmt(op.usd)} $</small>
                  </span>
                </button>
              ))
            )}
          </section>
        )}
      </SignalPageFrame>

      {selectedOp ? (
        <SignalJournalDetailModal
          op={selectedOp}
          assetMap={assetMap}
          accountMap={accountMap}
          onClose={() => setSelectedId(null)}
          onOpenOrder={(groupId) => {
            setSelectedId(null);
            setOrderGroupId(groupId);
          }}
        />
      ) : null}

      {orderGroupId ? (
        <TradeGroupDrawer
          groupId={orderGroupId}
          accounts={accountMap}
          onClose={() => setOrderGroupId(null)}
        />
      ) : null}

      <ManualOperationDialog
        open={manualOpen}
        initialMode="exchange"
        onClose={() => setManualOpen(false)}
        onSaved={invalidate}
      />
    </>
  );
}
