import { fetchAccounts } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { useQuery } from '@tanstack/react-query';
import { SignalError, SignalLoading } from './signal-settings-ui';

const accountTypeLabels: Record<string, string> = {
  wallet: 'Кошелёк',
  external: 'Внешний',
  income: 'Доход',
  expense: 'Расход',
  equity: 'Капитал',
};

export function AccountsSettingsPage() {
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });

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
