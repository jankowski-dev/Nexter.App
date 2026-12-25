import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import type { FinanceAccountWithBalance, FinanceCategory } from '@nexter/contracts';
import { fetchFinanceJournal, updateFinanceTransaction, updateFinanceTransfer } from '@/lib/api';
import { useConfirm } from '@/lib/confirm';
import { toRussianError } from '@/lib/error-messages';
import { financeJournalRows, type FinanceJournalRow } from './finance-view-model';
import {
  SIGNAL_JOURNAL_QUERY_KEY,
  SignalIcon,
  SignalPageHead,
  financeNumber,
  monthShortYearLabel,
  signalTransferLabel,
} from './signal-finance-shared';

type SignalJournalFilter = 'all' | 'income' | 'expense' | 'transfer' | 'cancelled';
type SignalJournalSort = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';

const FILTERS: ReadonlyArray<{ value: SignalJournalFilter; label: string }> = [
  { value: 'all', label: 'Все' },
  { value: 'income', label: 'Доходы' },
  { value: 'expense', label: 'Расходы' },
  { value: 'transfer', label: 'Переводы' },
  { value: 'cancelled', label: 'Отменённые' },
];

const SORTS: ReadonlyArray<{ value: SignalJournalSort; label: string }> = [
  { value: 'date_desc', label: 'Сначала новые' },
  { value: 'date_asc', label: 'Сначала старые' },
  { value: 'amount_desc', label: 'По сумме ↓' },
  { value: 'amount_asc', label: 'По сумме ↑' },
];

