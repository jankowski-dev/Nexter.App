import type { NavIconName } from '@/components/nav-icon';

export type TradingTab =
  'overview' | 'tokens' | 'orders' | 'journal' | 'statistics' | 'robots' | 'sandbox';

export const tradingTabs: ReadonlyArray<{
  value: TradingTab;
  label: string;
  icon: NavIconName;
}> = [
  { value: 'overview', label: 'Обзор', icon: 'dashboard' },
  { value: 'tokens', label: 'Токены', icon: 'watchlist' },
  { value: 'orders', label: 'Ордера', icon: 'operations' },
  { value: 'journal', label: 'Журнал', icon: 'operations' },
  { value: 'statistics', label: 'Статистика', icon: 'statistics' },
  { value: 'robots', label: 'Роботы', icon: 'testing' },
  { value: 'sandbox', label: 'Песочница', icon: 'sandbox' },
];
