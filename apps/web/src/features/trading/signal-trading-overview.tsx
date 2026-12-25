import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { OmIcon } from '@/components/ui/om-icons';
import { fetchAccounts, fetchAssets, fetchTransactions } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime, formatPct, formatSignedUsd, formatUsd } from '@/lib/format';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Decimal } from 'decimal.js';
import { useMemo, useState } from 'react';
import type { Account, Asset } from '@nexter/contracts';
import { ManualOperationDialog } from '../operations/manual-operation-dialog';
import {
  buildRecentOperationRows,
  type CommandPortfolioSummary,
  type RecentOperationRow,
} from './trading-overview-command-model';
import './signal-trading.css';

const amountFormatter = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const clockFormatter = new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit',
  minute: '2-digit',
});

function formatAmount(value: string): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return amountFormatter.format(number);
}

function formatClock(iso: string | null | undefined, fallback: Date): string {
  const date = iso ? new Date(iso) : fallback;
  if (Number.isNaN(date.getTime())) return clockFormatter.format(fallback);
  return clockFormatter.format(date);
}

function toneClass(value: string | number | null | undefined): string | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number) || number === 0) return undefined;
  return number > 0 ? 'st-pos' : 'st-neg';
}

/** White capital card of the Signal Overview top row. */
export function SignalOverviewCapitalCard({
  summary,
  updatedAt,
}: {
  summary: CommandPortfolioSummary;
  updatedAt: string | null;
}) {
  const now = new Date();
  const clock = formatClock(updatedAt, now);
  const pctTone =
    summary.totalNumber > 0 ? 'st-pos' : summary.totalNumber < 0 ? 'st-neg' : undefined;
  return (
    <Card className="toc-summary-card st-card st-cap-card">
      <div className="st-cap-label">Капитал портфеля</div>
      <div className="st-cap-value" aria-label={`Капитал портфеля ${formatUsd(summary.capital)}`}>
        {formatAmount(summary.capital)} <small>$</small>
      </div>
      <div className="st-cap-meta">
        <span className={pctTone}>
          <b>{formatSignedUsd(summary.total)}</b>
        </span>
        <span>{formatPct(summary.pnlPercent.toFixed(2))} к пополнению</span>
        <span className="st-dot" aria-hidden="true">
          ·
        </span>
        <span>
          PL за сегодня <b className={toneClass(summary.daily)}>{formatSignedUsd(summary.daily)}</b>
        </span>
        <span className="st-dot" aria-hidden="true">
          ·
        </span>
        <span>обновлено в {clock}</span>
      </div>
      <div className="st-cap-foot">
        <span>
          Свободные стейблы <b>{formatUsd(summary.cashUsd)}</b>
        </span>
        <span>
          Пополнено <b>{formatUsd(summary.deposits)}</b>
        </span>
      </div>
    </Card>
  );
}

function operationIconClass(row: RecentOperationRow): string {
  if (row.tone === 'positive') return 'is-pos';
  if (row.tone === 'negative') return 'is-neg';
  return '';
}

function operationIconName(
  row: RecentOperationRow,
): 'deposit' | 'withdraw' | 'swap-h' | 'coins' | 'scale' {
  if (row.kind === 'deposit') return 'deposit';
  if (row.kind === 'withdrawal') return 'withdraw';
  if (row.kind === 'buy' || row.kind === 'sell') return 'coins';
  if (row.kind === 'adjustment') return 'scale';
  return 'swap-h';
}

/** Recent journal postings panel shown at the bottom of the Signal Overview. */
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

  const rows = useMemo(() => {
    const list = transactions.data?.transactions ?? [];
    const assetMap = new Map<string, Asset>((assets.data?.assets ?? []).map((a) => [a.id, a]));
    const accountMap = new Map<string, Pick<Account, 'id' | 'name'>>(
      (accounts.data?.accounts ?? []).map((a) => [a.id, a]),
    );
    return buildRecentOperationRows(list, assetMap, accountMap).sort((left, right) =>
      right.occurredAt.localeCompare(left.occurredAt),
    );
  }, [accounts.data, assets.data, transactions.data]);

  const loading = transactions.isPending || assets.isPending || accounts.isPending;
  const error = transactions.isError
    ? toRussianError(transactions.error, 'Не удалось загрузить операции')
    : null;
  const shown = rows.slice(0, 5);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['overview-transactions'] });
    void queryClient.invalidateQueries({ queryKey: ['transactions'] });
    void queryClient.invalidateQueries({ queryKey: ['journal'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-finance'] });
    void queryClient.invalidateQueries({ queryKey: ['positions'] });
    void queryClient.invalidateQueries({ queryKey: ['portfolio-token-summaries'] });
  };

  let body;
  if (loading) {
    body = (
      <div aria-label="Загрузка операций">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="mb-2 h-10 animate-pulse rounded-xl"
            style={{ background: 'var(--nx-surface-3)' }}
          />
        ))}
      </div>
    );
  } else if (error) {
    body = (
      <div className="st-ops-state" role="alert">
        <div>{error}</div>
        <Button
          variant="secondary"
          className="mt-2 h-8 px-3 text-xs"
          onClick={() => void transactions.refetch()}
        >
          Повторить
        </Button>
      </div>
    );
  } else if (shown.length === 0) {
    body = <div className="st-ops-state">Операций пока нет — новая операция появится здесь.</div>;
  } else {
    body = (
      <div className="st-ops-list">
        {shown.map((row) => (
          <div key={row.id} className="st-op-row">
            <span
              className={['st-op-icon', operationIconClass(row)].filter(Boolean).join(' ')}
              aria-hidden="true"
            >
              <OmIcon name={operationIconName(row)} className="h-4 w-4" />
            </span>
            <div className="st-op-main">
              <span className="st-op-title">{row.title}</span>
              <span className="st-op-sub">
                {formatDateTime(row.occurredAt)}
                {row.subtitle && row.subtitle !== '—' ? ` · ${row.subtitle}` : ''}
              </span>
            </div>
            <span
              className={[
                'st-op-amount',
                row.tone === 'positive' ? 'is-pos' : row.tone === 'negative' ? 'is-neg' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {row.tone === 'neutral' ? formatUsd(row.signedUsd) : formatSignedUsd(row.signedUsd)}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <Card className="toc-card st-card st-ops-card">
      <div className="st-section-head">
        <div>
          <h2 className="st-section-title">Операции журнала</h2>
          <div className="st-section-sub">
            Последние проводки{!loading && !error ? ` · ${rows.length}` : ''}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="secondary"
            className="h-8 px-3 text-xs"
            onClick={() => setManualOpen(true)}
          >
            <span className="inline-flex items-center gap-1.5">
              <OmIcon name="deposit" className="h-3.5 w-3.5" />
              Новая операция
            </span>
          </Button>
          <Button variant="ghost" className="h-8 px-3 text-xs" asChild>
            <Link to="/trading/journal">Весь журнал</Link>
          </Button>
        </div>
      </div>
      {body}
      {manualOpen ? (
        <ManualOperationDialog open onClose={() => setManualOpen(false)} onSaved={invalidate} />
      ) : null}
    </Card>
  );
}

/** Sum current value of all open token summaries for the "Доля" column. */
export function positionsShareTotal(values: readonly string[]): Decimal {
  return values.reduce((total, value) => total.plus(new Decimal(value || '0')), new Decimal(0));
}
