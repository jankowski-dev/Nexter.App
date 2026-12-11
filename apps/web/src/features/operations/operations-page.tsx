import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { TokenIcon } from '@/components/token-icon';
import { fetchAccounts, fetchAssets, fetchTradeGroups, fetchTransactions } from '@/lib/api';
import { useStudioDesign } from '@/lib/design';
import { toRussianError } from '@/lib/error-messages';
import {
  formatDate,
  formatDateTime,
  formatPct,
  formatSignedUsd,
  formatTokenAmount,
  formatTokenAmountCompact,
  formatUsd,
  pnlTone,
} from '@/lib/format';
import { filterBySearch } from '@/lib/search';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useCallback, useState, type ReactNode } from 'react';
import type { TradeGroupSummary, Transaction } from '@nexter/contracts';
import { cn } from '@/lib/utils';
import { ManualOperationDialog } from './manual-operation-dialog';
import { TradeGroupDrawer } from './trade-group-drawer';
import { TransactionDrawer } from './transaction-drawer';

type OperationTab = 'trade' | 'deposit' | 'swap' | 'withdrawal';

const operationTabs: ReadonlyArray<{ value: OperationTab; label: string }> = [
  { value: 'trade', label: 'Сделка' },
  { value: 'deposit', label: 'Пополнение' },
  { value: 'swap', label: 'Обмен' },
  { value: 'withdrawal', label: 'Вывод' },
];

const typeLabels: Record<string, string> = {
  trade: 'Сделка',
  transfer: 'Перевод',
  deposit: 'Пополнение',
  withdrawal: 'Вывод',
  fee: 'Сбор',
  income: 'Доход',
  adjustment: 'Корректировка',
};

