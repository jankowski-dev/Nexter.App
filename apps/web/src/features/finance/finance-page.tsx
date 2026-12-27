import {
  fetchFinanceAccounts,
  fetchFinanceCategories,
  fetchFinanceDashboardAccounts,
  fetchFinanceFxRates,
  fetchFinanceJournal,
  updateFinanceAccount,
  updateFinanceDashboardAccounts,
} from '@/lib/api';
import { useConfirm } from '@/lib/confirm';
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
import type { FinanceOperationKind } from './finance-operation';
import type { FinanceTab } from './finance-tabs';
import type { FinanceJournalRow } from './finance-view-model';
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

type FinanceAccountsSection = 'accounts' | 'categories';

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

  function handleToggleDashboard(account: FinanceAccountWithBalance, enabled: boolean): void {
    if (!dashboardAccounts.isSuccess) return;
    const next = enabled
      ? [...new Set([...dashboardAccountIds, account.id])]
      : dashboardAccountIds.filter((id) => id !== account.id);
    toggleDashboardAccount.mutate(next);
  }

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
  const corePending = accounts.isPending || categories.isPending;
  const coreError = accounts.error ?? categories.error;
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
