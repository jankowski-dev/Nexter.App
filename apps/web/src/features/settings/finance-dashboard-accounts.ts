import type { FinanceAccountKind } from '@nexter/contracts';

export const financeDashboardAccountKindLabels: Record<FinanceAccountKind, string> = {
  cash: 'Наличные',
  card: 'Карта',
  bank: 'Банк',
  savings: 'Сбережения',
  investment: 'Инвестиции',
  credit: 'Кредит',
};

/** Toggle one account id without mutating the input array. */
export function toggleDashboardAccountId(ids: readonly string[], accountId: string): string[] {
  return ids.includes(accountId) ? ids.filter((id) => id !== accountId) : [...ids, accountId];
}
