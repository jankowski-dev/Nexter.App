import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { SortIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { OmIcon, type OmIconName } from '@/components/ui/om-icons';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { TokenIcon } from '@/components/token-icon';
import { fetchAccounts, fetchAssets, fetchTransactions } from '@/lib/api';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { useUi2Scope } from '@/lib/ui-v2';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime, formatTokenAmount, formatUsd } from '@/lib/format';
import { filterBySearch } from '@/lib/search';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useMemo, useState, type ReactNode } from 'react';
import type { Transaction, TransactionsListQuery } from '@nexter/contracts';
import { TradeGroupDrawer } from '../operations/trade-group-drawer';
import { ManualOperationDialog } from '../operations/manual-operation-dialog';
import { JournalEntryDrawer } from './journal-entry-drawer';
import { TradingSectionLayout } from '../trading/trading-section-layout';
import { WorkspaceMenu } from '../workspace/workspace-menu';

export type JournalTab = 'swap' | 'deposit' | 'buy' | 'withdrawal';
export type JournalSort = 'date' | 'amount';

export const journalTabs: ReadonlyArray<{ value: JournalTab; label: string }> = [
  { value: 'swap', label: 'Обмен' },
  { value: 'deposit', label: 'Пополнение' },
  { value: 'buy', label: 'Ввод' },
  { value: 'withdrawal', label: 'Вывод' },
];

export const journalSortOptions: ReadonlyArray<{ value: JournalSort; label: string }> = [
  { value: 'date', label: 'По дате' },
  { value: 'amount', label: 'По сумме' },
];

const journalTabIcons: Record<JournalTab, OmIconName> = {
  swap: 'swap-h',
  deposit: 'deposit',
  buy: 'arrow-down',
  withdrawal: 'withdraw',
};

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

function journalQueryForTab(tab: JournalTab): Partial<TransactionsListQuery> {
  if (tab === 'swap') return { subtype: 'swap' };
  if (tab === 'deposit') return { type: 'deposit' };
  if (tab === 'buy') return { type: 'trade', subtype: 'buy' };
  return { type: 'withdrawal' };
}

export async function fetchAllJournalTransactions(tab: JournalTab): Promise<Transaction[]> {
  const filters = journalQueryForTab(tab);
  const all: Transaction[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 50; page += 1) {
    const response = await fetchTransactions({
      limit: 100,
      cursor,
      ...filters,
    });
    all.push(...response.transactions);
    if (!response.page.hasMore || !response.page.nextCursor) break;
    cursor = response.page.nextCursor;
  }
  return all;
}

/** Operation size in USD: the largest absolute posting value (trade/deposit/withdrawal leg). */
export function transactionAmountUsd(transaction: Transaction): Decimal {
  let value = new Decimal(0);
  for (const posting of transaction.postings) {
    const usd = new Decimal(posting.usdValue ?? '0').abs();
    if (usd.gt(value)) value = usd;
  }
  return value;
}

export function sortJournalTransactions(
  transactions: readonly Transaction[],
  sort: JournalSort,
): Transaction[] {
  return [...transactions].sort((left, right) => {
    const byDate =
      right.occurredAt.localeCompare(left.occurredAt) || right.id.localeCompare(left.id);
    if (sort === 'amount') {
      const byAmount = transactionAmountUsd(right).comparedTo(transactionAmountUsd(left));
      if (byAmount !== 0) return byAmount;
    }
    return byDate;
  });
}

