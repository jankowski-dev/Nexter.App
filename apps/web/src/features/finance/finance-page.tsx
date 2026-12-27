import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Tabs } from '@/components/ui/tabs';
import { SearchIcon, SortIcon } from '@/components/ui/icons';
import { NavIcon } from '@/components/nav-icon';
import {
  fetchFinanceAccounts,
  fetchFinanceCategories,
  fetchFinanceDashboardAccounts,
  fetchFinanceFxRates,
  fetchFinanceJournal,
  updateFinanceAccount,
  updateFinanceCategory,
  updateFinanceDashboardAccounts,
} from '@/lib/api';
import { useConfirm } from '@/lib/confirm';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { useUi2Scope } from '@/lib/ui-v2';
import { toRussianError } from '@/lib/error-messages';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type {
  FinanceAccount,
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceCategoryKind,
  FinanceTransaction,
  FinanceTransfer,
} from '@nexter/contracts';
import { FinanceCreditDialog } from './finance-credit-dialog';
import { FinanceAccountDialog, FinanceCategoryDialog } from './finance-dialogs';
import { FinanceOperationDialog } from './finance-operation-dialog';
import type { FinanceOperationKind } from './finance-operation';
import { financeTabs, type FinanceTab } from './finance-tabs';
import { FinanceAccounts, type FinanceAccountsSection } from './finance-accounts';
import { FinanceJournal } from './finance-journal';
import { FinanceOverview } from './finance-overview';
import { FinanceStatistics } from './finance-statistics';
import type { FinanceJournalRow } from './finance-view-model';
import type { FinanceJournalSort } from './finance-view-model';
import { WorkspaceMenu } from '../workspace/workspace-menu';
import { FinanceIcon } from './finance-icons';
import { SignalFinanceAccountsPage, SignalFinanceCategoriesPage } from './signal-finance-accounts';
import { SignalFinanceAccountModal } from './signal-finance-account-modal';
import { SignalFinanceCategoryModal } from './signal-finance-category-modal';
import { SignalFinanceCreditModal } from './signal-finance-credit-modal';
import { SignalFinanceJournal } from './signal-finance-journal';
import { SignalFinanceOperationModal } from './signal-finance-operation-modal';
import { SignalFinanceOverview } from './signal-finance-overview';
import {
  SIGNAL_JOURNAL_QUERY_KEY,
  SignalTabs,
  sortSignalAccounts,
  type SignalChromeCounts,
  type SignalFinanceTabId,
} from './signal-finance-shared';
import { SignalFinanceStatistics } from './signal-finance-statistics';
import './finance.css';
import './signal-finance-extra.css';

const journalSortOptions: ReadonlyArray<{ value: FinanceJournalSort; label: string }> = [
  { value: 'date', label: 'По дате' },
  { value: 'amount', label: 'По сумме' },
];

const routeByTab: Record<
  FinanceTab,
  '/finance' | '/finance/journal' | '/finance/accounts' | '/finance/statistics'
> = {
  overview: '/finance',
  journal: '/finance/journal',
  accounts: '/finance/accounts',
  statistics: '/finance/statistics',
};

const signalTitles: Record<FinanceTab, string> = {
  overview: 'Обзор',
  journal: 'Журнал операций',
  accounts: 'Счета',
  statistics: 'Статистика',
};

export function FinanceAccountsRoute() {
  const search = useSearch({ strict: false }) as { section?: string };
  return (
    <FinancePage
      tab="accounts"
      initialAccountsSection={search.section === 'categories' ? 'categories' : 'accounts'}
    />
  );
}

