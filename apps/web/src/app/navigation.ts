import type { NavIconName } from '@/components/nav-icon';

export type MainRoute = '/dashboard' | '/trading' | '/finance' | '/workspace' | '/settings';

export interface MainNavigationItem {
  to: MainRoute;
  label: string;
  icon: NavIconName;
}

export const mainNavigation: readonly MainNavigationItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/trading', label: 'Trading', icon: 'trading' },
  { to: '/finance', label: 'Finance', icon: 'wallet' },
  { to: '/workspace', label: 'Workspace', icon: 'workspace' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];
