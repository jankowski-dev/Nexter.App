import { Decimal } from 'decimal.js';
import type { FinanceAccountWithBalance } from '@nexter/contracts';
import { financeMoney } from './finance-view-model';

function balanceTone(balance: string): string {
  const value = new Decimal(balance);
  if (value.gt(0)) return 'fin-account-balance fin-account-balance--positive';
  if (value.lt(0)) return 'fin-account-balance fin-account-balance--negative';
  return 'fin-account-balance fin-account-balance--neutral';
}

export function FinanceAccountOption({
  account,
}: {
  account: Pick<FinanceAccountWithBalance, 'name' | 'currency' | 'balance'>;
}) {
  return (
    <span className="fin-account-option">
      <span className="fin-account-option-name">{account.name}</span>
      <span className={balanceTone(account.balance)}>
        {financeMoney(account.balance, account.currency)}
      </span>
    </span>
  );
}
