import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { formatDate } from '@/lib/format';
import { Link } from '@tanstack/react-router';
import type { FinanceAccountWithBalance } from '@nexter/contracts';
import { financeMoney, type FinanceJournalRow } from './finance-view-model';

export function FinanceOverview({
  accounts,
  recent,
  onEdit,
  onNewIncome,
  onNewExpense,
  onTransfer,
}: {
  accounts: FinanceAccountWithBalance[];
  recent: FinanceJournalRow[];
  onEdit: (row: FinanceJournalRow) => void;
  onNewIncome: () => void;
  onNewExpense: () => void;
  onTransfer: () => void;
}) {
  const activeAccounts = accounts.filter((account) => !account.archivedAt);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button onClick={onNewIncome}>Доход</Button>
        <Button variant="secondary" onClick={onNewExpense}>
          Расход
        </Button>
        <Button variant="secondary" onClick={onTransfer}>
          Перевод
        </Button>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle>Счета</CardTitle>
              <CardDescription>Текущие балансы всех активных счетов.</CardDescription>
            </div>
            <Button variant="ghost" className="h-8 shrink-0 px-2 text-xs" asChild>
              <Link to="/finance/accounts">Все счета</Link>
            </Button>
          </div>
          <div className="mt-4 space-y-2">
            {activeAccounts.length === 0 ? (
              <p className="text-sm text-zinc-600">Счетов пока нет.</p>
            ) : (
              activeAccounts.map((account) => (
                <div
                  key={account.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-zinc-900">{account.name}</div>
                    <div className="text-[11px] text-zinc-500">
                      {account.currency} · {account.kind === 'credit' ? 'обязательство' : 'актив'}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono text-sm font-semibold tabular-nums text-zinc-900">
                      {financeMoney(account.balance, account.currency)}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {financeMoney(account.balanceBase, 'BYN')}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle>Последние операции</CardTitle>
              <CardDescription>Пять последних движений по счетам.</CardDescription>
            </div>
            <Button variant="ghost" className="h-8 shrink-0 px-2 text-xs" asChild>
              <Link to="/finance/operations">Все операции</Link>
            </Button>
          </div>
          <div className="mt-4 space-y-2">
            {recent.length === 0 ? (
              <p className="text-sm text-zinc-600">Операций пока нет.</p>
            ) : (
              recent.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => onEdit(row)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-zinc-200 px-3 py-2 text-left transition-colors hover:border-emerald-300"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-zinc-900">{row.title}</div>
                    <div className="text-[11px] text-zinc-500">
                      {formatDate(row.date)}
                      {row.subtitle ? ` · ${row.subtitle}` : ''}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono text-sm font-semibold tabular-nums text-zinc-900">
                      {financeMoney(row.amount, row.currency)}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {financeMoney(row.baseAmount, 'BYN')}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
