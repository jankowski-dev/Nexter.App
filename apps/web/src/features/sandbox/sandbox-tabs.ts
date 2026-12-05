import type { NavIconName } from '@/components/nav-icon';

export type SandboxTab = 'strategies' | 'replay';

export const sandboxTabs: ReadonlyArray<{
  value: SandboxTab;
  label: string;
  icon: NavIconName;
}> = [
  { value: 'strategies', label: 'Стратегии', icon: 'statistics' },
  { value: 'replay', label: 'Прогон', icon: 'statistics' },
];

export const SANDBOX_PATH = '/trading/sandbox' as const;

/**
 * `Прогон` is the default factory landing tab. `#strategies` stays
 * deep-linkable; old live hashes fall back to `#replay`.
 */
export function sandboxTabFromHash(hash: string | undefined): SandboxTab {
  return hash === '#strategies' ? 'strategies' : 'replay';
}

export function sandboxHashForTab(tab: SandboxTab): string {
  return `#${tab}`;
}
