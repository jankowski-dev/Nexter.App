import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { TokenIcon } from '@/components/token-icon';
import { FilterIcon } from '@/components/ui/icons';
import { fetchAccounts, fetchAssets, fetchTransactions } from '@/lib/api';
import { useStudioDesign } from '@/lib/design';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime, formatTokenAmount, formatUsd } from '@/lib/format';
import { filterBySearch } from '@/lib/search';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useMemo, useState, type ReactNode } from 'react';
import type { Transaction } from '@nexter/contracts';
import { TradeGroupDrawer } from '../operations/trade-group-drawer';
import { ManualOperationDialog } from '../operations/manual-operation-dialog';
import { JournalEntryDrawer } from './journal-entry-drawer';
import { WorkspaceMenu } from '../workspace/workspace-menu';

export type JournalTab = 'swap' | 'deposit' | 'withdrawal';

export const journalTabs: ReadonlyArray<{ value: JournalTab; label: string }> = [
  { value: 'swap', label: 'Обмен' },
  { value: 'deposit', label: 'Пополнение' },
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

export function JournalPage({
  embedded = true,
  sectionTabs,
}: {
  embedded?: boolean;
  sectionTabs?: ReactNode;
}) {
  const studio = useStudioDesign();
  const [tab, setTab] = useState<JournalTab>('swap');
  const [search, setSearch] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [orderGroupId, setOrderGroupId] = useState<string | null>(null);

  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });
  const assets = useQuery({ queryKey: ['assets'], queryFn: fetchAssets });
  const transactions = useInfiniteQuery({
    queryKey: ['journal', tab],
    queryFn: ({ pageParam }) =>
      fetchTransactions({
        limit: 50,
        cursor: pageParam ?? undefined,
        ...(tab === 'swap' ? { subtype: 'swap' as const } : { type: tab }),
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.page.hasMore ? last.page.nextCursor : undefined),
    refetchInterval: 30_000,
  });

  const accountById = useMemo(
    () => new Map((accounts.data?.accounts ?? []).map((account) => [account.id, account])),
    [accounts.data],
  );
  const assetById = useMemo(
    () => new Map((assets.data?.assets ?? []).map((asset) => [asset.id, asset])),
    [assets.data],
  );
  const rows = useMemo(
    () => transactions.data?.pages.flatMap((page) => page.transactions) ?? [],
    [transactions.data],
  );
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

  const invalidate = () => {
    void transactions.refetch();
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={embedded ? 'Trading' : 'Журнал'}
        actions={
          <>
            <WorkspaceMenu
              label="Фильтр"
              icon={<FilterIcon />}
              value={tab}
              options={journalTabs}
              onChange={setTab}
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Введите запрос для поиска"
              aria-label="Поиск по журналу"
              className={
                studio
                  ? 'h-9 w-full rounded-full border-zinc-200/70 bg-white px-5 shadow-sm sm:w-[320px] xl:w-[360px]'
                  : 'h-9 w-full sm:w-[380px]'
              }
            />
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0">{sectionTabs}</div>
        <Button className="ml-auto" onClick={() => setManualOpen(true)}>
          Новая операция
        </Button>
      </div>

      {transactions.isPending ? <LoadingRows rows={8} /> : null}
      {transactions.isError ? (
        <ErrorState
          message={toRussianError(transactions.error, 'Не удалось загрузить журнал')}
          onRetry={() => void transactions.refetch()}
        />
      ) : null}

      {!transactions.isPending && !transactions.isError ? (
        <Card>
          <CardTitle>{journalTabs.find((item) => item.value === tab)?.label ?? 'Журнал'}</CardTitle>
          {visibleRows.length === 0 ? (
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
                  return `${formatTokenAmount(posting.amount)} ${asset?.symbol ?? 'актив'}`;
                });
                const primaryPosting = displayPostings[0];
                const primaryAsset = primaryPosting
                  ? assetById.get(primaryPosting.assetId)
                  : undefined;
                const primaryLabel =
                  transaction.subtype === 'swap'
                    ? 'Обмен'
                    : (typeLabels[transaction.type] ?? transaction.type);
                const secondaryLabel = subtypeLabels[transaction.subtype] ?? transaction.subtype;
                const showSecondary = primaryLabel !== secondaryLabel;
                const fees = new Decimal(transaction.feesUsd);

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
                        {fees.gt(0) ? (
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

          {transactions.hasNextPage ? (
            <div className="mt-4 flex justify-center">
              <Button
                variant="secondary"
                onClick={() => void transactions.fetchNextPage()}
                disabled={transactions.isFetchingNextPage}
              >
                {transactions.isFetchingNextPage ? 'Загружаю…' : 'Загрузить ещё'}
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {selectedTransaction ? (
        <JournalEntryDrawer
          transaction={selectedTransaction}
          accounts={accountById}
          assets={assetById}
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
          accounts={accountById}
          onClose={() => setOrderGroupId(null)}
        />
      ) : null}

      <ManualOperationDialog
        open={manualOpen}
        initialMode="exchange"
        onClose={() => setManualOpen(false)}
        onSaved={invalidate}
      />
    </div>
  );
}
