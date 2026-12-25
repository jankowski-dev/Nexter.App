import { NavIcon, type NavIconName } from '@/components/nav-icon';
import { useSignalDesign } from '@/lib/design';
import { cn } from '@/lib/utils';
import { Link, Navigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import './signal-settings.css';

export type SettingsSection =
  | 'general'
  | 'security'
  | 'interface'
  | 'trading'
  | 'finance'
  | 'ai'
  | 'strategies'
  | 'viber'
  | 'accounts'
  | 'tokens'
  | 'market'
  | 'bots'
  | 'accounting'
  | 'tasks'
  | 'notifications'
  | 'audit'
  | 'system'
  | 'data-quality'
  | 'data'
  | 'export'
  | 'diagnostics';

interface SettingsNavItem {
  section: SettingsSection;
  to: string;
  label: string;
  icon: NavIconName;
}

const primaryItems: readonly SettingsNavItem[] = [
  { section: 'general', to: '/settings/general', label: 'Общие', icon: 'settings' },
  { section: 'security', to: '/settings/security', label: 'Безопасность', icon: 'security' },
  { section: 'interface', to: '/settings/interface', label: 'Интерфейс', icon: 'settings' },
  { section: 'trading', to: '/settings/trading', label: 'Trading', icon: 'trading' },
  { section: 'finance', to: '/settings/finance', label: 'Финансы и курсы', icon: 'finance' },
  { section: 'ai', to: '/settings/ai', label: 'DeepSeek', icon: 'ai' },
  { section: 'strategies', to: '/settings/strategies', label: 'Стратегии', icon: 'workspace' },
  { section: 'viber', to: '/settings/viber', label: 'ViberBot', icon: 'notifications' },
];

const secondaryItems: readonly SettingsNavItem[] = [
  { section: 'accounts', to: '/settings/accounts', label: 'Счета', icon: 'wallet' },
  { section: 'tokens', to: '/settings/tokens', label: 'Токены', icon: 'watchlist' },
  { section: 'market', to: '/settings/market', label: 'Рынок и графики', icon: 'portfolio' },
  { section: 'bots', to: '/settings/bots', label: 'Роботы', icon: 'testing' },
  { section: 'accounting', to: '/settings/accounting', label: 'Учёт и отчёты', icon: 'statistics' },
  { section: 'tasks', to: '/settings/tasks', label: 'Задачи и заметки', icon: 'tasks' },
  {
    section: 'notifications',
    to: '/settings/notifications',
    label: 'Уведомления',
    icon: 'notifications',
  },
  { section: 'audit', to: '/settings/audit', label: 'Аудит', icon: 'audit' },
  { section: 'system', to: '/settings/system', label: 'Система', icon: 'system' },
  {
    section: 'data-quality',
    to: '/settings/data-quality',
    label: 'Качество данных',
    icon: 'quality',
  },
  { section: 'data', to: '/settings/data', label: 'Данные', icon: 'upload' },
  { section: 'export', to: '/settings/export', label: 'Экспорт', icon: 'download' },
  { section: 'diagnostics', to: '/settings/diagnostics', label: 'Диагностика', icon: 'operations' },
];

const allItems: readonly SettingsNavItem[] = [...primaryItems, ...secondaryItems];

function SettingsNavLink({ item, active }: { item: SettingsNavItem; active: boolean }) {
  return (
    <Link
      to={item.to}
      className={cn('sig-set-item', active && 'is-active')}
      aria-current={active ? 'page' : undefined}
    >
      <span className="sig-set-icon">
        <NavIcon name={item.icon} className="h-4 w-4" />
      </span>
      <span className="sig-set-label">{item.label}</span>
    </Link>
  );
}

export function SignalSettingsFrame({
  section,
  children,
}: {
  section: SettingsSection | 'hub';
  children: ReactNode;
}) {
  const currentLabel = allItems.find((item) => item.section === section)?.label;
  return (
    <div className="sig-settings-frame">
      <div className="sig-page-head">
        <div>
          <div className="sig-eyebrow">Settings</div>
          <h1 className="sig-display-title">Настройки</h1>
        </div>
        {currentLabel ? <span className="sig-page-head-note">{currentLabel}</span> : null}
      </div>
      <div className="sig-settings-layout">
        <nav className="sig-settings-nav" aria-label="Разделы настроек">
          <div className="sig-settings-nav-group">
            {primaryItems.map((item) => (
              <SettingsNavLink key={item.section} item={item} active={item.section === section} />
            ))}
          </div>
          <div className="sig-settings-nav-divider" />
          <div className="sig-settings-nav-caption">Ещё разделы</div>
          <div className="sig-settings-nav-group sig-settings-nav-group--secondary">
            {secondaryItems.map((item) => (
              <SettingsNavLink key={item.section} item={item} active={item.section === section} />
            ))}
          </div>
        </nav>
        <section className="sig-settings-panel">{children}</section>
      </div>
    </div>
  );
}

/**
 * Wraps a settings page in the Signal settings frame. Studio keeps the original
 * standalone page. `/settings` itself lands on Interface in Signal, matching the
 * approved Signal template.
 */
export function SettingsRouteFrame({
  section,
  children,
}: {
  section: SettingsSection | 'hub';
  children: ReactNode;
}) {
  const signal = useSignalDesign();
  if (!signal) return <>{children}</>;
  if (section === 'hub') {
    return <Navigate to="/settings/interface" replace />;
  }
  return <SignalSettingsFrame section={section}>{children}</SignalSettingsFrame>;
}
