import { fetchAccounts, fetchAssets, fetchTransactions } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatTokenAmount } from '@/lib/format';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Decimal } from 'decimal.js';
import { useMemo, useState } from 'react';
import type { Account, Asset, Transaction } from '@nexter/contracts';
import { ManualOperationDialog } from '../operations/manual-operation-dialog';
import { fmt, fmtDateTimeShort, num, signed, SignalIcon } from './signal-trading-ui';
import {
  buildRecentOperationRows,
  type RecentOperationRow,
} from './trading-overview-command-model';

/** White capital card of the Signal Overview top row (mock 1:1). */
export function SignalOverviewCapitalCard({
  summary,
  updatedAt,
}: {
  summary: {
    capital: string;
    deposits: string;
    total: string;
    totalNumber?: number;
    daily: string;
    pnlPercent?: number;
    capitalDiff?: string | null;
  };
  updatedAt: string | null;
}) {
  const capital = num(summary.capital);
  const deposits = num(summary.deposits);
  const capitalPnl = deposits > 0 ? capital - deposits : num(summary.total);
  const roiPct = deposits > 0 ? (capitalPnl / deposits) * 100 : null;
  const dayPnl = num(summary.daily);
  const now = new Date();
  const clock = updatedAt
    ? (fmtDateTimeShort(updatedAt).split(', ')[1] ?? '')
    : now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  return (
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
        <span className="muted">обновлено в {clock}</span>
      </div>
    </div>
  );
}

function operationIcon(kind: RecentOperationRow['kind'] | string): string {
  if (kind === 'deposit' || kind === 'buy' || kind === 'income') return 'arrowDown';
  if (kind === 'withdrawal' || kind === 'sell') return 'arrowUp';
  if (kind === 'adjustment') return 'sliders';
  return 'swap';
}

function operationAmount(transaction: Transaction, assets: ReadonlyMap<string, Asset>): string {
  const postings = transaction.postings.filter((posting) => num(posting.amount) !== 0);
  const labelled = postings.map((posting) => {
    const asset = assets.get(posting.assetId);
    const symbol = asset?.symbol ?? '';
    return {
      symbol,
      amount: num(posting.amount),
      usd: num(posting.usdValue),
    };
  });
  if (transaction.subtype === 'swap') {
    if (labelled.length >= 2) {
      const outgoing = labelled.find((item) => item.amount < 0) ?? labelled[0]!;
      const incoming =
        labelled.find((item) => item.amount > 0 && item !== outgoing) ??
        labelled.find((item) => item !== outgoing) ??
        labelled[1]!;
      return `${formatTokenAmount(String(Math.abs(outgoing.amount)))} ${outgoing.symbol} → ${formatTokenAmount(String(Math.abs(incoming.amount)))} ${incoming.symbol}`;
    }
  }
  if (transaction.type === 'adjustment') {
    const usd = labelled.reduce((sum, item) => sum + item.usd, 0);
    return `${signed(usd)} $`;
  }
  const primary = labelled[0];
  if (primary) return `${formatTokenAmount(String(primary.amount))} ${primary.symbol}`;
  return '—';
}

