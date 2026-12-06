import type { NavIconName } from '@/components/nav-icon';

export type FinanceTab = 'overview' | 'operations' | 'accounts' | 'categories' | 'statistics';

export const financeTabs: ReadonlyArray<{
  value: FinanceTab;
  label: string;
  icon: NavIconName;
}> = [
  { value: 'overview', label: 'Обзор', icon: 'dashboard' },
  { value: 'operations', label: 'Операции', icon: 'operations' },
  { value: 'accounts', label: 'Счета', icon: 'finance' },
  { value: 'categories', label: 'Категории', icon: 'categories' },
  { value: 'statistics', label: 'Статистика', icon: 'statistics' },
];
