import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { MonthPicker } from '@/components/ui/date-picker';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchFinanceJournal, updateFinanceTransaction, updateFinanceTransfer } from '@/lib/api';
import { useConfirm } from '@/lib/confirm';
import { toRussianError } from '@/lib/error-messages';
import { formatDate } from '@/lib/format';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceTransaction,
  FinanceTransfer,
} from '@nexter/contracts';
import {
  currentFinanceMonth,
  financePeriodLabels,
  financePeriodRange,
  type FinancePeriodPreset,
} from './finance-period';
import {
  financeJournalRows,
  financeMoney as money,
  type FinanceJournalRow,
} from './finance-view-model';

type JournalFilter = 'all' | 'income' | 'expense' | 'transfer' | 'cancelled';

const filterLabels: Record<JournalFilter, string> = {
  all: 'Все',
  income: 'Доходы',
  expense: 'Расходы',
  transfer: 'Переводы',
  cancelled: 'Отменённые',
};

export function FinanceOperations({
  accounts,
  categories,
  onEdit,
}: {
  accounts: FinanceAccountWithBalance[];
  categories: FinanceCategory[];
  onEdit: (row: FinanceJournalRow) => void;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [period, setPeriod] = useState<FinancePeriodPreset>('current');
  const [customMonth, setCustomMonth] = useState(currentFinanceMonth);
  const [journalFilter, setJournalFilter] = useState<JournalFilter>('all');
  const periodRange = useMemo(() => financePeriodRange(period, customMonth), [period, customMonth]);
  const journal = useQuery({
    queryKey: ['finance-journal', periodRange.from ?? null, periodRange.to ?? null, journalFilter],
    queryFn: () =>
      fetchFinanceJournal({
        from: periodRange.from,
        to: periodRange.to,
        includeArchived: journalFilter === 'cancelled',
        limit: 500,
      }),
  });
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const rows = financeJournalRows(
    journal.data ?? { transactions: [], transfers: [] },
    accountById,
    categoryById,
  )
    .filter((row) =>
      journalFilter === 'cancelled'
        ? row.archived
        : !row.archived && (journalFilter === 'all' || row.type === journalFilter),
    )
    .sort((left, right) => right.date.localeCompare(left.date) || right.id.localeCompare(left.id));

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          value={period}
          onChange={setPeriod}
          ariaLabel="Период финансов"
          options={(Object.keys(financePeriodLabels) as FinancePeriodPreset[]).map((value) => ({
            value,
            label: financePeriodLabels[value],
          }))}
        />
        {period === 'custom' ? (
          <div className="w-44">
            <MonthPicker
              label="Месяц периода"
              value={customMonth}
              onChange={(value) => setCustomMonth(value || currentFinanceMonth())}
              clearable={false}
            />
          </div>
        ) : null}
        <span className="text-xs text-zinc-500">{periodRange.label}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(filterLabels) as JournalFilter[]).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setJournalFilter(value)}
            className={`rounded-xl border px-3 py-1.5 text-sm ${
              journalFilter === value
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : 'border-zinc-200 bg-white text-zinc-600 hover:text-zinc-900'
            }`}
          >
            {filterLabels[value]}
          </button>
        ))}
      </div>
      <p className="text-xs text-zinc-500">
        Отменённые операции не удаляются безвозвратно: открой вкладку «Отменённые», чтобы вернуть
        их.
      </p>

      {journal.isPending ? <LoadingRows rows={6} /> : null}
      {journal.isError ? (
        <ErrorState
          message={toRussianError(journal.error, 'Не удалось загрузить операции')}
          onRetry={() => void journal.refetch()}
        />
      ) : null}
      {!journal.isPending && !journal.isError ? (
        rows.length === 0 ? (
          <Card>
            <CardTitle>Операций за период нет</CardTitle>
            <p className="mt-2 text-sm text-zinc-600">Добавьте доход, расход или перевод.</p>
          </Card>
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                  <th className="px-4 py-3 font-medium">Дата</th>
                  <th className="px-4 py-3 font-medium">Тип</th>
                  <th className="px-4 py-3 font-medium">Операция</th>
                  <th className="px-4 py-3 text-right font-medium">Сумма</th>
                  <th className="px-4 py-3 text-right font-medium">В BYN</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={`border-b border-zinc-100 last:border-0 ${
                      row.archived ? 'opacity-50' : ''
                    }`}
                  >
                    <td className="px-4 py-3 text-zinc-600">{formatDate(row.date)}</td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          row.type === 'income'
                            ? 'success'
                            : row.type === 'expense'
                              ? 'danger'
                              : 'info'
                        }
                      >
                        {row.type === 'income'
                          ? 'Доход'
                          : row.type === 'expense'
                            ? 'Расход'
                            : 'Перевод'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-zinc-900">{row.title}</span>
                        {row.archived ? <Badge tone="neutral">Отменена</Badge> : null}
                      </div>
                      <div className="text-xs text-zinc-500">{row.subtitle}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-zinc-900">
                      {money(row.amount, row.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-zinc-600">
                      {money(row.baseAmount, 'BYN')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        className="h-8 px-2 text-xs"
                        onClick={() => onEdit(row)}
                      >
                        Изменить
                      </Button>
                      <Button
                        variant="ghost"
                        className={`h-8 px-2 text-xs ${
                          row.archived ? 'text-zinc-600' : 'text-red-700'
                        }`}
                        onClick={async () => {
                          const archived = !row.archived;
                          if (
                            archived &&
                            !(await confirm({
                              title: 'Отменить операцию?',
                              description: 'Она исчезнет из статистики, но останется в архиве.',
                              confirmLabel: 'Отменить операцию',
                              variant: 'danger',
                            }))
                          ) {
                            return;
                          }
                          if (row.transaction) {
                            archiveTransaction.mutate({
                              transaction: row.transaction,
                              archived,
                            });
                          } else if (row.transfer) {
                            archiveTransfer.mutate({ transfer: row.transfer, archived });
                          }
                        }}
                      >
                        {row.archived ? 'Вернуть' : 'Отменить'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      ) : null}
    </div>
  );
}
