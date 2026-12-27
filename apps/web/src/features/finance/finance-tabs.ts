import type { NavIconName } from '@/components/nav-icon';

export type FinanceTab = 'overview' | 'journal' | 'accounts' | 'statistics';

export const financeTabs: ReadonlyArray<{
  value: FinanceTab;
  label: string;
  icon: NavIconName;
}> = [
  { value: 'overview', label: 'Обзор', icon: 'dashboard' },
  { value: 'journal', label: 'Журнал', icon: 'operations' },
  { value: 'accounts', label: 'Счета', icon: 'finance' },
  { value: 'statistics', label: 'Статистика', icon: 'statistics' },
];
