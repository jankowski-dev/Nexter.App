import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Tabs } from '@/components/ui/tabs';
import { SortIcon } from '@/components/ui/icons';
import { NavIcon } from '@/components/nav-icon';
import {
  fetchFinanceAccounts,
  fetchFinanceCategories,
  fetchFinanceDashboardAccounts,
  fetchFinanceFxRates,
  updateFinanceAccount,
  updateFinanceCategory,
  updateFinanceDashboardAccounts,
} from '@/lib/api';
import { useConfirm } from '@/lib/confirm';
import { useFinancialDesign, useStudioDesign } from '@/lib/design';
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
import './finance.css';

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
  const financial = useFinancialDesign();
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
      variant={studio ? 'underline' : financial ? 'financial' : 'default'}
    />
  );

  const corePending = accounts.isPending || categories.isPending;
  const coreError = accounts.error ?? categories.error;

  return (
    <div className="finance-workspace space-y-4">
      <PageHeader
        title="Finance"
        actions={
          tab === 'journal' ? (
            <>
              <WorkspaceMenu
                label="Сортировка"
                icon={<SortIcon />}
                value={journalSort}
                options={journalSortOptions}
                onChange={setJournalSort}
              />
              <Input
                type="search"
                value={journalSearch}
                onChange={(event) => setJournalSearch(event.target.value)}
                placeholder="Введите запрос для поиска"
                aria-label="Поиск по журналу"
                className={
                  studio
                    ? 'h-9 w-full rounded-full border-zinc-200/70 bg-white px-5 shadow-sm sm:w-[320px] xl:w-[360px]'
                    : 'h-9 w-full sm:w-[380px]'
                }
              />
            </>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className={ui2 ? 'min-w-0 flex-1' : 'min-w-0'}>{sectionTabs}</div>
        <Button className="ml-auto" onClick={() => openNew('expense')}>
          Новая операция
        </Button>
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
              fxRates={rateRows}
              dashboardAccountIds={dashboardAccountIds}
              onEdit={editRow}
              onNewIncome={() => openNew('income')}
              onNewExpense={() => openNew('expense')}
              onTransfer={() => openNew('transfer')}
              onOpenJournal={() => void navigate({ to: '/finance/journal' })}
              onManageAccounts={() => void navigate({ to: '/finance/accounts' })}
              onOpenCategories={() =>
                void navigate({
                  to: '/finance/accounts',
                  search: { section: 'categories' },
                })
              }
            />
          ) : null}

          {tab === 'journal' ? (
            <FinanceJournal
              accounts={accountRows}
              categories={categoryRows}
              search={journalSearch}
              sort={journalSort}
              onEdit={editRow}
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