const subtypeLabels: Record<string, string> = {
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

const tradeStatusLabels: Record<string, string> = {
  open: 'Открыта',
  partial: 'Частично',
  closed: 'Закрыта',
  reserve: 'Резерв',
  for_sale: 'В продажу',
};

function OperationTypeTabs({
  value,
  onChange,
}: {
  value: OperationTab;
  onChange: (value: OperationTab) => void;
}) {
  const studio = useStudioDesign();
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Тип операций">
      {operationTabs.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'inline-flex h-9 items-center rounded-full border px-3 text-sm transition',
              active
                ? studio
                  ? 'border-[#ddd3ff] bg-[#f1edff] font-medium text-[#5b21b6]'
                  : 'border-emerald-200 bg-emerald-50 font-medium text-emerald-800'
                : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900',
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

function TradeOperationCard({ group, onOpen }: { group: TradeGroupSummary; onOpen: () => void }) {
  const closed = group.status === 'closed' || Boolean(group.closedAt);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Открыть сделку ${group.asset.symbol}`}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
      className="cursor-pointer rounded-xl border border-zinc-200 px-3.5 py-3 transition-colors hover:border-sky-300 hover:bg-sky-50/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex min-w-[200px] flex-1 items-center gap-3">
          <TokenIcon
            logoUrl={group.asset.logoUrl}
            symbol={group.asset.symbol}
            className="h-10 w-10 shrink-0 text-[10px]"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-semibold text-zinc-900">{group.asset.symbol}</span>
              <span className="text-[11px] text-zinc-500">{group.asset.name}</span>
              <Badge tone={closed ? 'neutral' : 'info'}>
                {tradeStatusLabels[group.status] ?? group.status}
              </Badge>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-500">
              <span>Открыта {formatDate(group.openedAt)}</span>
              <span>{group.closedAt ? `Закрыта ${formatDate(group.closedAt)}` : 'В работе'}</span>
            </div>
          </div>
        </div>

        <div className="w-[110px] shrink-0 text-right">
          <div className="text-[10px] text-zinc-500">P&L</div>
          <div className={`mt-0.5 font-mono text-lg font-semibold ${pnlTone(group.totalPnlUsd)}`}>
            {group.totalPnlUsd ? formatSignedUsd(group.totalPnlUsd) : '—'}
          </div>
          {group.returnPct ? (
            <div className={`text-[10px] ${pnlTone(group.returnPct)}`}>
              {formatPct(group.returnPct)}
            </div>
          ) : null}
        </div>

        <div className="w-[145px] shrink-0 text-right">
          <div className="text-[10px] text-zinc-500">Изначально токенов</div>
          <div className="mt-0.5 font-mono text-sm font-medium text-zinc-800">
            {formatTokenAmountCompact(group.initialAmount)} {group.asset.symbol}
          </div>
        </div>

        <div className="w-[110px] shrink-0 text-right">
          <div className="text-[10px] text-zinc-500">Инвестиции</div>
          <div className="mt-0.5 font-mono text-sm font-medium text-zinc-800">
            {formatUsd(group.buyUsd)}
          </div>
        </div>
      </div>
    </div>
  );
}

export function OperationsPage({
  embedded = false,
  sectionTabs,
}: {
  embedded?: boolean;
  sectionTabs?: ReactNode;
}) {
  const studio = useStudioDesign();
  const [tab, setTab] = useState<OperationTab>('trade');
  const [search, setSearch] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [tradeGroupId, setTradeGroupId] = useState<string | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const assets = useQuery({ queryKey: ['assets'], queryFn: fetchAssets });
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });

  const tradeGroups = useInfiniteQuery({
    queryKey: ['operations-trades', search],
    queryFn: ({ pageParam }) =>
      fetchTradeGroups({
        limit: 50,
        cursor: pageParam ?? undefined,
        search: search || undefined,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : undefined),
    enabled: tab === 'trade',
    refetchInterval: tab === 'trade' ? 30_000 : false,
  });

  const transactions = useInfiniteQuery({
    queryKey: ['operations', tab],
    queryFn: ({ pageParam }) =>
      fetchTransactions({
        limit: 50,
        cursor: pageParam ?? undefined,
        ...(tab === 'deposit' ? { type: 'deposit' as const } : {}),
        ...(tab === 'withdrawal' ? { type: 'withdrawal' as const } : {}),
        ...(tab === 'swap' ? { subtype: 'swap' as const } : {}),
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : undefined),
    enabled: tab !== 'trade',
    refetchInterval: tab === 'trade' ? false : 30_000,
  });

  const assetById = new Map((assets.data?.assets ?? []).map((asset) => [asset.id, asset]));
  const accountById = new Map(
    (accounts.data?.accounts ?? []).map((account) => [account.id, account]),
  );
  const rows = transactions.data?.pages.flatMap((page) => page.transactions) ?? [];
  const visibleRows = filterBySearch(rows, search, (transaction) => {
    const tokens = transaction.postings.flatMap((posting) => {
      const asset = assetById.get(posting.assetId);
      return asset ? [asset.symbol, asset.name] : [];
    });
    const accountsForPostings = transaction.postings.flatMap((posting) => {
      const account = accountById.get(posting.accountId);
      return account ? [account.name] : [];
    });
    return [
      typeLabels[transaction.type] ?? transaction.type,
      subtypeLabels[transaction.subtype] ?? transaction.subtype,
      transaction.notes,
      ...tokens,
      ...accountsForPostings,
    ];
  });
  const tradeRows = tradeGroups.data?.pages.flatMap((page) => page.data) ?? [];
  const active = tab === 'trade' ? tradeGroups : transactions;
  const refreshOperations = useCallback(() => {
    if (tab === 'trade') void tradeGroups.refetch();
    else void transactions.refetch();
  }, [tab, tradeGroups, transactions]);

  return (
    <div className="space-y-4">
      <PageHeader title={embedded ? 'Trading' : 'Операции'} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0">{sectionTabs}</div>
        <div className="ml-auto">
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Введите запрос для поиска"
            aria-label="Поиск по операциям"
            className={
              studio
                ? 'h-9 w-full rounded-full border-zinc-200/70 bg-white px-5 shadow-sm sm:w-[320px] xl:w-[360px]'
                : 'h-9 w-full sm:w-[380px]'
            }
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <OperationTypeTabs value={tab} onChange={setTab} />
        <Button className="ml-auto" onClick={() => setManualOpen(true)}>
          Новая операция
        </Button>
      </div>

      {active.isPending ? <LoadingRows rows={8} /> : null}
      {active.isError ? (
        <ErrorState
          message={toRussianError(active.error, 'Не удалось загрузить операции')}
          onRetry={() => void active.refetch()}
        />
      ) : null}

      {!active.isPending && !active.isError ? (
        <Card>
          <CardTitle>{tab === 'trade' ? 'Сделки' : 'Журнал операций'}</CardTitle>

          {tab === 'trade' ? (
            tradeRows.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-600">
                {search ? 'Ничего не найдено.' : 'Сделок нет.'}
              </p>
            ) : (
              <div className="mt-4 space-y-2">
                {tradeRows.map((group) => (
                  <TradeOperationCard
                    key={group.id}
                    group={group}
                    onOpen={() => setTradeGroupId(group.id)}
                  />
                ))}
              </div>
            )
          ) : visibleRows.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-600">
              {rows.length === 0 ? 'Операций нет.' : 'Ничего не найдено.'}
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {visibleRows.map((transaction) => {
                const walletPostings = transaction.postings.filter(
                  (posting) =>
                    posting.amount !== '0' && accountById.get(posting.accountId)?.type === 'wallet',
                );
                const displayPostings =
                  walletPostings.length > 0
                    ? walletPostings
                    : transaction.postings.filter((posting) => posting.amount !== '0');
                const postings = displayPostings.slice(0, 3).map((posting) => {
                  const asset = assetById.get(posting.assetId);
                  const symbol = asset?.symbol ?? 'актив';
                  return `${formatTokenAmount(posting.amount)} ${symbol}`;
                });
                const primaryPosting = displayPostings[0];
                const primaryAsset = primaryPosting ? assetById.get(primaryPosting.assetId) : null;
                const primaryLabel =
                  transaction.subtype === 'swap'
                    ? 'Обмен'
                    : (typeLabels[transaction.type] ?? transaction.type);
                const secondaryLabel = subtypeLabels[transaction.subtype] ?? transaction.subtype;
                const showSecondary = primaryLabel !== secondaryLabel;
                const fees = Number(transaction.feesUsd);

                return (
                  <div
                    key={transaction.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedTransaction(transaction)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedTransaction(transaction);
                      }
                    }}
                    className="cursor-pointer rounded-xl border border-zinc-200 px-3 py-2 transition-colors hover:border-sky-300 hover:bg-sky-50/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <TokenIcon
                        logoUrl={primaryAsset?.logoUrl ?? null}
                        symbol={primaryAsset?.symbol ?? '—'}
                        className="h-8 w-8 text-[9px]"
                      />
                      <div className="flex min-w-[150px] flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-semibold text-zinc-900">{primaryLabel}</span>
                        {showSecondary ? (
                          <span className="text-[11px] text-zinc-500">{secondaryLabel}</span>
                        ) : null}
                        {transaction.source === 'notion' ? <Badge tone="info">Notion</Badge> : null}
                        <span className="text-[11px] text-zinc-500">
                          {formatDateTime(transaction.occurredAt)}
                        </span>
                        {transaction.notes ? (
                          <span className="max-w-[360px] truncate text-[11px] text-zinc-500">
                            · {transaction.notes}
                          </span>
                        ) : null}
                      </div>
                      <div className="ml-auto text-right">
                        <div className="font-mono text-[13px] font-medium tabular-nums text-zinc-800">
                          {postings.length > 0 ? postings.join(' · ') : '—'}
                        </div>
                        {fees > 0 ? (
                          <div className="mt-0.5 text-[10px] text-zinc-500">
                            Сборы {formatUsd(transaction.feesUsd)}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {active.hasNextPage ? (
            <div className="mt-4 flex justify-center">
              <Button
                variant="secondary"
                onClick={() => void active.fetchNextPage()}
                disabled={active.isFetchingNextPage}
              >
                {active.isFetchingNextPage ? 'Загружаю…' : 'Загрузить ещё'}
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {tradeGroupId ? (
        <TradeGroupDrawer
          groupId={tradeGroupId}
          accounts={accountById}
          assets={assetById}
          onClose={() => setTradeGroupId(null)}
        />
      ) : null}

      {selectedTransaction ? (
        <TransactionDrawer
          transaction={selectedTransaction}
          accounts={accountById}
          assets={assetById}
          onClose={() => setSelectedTransaction(null)}
          onOpenTrade={(groupId) => {
            setSelectedTransaction(null);
            setTradeGroupId(groupId);
          }}
        />
      ) : null}

      <ManualOperationDialog
        open={manualOpen}
        initialMode="exchange"
        onClose={() => setManualOpen(false)}
        onSaved={refreshOperations}
      />
    </div>
  );
}