export function SignalFinanceJournal({
  tabs,
  accounts,
  categories,
  onNewOperation,
  onEdit,
}: {
  tabs: ReactNode;
  accounts: FinanceAccountWithBalance[];
  categories: FinanceCategory[];
  onNewOperation: () => void;
  onEdit: (row: FinanceJournalRow) => void;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [filter, setFilter] = useState<SignalJournalFilter>('all');
  const [month, setMonth] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SignalJournalSort>('date_desc');

  const journal = useQuery({
    queryKey: SIGNAL_JOURNAL_QUERY_KEY,
    queryFn: () => fetchFinanceJournal({ includeArchived: true, limit: 500 }),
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

  const months = useMemo(
    () =>
      Array.from(new Set(allRows.map((row) => row.date.slice(0, 7))))
        .filter(Boolean)
        .sort()
        .reverse(),
    [allRows],
  );

  const counts = useMemo(() => {
    const result: Record<SignalJournalFilter, number> = {
      all: 0,
      income: 0,
      expense: 0,
      transfer: 0,
      cancelled: 0,
    };
    for (const row of allRows) {
      if (row.archived) {
        result.cancelled += 1;
      } else {
        result.all += 1;
        result[row.type] += 1;
      }
    }
    return result;
  }, [allRows]);

  const visibleRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = allRows
      .filter((row) => {
        if (filter === 'cancelled') {
          if (!row.archived) return false;
        } else {
          if (row.archived) return false;
          if (filter !== 'all' && row.type !== filter) return false;
        }
        if (month !== 'all' && row.date.slice(0, 7) !== month) return false;
        if (!query) return true;
        const categoryName = row.transaction?.categoryId
          ? (categoryById.get(row.transaction.categoryId)?.name ?? '')
          : '';
        const accountNames = row.transfer
          ? `${accountById.get(row.transfer.fromAccountId)?.name ?? ''} ${accountById.get(row.transfer.toAccountId)?.name ?? ''}`
          : (accountById.get(row.transaction?.accountId ?? '')?.name ?? '');
        return [
          row.title,
          row.subtitle,
          categoryName,
          accountNames,
          row.transaction?.description ?? '',
          row.transfer?.description ?? '',
          row.amount,
          row.baseAmount,
          row.date,
          row.currency,
        ]
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .slice()
      .sort((left, right) => {
        if (sort === 'amount_desc' || sort === 'amount_asc') {
          const diff = Math.abs(Number(right.baseAmount)) - Math.abs(Number(left.baseAmount));
          if (diff !== 0) return sort === 'amount_desc' ? diff : -diff;
        } else if (sort === 'date_asc') {
          const byDate = left.date.localeCompare(right.date);
          if (byDate !== 0) return byDate;
        } else {
          const byDate = right.date.localeCompare(left.date);
          if (byDate !== 0) return byDate;
        }
        const leftCreated = left.transaction?.createdAt ?? left.transfer?.createdAt ?? '';
        const rightCreated = right.transaction?.createdAt ?? right.transfer?.createdAt ?? '';
        return sort === 'date_asc'
          ? leftCreated.localeCompare(rightCreated) || left.id.localeCompare(right.id)
          : rightCreated.localeCompare(leftCreated) || right.id.localeCompare(left.id);
      });
    return filtered;
  }, [allRows, filter, month, search, sort, accountById, categoryById]);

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
    mutationFn: ({ transactionId, archived }: { transactionId: string; archived: boolean }) =>
      updateFinanceTransaction(transactionId, { archived }),
    onSuccess: invalidate,
  });
  const archiveTransfer = useMutation({
    mutationFn: ({ transferId, archived }: { transferId: string; archived: boolean }) =>
      updateFinanceTransfer(transferId, { archived }),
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
      archiveTransaction.mutate({ transactionId: row.transaction.id, archived });
    } else if (row.transfer) {
      archiveTransfer.mutate({ transferId: row.transfer.id, archived });
    }
  }

  function resetFilters(): void {
    setFilter('all');
    setMonth('all');
    setSearch('');
    setSort('date_desc');
  }

  return (
    <div className="fa-page">
      <SignalPageHead
        title="Журнал операций"
        actions={
          <button type="button" className="fa-btn primary" onClick={onNewOperation}>
            <SignalIcon name="plus" size={14} /> Новая операция
          </button>
        }
      />
      {tabs}
      <div className="fa-toolbar">
        <div className="fa-pill-row" role="tablist" aria-label="Тип операций журнала">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`fa-pill${filter === item.value ? ' active' : ''}`}
              data-testid={`finance-journal-tab-${item.value}`}
              role="tab"
              aria-selected={filter === item.value}
              onClick={() => setFilter(item.value)}
            >
              {item.label}
              <span className="c">{counts[item.value]}</span>
            </button>
          ))}
        </div>
        <span className="fa-spacer" />
        <select
          className="fa-select"
          aria-label="Месяц журнала"
          value={month}
          onChange={(event) => setMonth(event.target.value)}
        >
          <option value="all">Все месяцы</option>
          {months.map((item) => (
            <option key={item} value={item}>
              {monthShortYearLabel(item)}
            </option>
          ))}
        </select>
        <label className="fa-search-input">
          <SignalIcon name="search" size={14} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Поиск по журналу…"
            aria-label="Поиск по журналу…"
            autoComplete="off"
          />
        </label>
        <select
          className="fa-select"
          aria-label="Сортировка операций"
          value={sort}
          onChange={(event) => setSort(event.target.value as SignalJournalSort)}
        >
          {SORTS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      {journal.isPending ? <div className="fa-empty">Загрузка…</div> : null}
      {journal.isError ? (
        <div className="fa-empty">
          <b>{toRussianError(journal.error, 'Не удалось загрузить журнал')}</b>
          <button
            type="button"
            className="fa-btn sm"
            style={{ marginLeft: 6 }}
            onClick={() => void journal.refetch()}
          >
            Повторить
          </button>
        </div>
      ) : null}

      {!journal.isPending && !journal.isError ? (
        <section className="fa-list">
          {visibleRows.map((row) => (
            <JournalSignalRow
              key={row.id}
              row={row}
              accountById={accountById}
              categoryById={categoryById}
              onEdit={onEdit}
              onToggleArchive={(item) => void toggleArchive(item)}
            />
          ))}
          {visibleRows.length === 0 ? (
            <div className="fa-empty" style={{ border: 0, borderRadius: 0 }}>
              <b>{allRows.length === 0 ? 'Операций пока нет' : 'Операций не найдено'}</b>
              {allRows.length === 0
                ? 'Добавьте первую операцию, чтобы увидеть её в журнале.'
                : 'Измените фильтр, месяц или поисковый запрос.'}
              {allRows.length > 0 ? (
                <button
                  type="button"
                  className="fa-btn sm"
                  style={{ marginLeft: 6 }}
                  onClick={resetFilters}
                >
                  Сбросить фильтры
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function JournalSignalRow({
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
  const isTransfer = row.type === 'transfer';
  const isExpense = row.type === 'expense';
  const color = isIncome ? 'mint' : isTransfer ? 'lav' : 'rose';
  const iconName = isIncome ? 'arrowDown' : isTransfer ? 'swap' : 'arrowUp';
  const categoryName = isTransfer
    ? row.transfer
      ? signalTransferLabel(row.transfer.kind)
      : 'Перевод'
    : row.transaction?.categoryId
      ? (categoryById.get(row.transaction.categoryId)?.name ?? 'Без категории')
      : 'Без категории';
  const fromAccount = row.transfer ? accountById.get(row.transfer.fromAccountId) : undefined;
  const toAccount = row.transfer ? accountById.get(row.transfer.toAccountId) : undefined;
  const accountName = isTransfer
    ? (fromAccount?.name ?? '—')
    : row.transaction
      ? (accountById.get(row.transaction.accountId)?.name ?? '—')
      : '—';
  const comment = row.transaction?.description ?? row.transfer?.description ?? '';
  const dateText = row.date;

  let valueText: string;
  if (row.transfer) {
    valueText = `−${financeNumber(row.transfer.fromAmount, 2)} ${row.transfer.fromCurrency} → +${financeNumber(row.transfer.toAmount, 2)} ${row.transfer.toCurrency}`;
  } else {
    valueText = `${isIncome ? '+' : '−'}${financeNumber(row.amount, 2)} ${row.currency}`;
  }

  const affectsExpense =
    isTransfer && row.transfer
      ? toAccount?.kind === 'credit' && fromAccount?.kind !== 'credit'
      : false;
  const secondLine = isTransfer ? (
    <>
      {categoryName}
      {affectsExpense ? ' · в расходах' : ''}
    </>
  ) : isIncome ? (
    'Доход'
  ) : (
    'Расход'
  );
  const fourthLine = isTransfer
    ? row.transfer
      ? `${row.transfer.fromCurrency} → ${row.transfer.toCurrency}`
      : ''
    : row.archived
      ? 'Отменена'
      : 'В капитале';
  const amountClass = isTransfer ? '' : isIncome ? 'pos' : isExpense ? 'neg' : '';

  return (
    <div
      className={`fa-list-row journal-row${row.archived ? ' sf-archived' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => onEdit(row)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onEdit(row);
        }
      }}
    >
      <span className={`fa-ic-square ${color}`}>
        <SignalIcon name={iconName} size={14} />
      </span>
      <span className="fa-list-main journal-main">
        <b>{row.title}</b>
        <small>
          {categoryName} · {accountName} · {dateText}
          {comment ? ` · ${comment}` : ''}
        </small>
      </span>
      <span className="fa-list-val journal-amount">
        <b className={amountClass}>{valueText}</b>
        <small>{secondLine}</small>
      </span>
      <span className="fa-list-val fa-hide-md journal-cell account-cell">
        <small>{fourthLine}</small>
      </span>
      <span className="sf-row-actions">
        <button
          type="button"
          className="icon-btn"
          aria-label="Изменить"
          title="Изменить"
          onClick={(event) => {
            event.stopPropagation();
            onEdit(row);
          }}
        >
          <SignalIcon name="edit" size={16} />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={row.archived ? 'Вернуть' : 'Отменить'}
          title={row.archived ? 'Вернуть' : 'Отменить'}
          onClick={(event) => {
            event.stopPropagation();
            onToggleArchive(row);
          }}
        >
          <SignalIcon name={row.archived ? 'refresh' : 'archive'} size={16} />
        </button>
      </span>
    </div>
  );
}
