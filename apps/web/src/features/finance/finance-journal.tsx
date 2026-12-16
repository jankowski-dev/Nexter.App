import { FilterTabs } from '@/components/ui/filter-tabs';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import {
  fetchFinanceJournal,
  fetchFinanceSummary,
  updateFinanceTransaction,
  updateFinanceTransfer,
} from '@/lib/api';
import { useConfirm } from '@/lib/confirm';
import { toRussianError } from '@/lib/error-messages';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceTransaction,
  FinanceTransfer,
} from '@nexter/contracts';
import type { FinanceJournalRow } from './finance-view-model';
import { FinanceMonthStepper } from './finance-ui';
import { FinanceIcon, type FinanceIconName } from './finance-icons';
import { currentFinanceMonth, financeMonthEnd, shiftFinanceMonth } from './finance-period';
import {
  financeJournalDateLabel,
  financeJournalRows,
  financeMoney,
  financeMonthTitle,
  formatSignedBase,
  formatSignedPercent,
  groupJournalRows,
  journalRowsForView,
  savingsPercent,
  type FinanceJournalFilter,
  type FinanceJournalSort,
} from './finance-view-model';

const filterOptions: ReadonlyArray<{
  value: FinanceJournalFilter;
  label: string;
  icon: FinanceIconName;
}> = [
  { value: 'all', label: 'Все', icon: 'list' },
  { value: 'income', label: 'Доходы', icon: 'arrowDown' },
  { value: 'expense', label: 'Расходы', icon: 'arrowUp' },
  { value: 'transfer', label: 'Переводы', icon: 'swap' },
  { value: 'cancelled', label: 'Отменённые', icon: 'archive' },
];