export function FinancePage({
  tab,
  initialAccountsSection,
}: {
  tab: FinanceTab;
  initialAccountsSection?: FinanceAccountsSection;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  const ui2 = useUi2Scope();
  const [operationDialog, setOperationDialog] = useState<{
    kind?: FinanceOperationKind;
    transaction?: FinanceTransaction;
    transfer?: FinanceTransfer;
  } | null>(null);
  const [accountDialog, setAccountDialog] = useState<{ account?: FinanceAccount } | null>(null);
  const [creditDialogOpen, setCreditDialogOpen] = useState(false);
  const [categoryDialog, setCategoryDialog] = useState<{
    category?: FinanceCategory;
    kind?: FinanceCategoryKind;
  } | null>(null);
  const [accountsSection, setAccountsSection] = useState<FinanceAccountsSection>(
    initialAccountsSection ?? 'accounts',
  );
  const [journalSearch, setJournalSearch] = useState('');
  const [journalSort, setJournalSort] = useState<FinanceJournalSort>('date');

  useEffect(() => {
    if (initialAccountsSection) setAccountsSection(initialAccountsSection);
  }, [initialAccountsSection]);

  const accounts = useQuery({ queryKey: ['finance-accounts'], queryFn: fetchFinanceAccounts });
  const categories = useQuery({
    queryKey: ['finance-categories'],
    queryFn: fetchFinanceCategories,
  });
  const fxRates = useQuery({ queryKey: ['finance-fx-rates'], queryFn: fetchFinanceFxRates });
  const dashboardAccounts = useQuery({
    queryKey: ['finance-dashboard-accounts'],
    queryFn: fetchFinanceDashboardAccounts,
  });
  const signalJournal = useQuery({
    queryKey: SIGNAL_JOURNAL_QUERY_KEY,
    queryFn: () => fetchFinanceJournal({ includeArchived: true, limit: 500 }),
    enabled: signal,
  });

  const accountRows = accounts.data?.accounts ?? [];
  const rateRows = fxRates.data?.rates ?? [];
  const categoryRows = categories.data?.categories ?? [];
  const dashboardAccountIds = dashboardAccounts.data?.accountIds ?? [];

  function invalidate(): void {
    for (const key of [
      'finance-summary',
      'finance-accounts',
      'finance-categories',
      'finance-journal',
      'finance-statistics',
      'finance-dashboard-accounts',
      'dashboard-finance',
    ]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  }

  const archiveAccount = useMutation({
    mutationFn: (account: FinanceAccount) =>
      updateFinanceAccount(account.id, { archived: !account.archivedAt }),
    onSuccess: invalidate,
  });
  const archiveCategory = useMutation({
    mutationFn: (category: FinanceCategory) =>
      updateFinanceCategory(category.id, { archived: !category.archivedAt }),
    onSuccess: invalidate,
  });
  const toggleDashboardAccount = useMutation({
    mutationFn: (accountIds: string[]) => updateFinanceDashboardAccounts({ accountIds }),
    onSuccess: (data) => {
      queryClient.setQueryData(['finance-dashboard-accounts'], data);
      void queryClient.invalidateQueries({ queryKey: ['dashboard-finance'] });
    },
  });
  const toggleIncludeAccount = useMutation({
    mutationFn: ({ account, included }: { account: FinanceAccount; included: boolean }) =>
      updateFinanceAccount(account.id, { includeInCapital: included }),
    onSuccess: invalidate,
  });

  function editRow(row: FinanceJournalRow): void {
    if (row.transaction) {
      setOperationDialog({ transaction: row.transaction });
    } else if (row.transfer) {
      setOperationDialog({ transfer: row.transfer });
    }
  }

  function openNew(kind: FinanceOperationKind): void {
    setOperationDialog({ kind });
  }

  function changeAccountsSection(next: FinanceAccountsSection): void {
    setAccountsSection(next);
    if (tab === 'accounts') {
      void navigate({
        to: '/finance/accounts',
        search: next === 'categories' ? { section: 'categories' } : {},
        replace: true,
      });
    }
  }

  async function handleArchiveAccount(account: FinanceAccountWithBalance): Promise<void> {
    if (account.archivedAt) {
      archiveAccount.mutate(account);
      return;
    }
    if (
      await confirm({
        title: 'Архивировать счёт?',
        description: `Счёт «${account.name}» перейдёт в архив. История сохранится.`,
        confirmLabel: 'В архив',
        variant: 'danger',
      })
    ) {
      archiveAccount.mutate(account);
    }
  }

  async function handleArchiveCategory(category: FinanceCategory): Promise<void> {
    if (category.archivedAt) {
      archiveCategory.mutate(category);
      return;
    }
    if (
      await confirm({
        title: 'Архивировать категорию?',
        description: `Категория «${category.name}» перейдёт в архив. Операции сохранятся.`,
        confirmLabel: 'В архив',
        variant: 'danger',
      })
    ) {
      archiveCategory.mutate(category);
    }
  }

  function handleToggleDashboard(account: FinanceAccountWithBalance, enabled: boolean): void {
    if (!dashboardAccounts.isSuccess) return;
    const next = enabled
      ? [...new Set([...dashboardAccountIds, account.id])]
      : dashboardAccountIds.filter((id) => id !== account.id);
    toggleDashboardAccount.mutate(next);
  }

  const tabOptions = financeTabs.map((item) => ({
    value: item.value,
    label: ui2 ? (
      item.label
    ) : (
      <span className="inline-flex items-center gap-1.5">
        <NavIcon name={item.icon} className="h-4 w-4" />
        {item.label}
      </span>
    ),
  }));
  const sectionTabs = ui2 ? (
    <Tabs
      value={tab}
      options={tabOptions}
      onChange={(next) => void navigate({ to: routeByTab[next] })}
      ariaLabel="Разделы финансов"
    />
  ) : (
    <SegmentedControl
      value={tab}
      options={tabOptions}
      onChange={(next) => void navigate({ to: routeByTab[next] })}
      ariaLabel="Разделы финансов"
      role="tablist"
      variant={studio ? 'underline' : 'default'}
    />
  );

  const corePending = accounts.isPending || categories.isPending;
  const coreError = accounts.error ?? categories.error;

  const journalSearchInput = (
    <Input
      type="search"
      value={journalSearch}
      onChange={(event) => setJournalSearch(event.target.value)}
      placeholder="Введите запрос для поиска"
      aria-label="Поиск по журналу"
      className={
        signal
          ? 'sf-search-input h-9 w-full sm:w-[320px]'
          : studio
            ? 'h-9 w-full rounded-full border-zinc-200/70 bg-white px-5 shadow-sm sm:w-[320px] xl:w-[360px]'
            : 'h-9 w-full sm:w-[380px]'
      }
    />
  );
  const journalSortMenu = (
    <WorkspaceMenu
      label="Сортировка"
      icon={<SortIcon />}
      value={journalSort}
      options={journalSortOptions}
      onChange={setJournalSort}
      className={signal ? 'sf-sort-menu' : undefined}
    />
  );

  function navigateSignalTab(next: SignalFinanceTabId): void {
    if (next === 'overview') {
      void navigate({ to: '/finance/overview' });
    } else if (next === 'journal') {
      void navigate({ to: '/finance/journal' });
    } else if (next === 'accounts') {
      void navigate({ to: '/finance/accounts' });
    } else if (next === 'categories') {
      void navigate({ to: '/finance/accounts', search: { section: 'categories' } });
    } else if (next === 'statistics') {
      void navigate({ to: '/finance/statistics' });
    }
  }

  if (signal) {
    const signalAccountRows = sortSignalAccounts(accountRows);
    const activeSignalTab: SignalFinanceTabId =
      tab === 'accounts' && accountsSection === 'categories' ? 'categories' : tab;
    const signalCounts: SignalChromeCounts = {
      journal:
        (signalJournal.data?.transactions.filter((item) => !item.archivedAt).length ?? 0) +
        (signalJournal.data?.transfers.filter((item) => !item.archivedAt).length ?? 0),
      accounts: accountRows.length,
      categories: categoryRows.filter((category) => category.kind !== 'transfer').length,
    };
    const signalTabs = (
      <SignalTabs active={activeSignalTab} counts={signalCounts} onNavigate={navigateSignalTab} />
    );
    return (
      <>
        {corePending ? (
          <div className="fa-page">
            <div className="fa-empty">Загрузка…</div>
          </div>
        ) : null}
        {!corePending && coreError ? (
          <div className="fa-page">
            <div className="fa-empty">
              <b>{toRussianError(coreError, 'Не удалось загрузить финансы')}</b>
              <button
                type="button"
                className="fa-btn sm"
                style={{ marginLeft: 8 }}
                onClick={() => {
                  void accounts.refetch();
                  void categories.refetch();
                }}
              >
                Повторить
              </button>
            </div>
          </div>
        ) : null}
        {!corePending && !coreError && tab === 'overview' ? (
          <SignalFinanceOverview
            tabs={signalTabs}
            accounts={signalAccountRows}
            categories={categoryRows}
            fxRates={rateRows}
            onNavigate={navigateSignalTab}
            onNewOperation={() => openNew('expense')}
            onNewAccount={() => setAccountDialog({})}
            onNewCredit={() => setCreditDialogOpen(true)}
            onEditCategory={(category) => setCategoryDialog({ category })}
            onEditRow={editRow}
          />
        ) : null}
        {!corePending && !coreError && tab === 'journal' ? (
          <SignalFinanceJournal
            tabs={signalTabs}
            accounts={signalAccountRows}
            categories={categoryRows}
            onNewOperation={() => openNew('expense')}
            onEdit={editRow}
          />
        ) : null}
        {!corePending && !coreError && tab === 'accounts' && accountsSection === 'categories' ? (
          <SignalFinanceCategoriesPage
            tabs={signalTabs}
            categories={categoryRows}
            onNewCategory={(kind) => setCategoryDialog({ kind })}
            onEditCategory={(category) => setCategoryDialog({ category })}
          />
        ) : null}
        {!corePending && !coreError && tab === 'accounts' && accountsSection !== 'categories' ? (
          <SignalFinanceAccountsPage
            tabs={signalTabs}
            accounts={signalAccountRows}
            fxRates={rateRows}
            dashboardAccountIds={dashboardAccountIds}
            dashboardReady={dashboardAccounts.isSuccess}
            onNewAccount={() => setAccountDialog({})}
            onEditAccount={(account) => setAccountDialog({ account })}
            onArchiveAccount={(account) => void handleArchiveAccount(account)}
            onNewCredit={() => setCreditDialogOpen(true)}
            onToggleDashboard={handleToggleDashboard}
            onToggleInclude={(account, included) =>
              toggleIncludeAccount.mutate({ account, included })
            }
          />
        ) : null}
        {!corePending && !coreError && tab === 'statistics' ? (
          <SignalFinanceStatistics tabs={signalTabs} categories={categoryRows} />
        ) : null}

        {operationDialog ? (
          <SignalFinanceOperationModal
            kind={operationDialog.kind}
            transaction={operationDialog.transaction}
            transfer={operationDialog.transfer}
            accounts={signalAccountRows}
            categories={categoryRows}
            onClose={() => setOperationDialog(null)}
            onSaved={invalidate}
          />
        ) : null}
        {creditDialogOpen ? (
          <SignalFinanceCreditModal
            accounts={signalAccountRows}
            fxRates={rateRows}
            onClose={() => setCreditDialogOpen(false)}
            onSaved={invalidate}
          />
        ) : null}
        {accountDialog ? (
          <SignalFinanceAccountModal
            account={accountDialog.account}
            accounts={signalAccountRows}
            fxRates={rateRows}
            onClose={() => setAccountDialog(null)}
            onSaved={invalidate}
          />
        ) : null}
        {categoryDialog ? (
          <SignalFinanceCategoryModal
            category={categoryDialog.category}
            kind={categoryDialog.kind}
            categories={categoryRows}
            accountName={
              signalAccountRows.find((account) => !account.archivedAt && account.kind !== 'credit')
                ?.name
            }
            onClose={() => setCategoryDialog(null)}
            onSaved={invalidate}
          />
        ) : null}
      </>
    );
  }

  return (
    <div className="finance-workspace space-y-4">
      {signal ? (
        <header className="sf-head">
          <div className="sf-head-titles">
            <h1 className="sf-eyebrow-h">Finance</h1>
            <h2 className="sf-title">{signalTitles[tab]}</h2>
          </div>
          <div className="sf-head-actions">
            {tab === 'overview' || tab === 'journal' ? (
              <button
                type="button"
                className="sf-btn primary sf-head-primary"
                onClick={() => openNew('expense')}
              >
                <FinanceIcon name="plus" className="h-4 w-4" /> Новая операция
              </button>
            ) : null}
            {tab === 'accounts' ? (
              accountsSection === 'categories' ? (
                <button
                  type="button"
                  className="sf-btn primary sf-head-primary"
                  onClick={() => setCategoryDialog({ kind: 'expense' })}
                >
                  <FinanceIcon name="plus" className="h-4 w-4" /> Новая категория
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="sf-btn sf-head-secondary"
                    onClick={() => setCreditDialogOpen(true)}
                  >
                    <FinanceIcon name="credit" className="h-4 w-4" /> Получить кредит
                  </button>
                  <button
                    type="button"
                    className="sf-btn primary sf-head-primary"
                    onClick={() => setAccountDialog({})}
                  >
                    <FinanceIcon name="plus" className="h-4 w-4" /> Новый счёт
                  </button>
                </>
              )
            ) : null}
          </div>
        </header>
      ) : (
        <PageHeader
          title="Finance"
          actions={
            tab === 'journal' ? (
              <>
                {journalSortMenu}
                {journalSearchInput}
              </>
            ) : undefined
          }
        />
      )}

      <div className={signal ? 'sf-tabs-row' : 'flex flex-wrap items-center gap-2'}>
        <div className="min-w-0 flex-1">{sectionTabs}</div>
      </div>

      {corePending ? <LoadingRows rows={8} /> : null}
      {!corePending && coreError ? (
        <ErrorState
          message={toRussianError(coreError, 'Не удалось загрузить финансы')}
          onRetry={() => {
            void accounts.refetch();
            void categories.refetch();
          }}
        />
      ) : null}

      {!corePending && !coreError ? (
        <>
          {tab === 'overview' ? (
            <FinanceOverview
              accounts={accountRows}
              categories={categoryRows}
              dashboardAccountIds={dashboardAccountIds}
              fxRates={rateRows}
              onNewIncome={() => openNew('income')}
              onNewExpense={() => openNew('expense')}
              onTransfer={() => openNew('transfer')}
              onManageAccounts={() => void navigate({ to: '/finance/accounts' })}
              onOpenCategories={() =>
                void navigate({
                  to: '/finance/accounts',
                  search: { section: 'categories' },
                })
              }
              onNewAccount={() => setAccountDialog({})}
              onNewCredit={() => setCreditDialogOpen(true)}
            />
          ) : null}

          {tab === 'journal' ? (
            <FinanceJournal
              accounts={accountRows}
              categories={categoryRows}
              search={journalSearch}
              sort={journalSort}
              onEdit={editRow}
              signalControls={
                signal ? (
                  <>
                    <label className="sf-search">
                      <SearchIcon className="h-4 w-4" />
                      <input
                        type="search"
                        value={journalSearch}
                        onChange={(event) => setJournalSearch(event.target.value)}
                        placeholder="Поиск по журналу…"
                        aria-label="Поиск по журналу"
                      />
                    </label>
                    {journalSortMenu}
                  </>
                ) : undefined
              }
            />
          ) : null}

          {tab === 'accounts' ? (
            <FinanceAccounts
              section={accountsSection}
              onSectionChange={changeAccountsSection}
              accounts={accountRows}
              categories={categoryRows}
              fxRates={rateRows}
              dashboardAccountIds={dashboardAccountIds}
              dashboardReady={dashboardAccounts.isSuccess}
              onNewAccount={() => setAccountDialog({})}
              onEditAccount={(account) => setAccountDialog({ account })}
              onArchiveAccount={(account) => void handleArchiveAccount(account)}
              onNewCredit={() => setCreditDialogOpen(true)}
              onNewCategory={(kind) => setCategoryDialog({ kind })}
              onEditCategory={(category) => setCategoryDialog({ category })}
              onArchiveCategory={(category) => void handleArchiveCategory(category)}
              onToggleDashboard={handleToggleDashboard}
            />
          ) : null}

          {tab === 'statistics' ? <FinanceStatistics categories={categoryRows} /> : null}
        </>
      ) : null}

      {operationDialog ? (
        <FinanceOperationDialog
          kind={operationDialog.kind}
          transaction={operationDialog.transaction}
          transfer={operationDialog.transfer}
          accounts={accountRows}
          categories={categoryRows}
          onClose={() => setOperationDialog(null)}
          onSaved={invalidate}
        />
      ) : null}
      {creditDialogOpen ? (
        <FinanceCreditDialog
          accounts={accountRows}
          fxRates={rateRows}
          onClose={() => setCreditDialogOpen(false)}
          onSaved={invalidate}
        />
      ) : null}
      {accountDialog ? (
        <FinanceAccountDialog
          account={accountDialog.account}
          fxRates={rateRows}
          onClose={() => setAccountDialog(null)}
          onSaved={invalidate}
        />
      ) : null}
      {categoryDialog ? (
        <FinanceCategoryDialog
          category={categoryDialog.category}
          kind={categoryDialog.kind}
          onClose={() => setCategoryDialog(null)}
          onSaved={invalidate}
        />
      ) : null}
    </div>
  );
}
