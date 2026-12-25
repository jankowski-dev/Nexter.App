import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { fetchAccounts } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useSignalDesign } from '@/lib/design';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { SignalError, SignalLoading } from './signal-settings-ui';

const accountTypeLabels: Record<string, string> = {
  wallet: 'Кошелёк',
  external: 'Внешний',
  income: 'Доход',
  expense: 'Расход',
  equity: 'Капитал',
};

export function AccountsSettingsPage() {
  const signal = useSignalDesign();
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });

  if (signal) {
    return (
      <>
        <h2>Счета</h2>
        <p>Кошельки и системные счета, создаваемые автоматически.</p>
        {accounts.isPending ? <SignalLoading label="Загружаю счета…" /> : null}
        {accounts.isError ? (
          <SignalError
            message={toRussianError(accounts.error, 'Не удалось загрузить счета')}
            onRetry={() => void accounts.refetch()}
          />
        ) : null}
        {accounts.data ? (
          <div className="fa-table-wrap">
            <table className="fa-table">
              <thead>
                <tr>
                  <th>Название</th>
                  <th>Тип</th>
                  <th>Сеть</th>
                  <th style={{ textAlign: 'right' }}>Системный</th>
                </tr>
              </thead>
              <tbody>
                {accounts.data.accounts.map((account) => (
                  <tr key={account.id}>
                    <td>{account.name}</td>
                    <td>{accountTypeLabels[account.type] ?? account.type}</td>
                    <td>{account.chainCode ?? '—'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <span className={`fa-badge ${account.isSystem ? 'info' : 'neutral'}`}>
                        {account.isSystem ? 'да' : 'нет'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Счета"
        subtitle="Кошельки и системные счета, создаваемые автоматически."
        actions={
          <Button variant="secondary" asChild>
            <Link to="/settings">Назад</Link>
          </Button>
        }
      />
      {accounts.isPending ? <LoadingRows rows={6} /> : null}
      {accounts.isError ? (
        <ErrorState
          message={toRussianError(accounts.error, 'Не удалось загрузить счета')}
          onRetry={() => void accounts.refetch()}
        />
      ) : null}
      {accounts.data ? (
        <Card>
          <CardTitle hint="Создание и переименование счетов появится в следующей итерации; текущие счета созданы bootstrap-процессом.">
            Список счетов
          </CardTitle>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                  <th className="py-2 pr-3 font-medium">Название</th>
                  <th className="py-2 pr-3 font-medium">Тип</th>
                  <th className="py-2 pr-3 font-medium">Сеть</th>
                  <th className="py-2 text-right font-medium">Системный</th>
                </tr>
              </thead>
              <tbody>
                {accounts.data.accounts.map((account) => (
                  <tr
                    key={account.id}
                    className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                  >
                    <td className="py-2 pr-3 text-zinc-800">{account.name}</td>
                    <td className="py-2 pr-3 text-zinc-600">
                      {accountTypeLabels[account.type] ?? account.type}
                    </td>
                    <td className="py-2 pr-3 text-zinc-600">{account.chainCode ?? '—'}</td>
                    <td className="py-2 text-right">
                      <Badge tone={account.isSystem ? 'info' : 'neutral'}>
                        {account.isSystem ? 'да' : 'нет'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
