export type FinanceTab = 'overview' | 'operations' | 'accounts' | 'categories' | 'statistics';

export const financeTabs: ReadonlyArray<{ value: FinanceTab; label: string }> = [
  { value: 'overview', label: 'Обзор' },
  { value: 'operations', label: 'Операции' },
  { value: 'accounts', label: 'Счета' },
  { value: 'categories', label: 'Категории' },
  { value: 'statistics', label: 'Статистика' },
];