export function JournalPage({
  embedded = true,
  sectionTabs,
}: {
  embedded?: boolean;
  sectionTabs?: ReactNode;
}) {
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  const ui2 = useUi2Scope();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<JournalTab>('swap');
  const [sort, setSort] = useState<JournalSort>('date');
  const [search, setSearch] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [orderGroupId, setOrderGroupId] = useState<string | null>(null);

  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });
  const assets = useQuery({ queryKey: ['assets'], queryFn: fetchAssets });
  const transactions = useQuery({
    queryKey: ['journal', tab],
    queryFn: () => fetchAllJournalTransactions(tab),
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
  const rows = useMemo(() => transactions.data ?? [], [transactions.data]);
  const visibleRows = useMemo(() => {
    const searched = filterBySearch(rows, search, (transaction) => {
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
    return sortJournalTransactions(searched, sort);
  }, [rows, search, sort, accountById, assetById]);

  const invalidate = () => {
    void transactions.refetch();
  };

  const headerActions = (
    <>
      <WorkspaceMenu
        label="Сортировка"
        icon={<SortIcon />}
        value={sort}
        options={journalSortOptions}
        onChange={setSort}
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
  );

  const tabActions = (
    <Button className="ml-auto" onClick={() => setManualOpen(true)}>
      Новая операция
    </Button>
  );

  const filterTabs = (
    <FilterTabs
      value={tab}
      onChange={setTab}
      ariaLabel="Фильтр журнала"
      options={journalTabs.map((item) => ({
        ...item,
        icon: <OmIcon name={journalTabIcons[item.value]} className="h-4 w-4" />,
        testId: `journal-tab-${item.value}`,
        onIntent: () => {
          void queryClient.prefetchQuery({
            queryKey: ['journal', item.value],
            queryFn: () => fetchAllJournalTransactions(item.value),
            staleTime: 30_000,
          });
        },
      }))}
    />
  );

  const content = (
    <>
      {transactions.isPending ? <LoadingRows rows={8} /> : null}
      {transactions.isError ? (
        <ErrorState
          message={toRussianError(transactions.error, 'Не удалось загрузить журнал')}
          onRetry={() => void transactions.refetch()}
        />
      ) : null}

      {!transactions.isPending && !transactions.isError ? (
        <Card className={signal ? 'st-panel st-journal-panel' : undefined}>
          {signal ? (
            <div className="st-panel-head">
              <div className="min-w-0">
                <h2 className="st-section-title">
                  {journalTabs.find((item) => item.value === tab)?.label ?? 'Журнал'}
                </h2>
                <div className="st-section-sub">
                  Проводки · {visibleRows.length}
                  {search ? ' · найдено по запросу' : ''}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>
                {journalTabs.find((item) => item.value === tab)?.label ?? 'Журнал'}
              </CardTitle>
              <span className="text-xs text-zinc-500">{visibleRows.length}</span>
            </div>
          )}
          {visibleRows.length === 0 ? (
            signal ? (
              <div className="st-empty">
                <span className="st-empty-icon" aria-hidden="true">
                  <OmIcon name="swap-h" className="h-5 w-5" />
                </span>
                <b>{rows.length === 0 ? 'Операций нет.' : 'Ничего не найдено.'}</b>
                <span>
                  {rows.length === 0
                    ? 'Нажмите «Новая операция», чтобы добавить первую проводку.'
                    : 'Измените поисковый запрос или выберите другую вкладку.'}
                </span>
              </div>
            ) : (
              <p className="mt-4 text-sm text-zinc-600">
                {rows.length === 0 ? 'Операций нет.' : 'Ничего не найдено.'}
              </p>
            )
          ) : (
            <div className={signal ? 'st-journal-list' : 'mt-4 space-y-2'}>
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
                    className={`ui2-journal-row cursor-pointer rounded-xl border border-zinc-200 px-3 py-2 transition-colors hover:border-sky-300 hover:bg-sky-50/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40${
                      signal ? ' st-journal-row' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <TokenIcon
                        logoUrl={primaryAsset?.logoUrl ?? null}
                        symbol={primaryAsset?.symbol ?? '—'}
                        className={
                          signal ? 'st-journal-icon h-9 w-9 text-[10px]' : 'h-8 w-8 text-[9px]'
                        }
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
        </Card>
      ) : null}
    </>
  );

  return (
    <>
      {ui2 && embedded ? (
        <TradingSectionLayout
          pageTitle="Журнал"
          sectionTabs={sectionTabs}
          headerActions={headerActions}
          tabActions={tabActions}
          filters={filterTabs}
        >
          {content}
        </TradingSectionLayout>
      ) : (
        <div className="space-y-4">
          <PageHeader title={embedded ? 'Trading' : 'Журнал'} actions={headerActions} />
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0">{sectionTabs}</div>
            {tabActions}
          </div>
          {filterTabs}
          {content}
        </div>
      )}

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
    </>
  );
}