export function FinanceJournal({
  accounts,
  categories,
  search,
  sort,
  onEdit,
}: {
  accounts: FinanceAccountWithBalance[];
  categories: FinanceCategory[];
  search: string;
  sort: FinanceJournalSort;
  onEdit: (row: FinanceJournalRow) => void;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const currentMonth = currentFinanceMonth();
  const [month, setMonth] = useState(currentMonth);
  const [filter, setFilter] = useState<FinanceJournalFilter>('all');
  const range = useMemo(
    () => ({
      from: `${month}-01`,
      to: financeMonthEnd(month),
    }),
    [month],
  );

  const journal = useQuery({
    queryKey: ['finance-journal', 'month', range.from, range.to],
    queryFn: () =>
      fetchFinanceJournal({
        from: range.from,
        to: range.to,
        includeArchived: true,
        limit: 500,
      }),
  });
  const summary = useQuery({
    queryKey: ['finance-summary', 'journal', month],
    queryFn: () => fetchFinanceSummary({ month, months: 1 }),
  });

  const accountById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts],
  );
  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );
  const allRows = useMemo(
    () =>
      financeJournalRows(
        journal.data ?? { transactions: [], transfers: [] },
        accountById,
        categoryById,
      ),
    [journal.data, accountById, categoryById],
  );
  const counts = useMemo(() => {
    const result: Record<FinanceJournalFilter, number> = {
      all: 0,
      income: 0,
      expense: 0,
      transfer: 0,
      cancelled: 0,
    };
    for (const row of allRows) {
      if (row.archived) result.cancelled += 1;
      else {
        result.all += 1;
        result[row.type] += 1;
      }
    }
    return result;
  }, [allRows]);
  const visibleRows = useMemo(
    () => journalRowsForView(allRows, filter, search, sort),
    [allRows, filter, search, sort],
  );
  const dayGroups = useMemo(() => groupJournalRows(visibleRows), [visibleRows]);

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

  const archiveTransaction = useMutation({
    mutationFn: ({
      transaction,
      archived,
    }: {
      transaction: FinanceTransaction;
      archived: boolean;
    }) => updateFinanceTransaction(transaction.id, { archived }),
    onSuccess: invalidate,
  });
  const archiveTransfer = useMutation({
    mutationFn: ({ transfer, archived }: { transfer: FinanceTransfer; archived: boolean }) =>
      updateFinanceTransfer(transfer.id, { archived }),
    onSuccess: invalidate,
  });

  async function toggleArchive(row: FinanceJournalRow): Promise<void> {
    const archived = !row.archived;
    if (archived) {
      const confirmed = await confirm({
        title: 'Отменить операцию?',
        description: 'Она исчезнет из статистики, но останется в журнале и её можно вернуть.',
        confirmLabel: 'Отменить операцию',
        variant: 'danger',
      });
      if (!confirmed) return;
    }
    if (row.transaction) {
      archiveTransaction.mutate({ transaction: row.transaction, archived });
    } else if (row.transfer) {
      archiveTransfer.mutate({ transfer: row.transfer, archived });
    }
  }

  const summaryData = summary.data;
  const savings = summaryData ? savingsPercent(summaryData.incomeBase, summaryData.netBase) : null;
  const monthTitle = financeMonthTitle(month);
  const truncated =
    (journal.data?.transactions.length ?? 0) >= 500 || (journal.data?.transfers.length ?? 0) >= 500;

  return (
    <div className="stack">
      <div className="toolbar">
        <FilterTabs
          value={filter}
          onChange={setFilter}
          ariaLabel="Тип операций журнала"
          options={filterOptions.map((item) => ({
            value: item.value,
            label: item.label,
            count: counts[item.value],
            icon: <FinanceIcon name={item.icon} className="h-4 w-4" />,
            testId: `finance-journal-tab-${item.value}`,
          }))}
        />
        <div className="toolbar-right">
          <FinanceMonthStepper
            month={month}
            onPrev={() => setMonth((value) => shiftFinanceMonth(value, -1))}
            onNext={() => setMonth((value) => shiftFinanceMonth(value, 1))}
            disableNext={month >= currentMonth}
          />
        </div>
      </div>

      {summaryData ? (
        <div className="summary-strip" aria-label="Итоги месяца">
          <div className="summary-cell">
            <span>Доходы за {monthTitle.toLowerCase()}</span>
            <b className="pos">{financeMoney(summaryData.incomeBase, 'BYN')}</b>
          </div>
          <div className="summary-cell">
            <span>Расходы за {monthTitle.toLowerCase()}</span>
            <b className="neg">{financeMoney(summaryData.expenseBase, 'BYN')}</b>
          </div>
          <div className="summary-cell">
            <span>Чистый поток</span>
            <b className={Number(summaryData.netBase) >= 0 ? 'pos' : 'neg'}>
              {formatSignedBase(summaryData.netBase)}
            </b>
          </div>
          <div className="summary-cell">
            <span>Норма сбережений</span>
            <b>{savings === null ? '—' : formatSignedPercent(savings)}</b>
          </div>
        </div>
      ) : null}

      {journal.isPending ? <LoadingRows rows={8} /> : null}
      {journal.isError ? (
        <ErrorState
          message={toRussianError(journal.error, 'Не удалось загрузить журнал')}
          onRetry={() => void journal.refetch()}
        />
      ) : null}

      {!journal.isPending && !journal.isError ? (
        <article className="card journal-card" id="journal-card">
          {visibleRows.length === 0 ? (
            <div className="empty-state">
              {allRows.length === 0
                ? 'За выбранный месяц операций нет.'
                : 'Ничего не найдено. Измените фильтр или поиск.'}
            </div>
          ) : sort === 'amount' ? (
            <div className="journal-day">
              {visibleRows.map((row) => (
                <JournalRow
                  key={row.id}
                  row={row}
                  accountById={accountById}
                  categoryById={categoryById}
                  onEdit={onEdit}
                  onToggleArchive={(item) => void toggleArchive(item)}
                />
              ))}
            </div>
          ) : (
            dayGroups.map((group) => (
              <div className="journal-day" key={group.date}>
                <div className="journal-day-head">
                  <b>{financeJournalDateLabel(group.date)}</b>
                  <span>
                    {group.rows.length}{' '}
                    {group.rows.length === 1
                      ? 'операция'
                      : group.rows.length < 5
                        ? 'операции'
                        : 'операций'}
                    {Number(group.netBase) !== 0 ? ` · ${formatSignedBase(group.netBase)}` : ''}
                  </span>
                </div>
                {group.rows.map((row) => (
                  <JournalRow
                    key={row.id}
                    row={row}
                    accountById={accountById}
                    categoryById={categoryById}
                    onEdit={onEdit}
                    onToggleArchive={(item) => void toggleArchive(item)}
                  />
                ))}
              </div>
            ))
          )}
        </article>
      ) : null}

      <div className="info-line">
        <FinanceIcon name="info" className="h-4 w-4" />
        <span>
          Отменённые операции не удаляются: они остаются в журнале и участвуют в расчётах только
          после возврата.
          {truncated
            ? ' Показаны первые 500 записей месяца; если операций больше, выберите другой месяц.'
            : ''}
        </span>
      </div>
    </div>
  );
}

