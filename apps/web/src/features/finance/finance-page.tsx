import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { SectionTabs } from '@/components/section-tabs';
import { NavIcon } from '@/components/nav-icon';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import {
  fetchFinanceAccounts,
  fetchFinanceCategories,
  fetchFinanceFxRates,
  fetchFinanceJournal,
  updateFinanceAccount,
  updateFinanceCategory,
} from '@/lib/api';
import { useConfirm } from '@/lib/confirm';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceCategoryKind,
  FinanceTransaction,
  FinanceTransfer,
} from '@nexter/contracts';
import { categoryColorClass } from './category-colors';
import { FinanceCreditDialog } from './finance-credit-dialog';
import { FinanceAccountDialog, FinanceCategoryDialog } from './finance-dialogs';
import { FinanceOperationDialog } from './finance-operation-dialog';
import type { FinanceOperationKind } from './finance-operation';
import { financeTabs, type FinanceTab } from './finance-tabs';
import { FinanceOperations } from './finance-operations';
import { FinanceOverview } from './finance-overview';
import { FinanceStatistics } from './finance-statistics';
import {
  accountKindLabels,
  financeJournalRows,
  financeMoney as money,
  type FinanceJournalRow,
} from './finance-view-model';

export function FinancePage({ tab }: { tab: FinanceTab }) {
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

  const accounts = useQuery({ queryKey: ['finance-accounts'], queryFn: fetchFinanceAccounts });
  const categories = useQuery({
    queryKey: ['finance-categories'],
    queryFn: fetchFinanceCategories,
  });
  const fxRates = useQuery({ queryKey: ['finance-fx-rates'], queryFn: fetchFinanceFxRates });
  const recent = useQuery({
    queryKey: ['finance-journal', 'recent'],
    queryFn: () => fetchFinanceJournal({ limit: 5 }),
  });
  const accountRows = accounts.data?.accounts ?? [];
  const rateRows = fxRates.data?.rates ?? [];
  const categoryRows = categories.data?.categories ?? [];
  const accountById = new Map(accountRows.map((account) => [account.id, account]));
  const categoryById = new Map(categoryRows.map((category) => [category.id, category]));
  const recentRows = financeJournalRows(
    recent.data ?? { transactions: [], transfers: [] },
    accountById,
    categoryById,
  )
    .filter((row) => !row.archived)
    .sort((left, right) => right.date.localeCompare(left.date) || right.id.localeCompare(left.id))
    .slice(0, 5);

  function invalidate(): void {
    for (const key of [
      'finance-summary',
      'finance-accounts',
      'finance-categories',
      'finance-journal',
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

  const routeByTab: Record<
    FinanceTab,
    | '/finance'
    | '/finance/operations'
    | '/finance/accounts'
    | '/finance/categories'
    | '/finance/statistics'
  > = {
    overview: '/finance',
    operations: '/finance/operations',
    accounts: '/finance/accounts',
    categories: '/finance/categories',
    statistics: '/finance/statistics',
  };

  return (
    <div className="space-y-6">
      <SectionTabs
        title="Finance"
        ariaLabel="Разделы финансов"
        value={tab}
        tabs={financeTabs.map((item) => ({
          value: item.value,
          label: (
            <span className="inline-flex items-center gap-1.5">
              <NavIcon name={item.icon} className="h-4 w-4" />
              {item.label}
            </span>
          ),
        }))}
        onChange={(next) => void navigate({ to: routeByTab[next] })}
        actions={<Button onClick={() => openNew('expense')}>Новая операция</Button>}
      />

      {tab === 'overview' ? (
        <FinanceOverview
          accounts={accountRows}
          recent={recentRows}
          onEdit={editRow}
          onNewIncome={() => openNew('income')}
          onNewExpense={() => openNew('expense')}
          onTransfer={() => openNew('transfer')}
        />
      ) : null}

      {tab === 'operations' ? (
        <FinanceOperations accounts={accountRows} categories={categoryRows} onEdit={editRow} />
      ) : null}

      {tab === 'accounts' ? (
        accounts.isPending ? (
          <LoadingRows rows={6} />
        ) : accounts.isError ? (
          <ErrorState
            message="Не удалось загрузить счета"
            onRetry={() => void accounts.refetch()}
          />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setCreditDialogOpen(true)}>
                Получить кредит
              </Button>
              <Button onClick={() => setAccountDialog({})}>+ Счёт</Button>
            </div>
            <div className="space-y-2">
              {accountRows.map((account) => (
                <div
                  key={account.id}
                  className={`rounded-xl border border-zinc-200 bg-white px-3 py-2 transition-colors hover:border-emerald-300 ${
                    account.archivedAt ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-[180px] flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-zinc-900">{account.name}</span>
                        <Badge tone={account.kind === 'credit' ? 'warning' : 'success'}>
                          {account.kind === 'credit' ? 'обязательство' : 'актив'}
                        </Badge>
                        {account.archivedAt ? <Badge tone="neutral">архив</Badge> : null}
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-500">
                        {accountKindLabels[account.kind]} · {account.currency} · курс{' '}
                        {Number(account.fxRate).toLocaleString('ru-RU', {
                          maximumFractionDigits: 8,
                        })}
                      </div>
                    </div>
                    <div className="ml-auto text-right">
                      <div className="font-mono text-lg font-semibold tabular-nums text-zinc-900">
                        {money(account.balance, account.currency)}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {money(account.balanceBase, 'BYN')}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        className="h-8 px-3 text-xs"
                        onClick={() => setAccountDialog({ account })}
                      >
                        Изменить
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-8 px-3 text-xs"
                        onClick={async () => {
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
                        }}
                      >
                        {account.archivedAt ? 'Вернуть' : 'В архив'}
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      ) : null}

      {tab === 'categories' ? (
        categories.isPending ? (
          <LoadingRows rows={6} />
        ) : categories.isError ? (
          <ErrorState
            message="Не удалось загрузить категории"
            onRetry={() => void categories.refetch()}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {(['expense', 'income'] as const).map((kind) => (
              <Card key={kind}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle hint="Категории для операций.">
                      {kind === 'expense' ? 'Расходы' : 'Доходы'}
                    </CardTitle>
                  </div>
                  <Button
                    variant="secondary"
                    className="h-8 px-3 text-xs"
                    onClick={() => setCategoryDialog({ kind })}
                  >
                    + Категория
                  </Button>
                </div>
                <div className="mt-4 space-y-2">
                  {categoryRows
                    .filter((category) => category.kind === kind)
                    .map((category) => (
                      <div
                        key={category.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border border-zinc-200 px-3 py-2 ${
                          category.archivedAt ? 'opacity-50' : ''
                        }`}
                      >
                        <span className="flex items-center gap-2 text-sm text-zinc-800">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              categoryColorClass[category.color ?? 'default'] ??
                              categoryColorClass.default
                            }`}
                          />
                          {category.name}
                        </span>
                        <span className="flex gap-1">
                          <Button
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() => setCategoryDialog({ category })}
                          >
                            Изменить
                          </Button>
                          <Button
                            variant="ghost"
                            className="h-7 px-2 text-xs text-zinc-500"
                            onClick={() => archiveCategory.mutate(category)}
                          >
                            {category.archivedAt ? 'Вернуть' : 'В архив'}
                          </Button>
                        </span>
                      </div>
                    ))}
                </div>
              </Card>
            ))}
          </div>
        )
      ) : null}

      {tab === 'statistics' ? (
        <FinanceStatistics
          accounts={accountRows}
          categories={categoryRows}
          onManageAccounts={() => void navigate({ to: '/finance/accounts' })}
          onAddExpense={() => openNew('expense')}
        />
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
