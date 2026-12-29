import type { NavIconName } from '@/components/nav-icon';
import { isHealthEnabled } from '@/features/health/health-flag';

export type MainRoute =
  | '/dashboard'
  | '/trading'
  | '/finance'
  | '/tasks'
  | '/notes'
  | '/secrets'
  | '/files'
  | '/health'
  | '/settings';

export interface MainNavigationItem {
  to: MainRoute;
  label: string;
  icon: NavIconName;
}

export const mainNavigation: readonly MainNavigationItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/trading', label: 'Trading', icon: 'trading' },
  { to: '/finance', label: 'Finance', icon: 'wallet' },
  { to: '/tasks', label: 'Tasks', icon: 'tasks' },
  { to: '/notes', label: 'Notes', icon: 'notes' },
  { to: '/secrets', label: 'Secrets', icon: 'vault' },
  { to: '/files', label: 'Files', icon: 'files' },
  { to: '/health', label: 'Здоровье', icon: 'heart' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];

/** Health stays in the static map but is exposed only when the server flag is true. */
export function visibleMainNavigation(
  healthEnabled: boolean = isHealthEnabled(),
): readonly MainNavigationItem[] {
  if (healthEnabled) return mainNavigation;
  return mainNavigation.filter((item) => item.to !== '/health');
}