function JournalRow({
  row,
  accountById,
  categoryById,
  onEdit,
  onToggleArchive,
}: {
  row: FinanceJournalRow;
  accountById: Map<string, FinanceAccountWithBalance>;
  categoryById: Map<string, FinanceCategory>;
  onEdit: (row: FinanceJournalRow) => void;
  onToggleArchive: (row: FinanceJournalRow) => void;
}) {
  const isIncome = row.type === 'income';
  const isExpense = row.type === 'expense';
  const tone = isIncome ? 'green' : isExpense ? 'rose' : 'violet';
  const amountClass = isIncome ? 'pos' : isExpense ? 'neg' : 'violet';
  const sign = isIncome ? '+' : isExpense ? '−' : '';
  const iconName: FinanceIconName = isIncome ? 'arrowDown' : isExpense ? 'arrowUp' : 'swap';
  const categoryName =
    row.type === 'transfer'
      ? 'Перевод'
      : row.transaction?.categoryId
        ? (categoryById.get(row.transaction.categoryId)?.name ?? 'Без категории')
        : 'Без категории';
  const accountName =
    row.type === 'transfer' && row.transfer
      ? `${accountById.get(row.transfer.fromAccountId)?.name ?? '—'} → ${accountById.get(row.transfer.toAccountId)?.name ?? '—'}`
      : row.transaction
        ? (accountById.get(row.transaction.accountId)?.name ?? '—')
        : '—';

  return (
    <div className={`journal-row ${row.archived ? 'archived' : ''}`} onClick={() => onEdit(row)}>
      <span className={`recent-icon ${tone}`}>
        <FinanceIcon name={iconName} className="h-4 w-4" />
      </span>
      <div className="journal-main">
        <div className="journal-row-title">
          {row.title}
          {row.archived ? (
            <span className="chip" style={{ marginLeft: 6 }}>
              Отменена
            </span>
          ) : null}
        </div>
        <div className="journal-row-sub">
          {categoryName} · {accountName} · {financeJournalDateLabel(row.date)}
        </div>
      </div>
      <span className="journal-cell category-cell">{categoryName}</span>
      <span className="journal-cell account-cell">{accountName}</span>
      <div className="journal-amount">
        <b className={amountClass}>
          {sign}
          {financeMoney(row.amount, row.currency)}
        </b>
        <small>
          {row.currency === 'BYN'
            ? row.type === 'transfer'
              ? 'перевод'
              : 'BYN'
            : `≈ ${sign}${financeMoney(row.baseAmount, 'BYN')}`}
        </small>
      </div>
      <div className="row-actions">
        <button
          type="button"
          className="row-action"
          aria-label="Изменить"
          title="Изменить"
          onClick={(event) => {
            event.stopPropagation();
            onEdit(row);
          }}
        >
          <FinanceIcon name="pencil" className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="row-action danger"
          aria-label={row.archived ? 'Вернуть' : 'Отменить'}
          title={row.archived ? 'Вернуть' : 'Отменить'}
          onClick={(event) => {
            event.stopPropagation();
            onToggleArchive(row);
          }}
        >
          <FinanceIcon name={row.archived ? 'repeat' : 'archive'} className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