/** Recent journal postings panel shown at the bottom of the Signal Overview (mock 1:1). */
export function SignalJournalOperationsCard() {
  const queryClient = useQueryClient();
  const [manualOpen, setManualOpen] = useState(false);
  const transactions = useQuery({
    queryKey: ['overview-transactions'],
    queryFn: () => fetchTransactions({ limit: 30 }),
    staleTime: 30_000,
  });
  const assets = useQuery({ queryKey: ['assets'], queryFn: fetchAssets, staleTime: 60_000 });
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts, staleTime: 60_000 });

  const assetMap = useMemo(
    () => new Map<string, Asset>((assets.data?.assets ?? []).map((a) => [a.id, a])),
    [assets.data],
  );
  const accountMap = useMemo(
    () =>
      new Map<string, Pick<Account, 'id' | 'name'>>(
        (accounts.data?.accounts ?? []).map((a) => [a.id, a]),
      ),
    [accounts.data],
  );

  const rows = useMemo(() => {
    const list = transactions.data?.transactions ?? [];
    const built = buildRecentOperationRows(list, assetMap, accountMap);
    const byId = new Map(built.map((row) => [row.id, row]));
    return [...list]
      .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))
      .slice(0, 5)
      .map((transaction) => {
        const row = byId.get(transaction.id);
        const primaryAccount =
          transaction.postings
            .map((posting) => accountMap.get(posting.accountId))
            .find((account) => account?.name)?.name ??
          row?.subtitle ??
          '';
        return {
          id: transaction.id,
          title: row?.title ?? 'Операция журнала',
          when: fmtDateTimeShort(transaction.occurredAt).replace(', ', ' · '),
          walletName: primaryAccount && primaryAccount !== '—' ? primaryAccount : '',
          comment: transaction.notes?.trim() ?? '',
          amount: operationAmount(transaction, assetMap),
          kind: transaction.type,
          tone: row?.tone ?? 'neutral',
          symbol: row?.symbol ?? '',
        };
      });
  }, [accountMap, assetMap, transactions.data]);

  const loading = transactions.isPending || assets.isPending || accounts.isPending;
  const error = transactions.isError
    ? toRussianError(transactions.error, 'Не удалось загрузить операции')
    : null;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['overview-transactions'] });
    void queryClient.invalidateQueries({ queryKey: ['transactions'] });
    void queryClient.invalidateQueries({ queryKey: ['journal'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-finance'] });
    void queryClient.invalidateQueries({ queryKey: ['positions'] });
    void queryClient.invalidateQueries({ queryKey: ['portfolio-token-summaries'] });
  };

  if (!loading && !error && rows.length === 0) {
    return (
      <>
        <ManualOperationDialog
          open={manualOpen}
          onClose={() => setManualOpen(false)}
          onSaved={invalidate}
        />
      </>
    );
  }

  return (
    <section className="panel journal-ops-panel">
      <div className="panel-head">
        <div>
          <h3>Операции журнала</h3>
          <div className="count">Последние проводки · {loading || error ? '…' : rows.length}</div>
        </div>
        <div className="fa-main-action-bar">
          <button type="button" className="fa-btn sm" onClick={() => setManualOpen(true)}>
            <SignalIcon name="plus" size={12} /> Новая операция
          </button>
          <Link className="fa-btn sm" to="/trading/journal">
            Весь журнал
          </Link>
        </div>
      </div>
      {loading ? (
        <div className="fa-small fa-muted" style={{ padding: '10px 2px' }}>
          Загрузка операций…
        </div>
      ) : error ? (
        <div className="fa-inline-note warn" role="alert">
          <SignalIcon name="info" size={14} />
          <span>
            {error}{' '}
            <button type="button" className="text-link" onClick={() => void transactions.refetch()}>
              Повторить
            </button>
          </span>
        </div>
      ) : (
        <div className="ops-list">
          {rows.map((row) => (
            <div key={row.id} className="op-row">
              <span className="op-ic transfer" aria-hidden="true">
                <SignalIcon name={operationIcon(row.kind)} size={14} />
              </span>
              <span className="op-main">
                <b>{row.title}</b>
                <small>
                  {row.when}
                  {row.walletName ? ` · ${row.walletName}` : ''}
                  {row.comment ? ` · ${row.comment}` : ''}
                </small>
              </span>
              <span className="op-val">{row.amount}</span>
            </div>
          ))}
        </div>
      )}
      {manualOpen ? (
        <ManualOperationDialog open onClose={() => setManualOpen(false)} onSaved={invalidate} />
      ) : null}
    </section>
  );
}

/** Sum current value of all open token summaries for the "Доля" column. */
export function positionsShareTotal(values: readonly string[]): Decimal {
  return values.reduce((total, value) => total.plus(new Decimal(value || '0')), new Decimal(0));
}
