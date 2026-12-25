import { useSignalDesign } from '@/lib/design';
import { Link, Navigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';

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
  icon: ReactNode;
}

const SET_ICONS: Record<
  | 'general'
  | 'security'
  | 'interface'
  | 'trading'
  | 'finance'
  | 'deepseek'
  | 'strategies'
  | 'viber',
  ReactNode
> = {
  general: (
    <>
      <path d="M4 7h9M18 7h2M4 12h4M13 12h7M4 17h11" />
      <circle cx="15.5" cy="7" r="2.1" />
      <circle cx="10.5" cy="12" r="2.1" />
      <circle cx="17.5" cy="17" r="2.1" />
    </>
  ),
  security: (
    <>
      <path d="M12 3.5l7 2.5v5.5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </>
  ),
  interface: (
    <>
      <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2.3-1 2.3-2.2 0-.6-.2-1.1-.5-1.5-.3-.4-.5-.9-.5-1.4 0-1.2 1-2.1 2.2-2.1h1.8a3.2 3.2 0 0 0 3.2-3.2c0-3.8-3.8-6.6-8.5-6.6z" />
      <circle cx="7.8" cy="11.6" r="1" />
      <circle cx="10.2" cy="7.8" r="1" />
      <circle cx="14.2" cy="7.6" r="1" />
    </>
  ),
  trading: (
    <>
      <path d="M4 19.5h16" />
      <path d="M6 16l4-5 3.5 3L18 7" />
      <circle cx="18" cy="7" r="1.3" fill="currentColor" />
    </>
  ),
  finance: (
    <>
      <rect x="4" y="6.5" width="16" height="12" rx="2.5" />
      <path d="M4 10h16" />
      <circle cx="16" cy="14" r="1" fill="currentColor" />
    </>
  ),
  deepseek: (
    <>
      <path d="M11 4l1.4 3.8L16 9.2l-3.6 1.4L11 14.4 9.6 10.6 6 9.2l3.6-1.4z" />
      <path d="M18 13.5l.8 2.1 2.2.9-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.9z" />
      <path d="M5.5 16.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" />
    </>
  ),
  strategies: (
    <>
      <path d="M12 3.5l8.5 4.6L12 12.7 3.5 8.1z" />
      <path d="M3.5 12.2L12 16.8l8.5-4.6M3.5 16l8.5 4.6L20.5 16" />
    </>
  ),
  viber: (
    <>
      <path d="M4 5.5h16v11H9l-5 4z" />
      <path d="M8 10h8M8 13h5" />
    </>
  ),
};

const primaryItems: readonly SettingsNavItem[] = [
  { section: 'general', to: '/settings/general', label: 'Общие', icon: SET_ICONS.general },
  {
    section: 'security',
    to: '/settings/security',
    label: 'Безопасность',
    icon: SET_ICONS.security,
  },
  {
    section: 'interface',
    to: '/settings/interface',
    label: 'Интерфейс',
    icon: SET_ICONS.interface,
  },
  { section: 'trading', to: '/settings/trading', label: 'Trading', icon: SET_ICONS.trading },
  {
    section: 'finance',
    to: '/settings/finance',
    label: 'Финансы и курсы',
    icon: SET_ICONS.finance,
  },
  { section: 'ai', to: '/settings/ai', label: 'DeepSeek', icon: SET_ICONS.deepseek },
  {
    section: 'strategies',
    to: '/settings/strategies',
    label: 'Стратегии',
    icon: SET_ICONS.strategies,
  },
  { section: 'viber', to: '/settings/viber', label: 'ViberBot', icon: SET_ICONS.viber },
];

const secondaryItems: readonly SettingsNavItem[] = [
  {
    section: 'accounts',
    to: '/settings/accounts',
    label: 'Счета',
    icon: (
      <>
        <rect x="3.5" y="6" width="17" height="13" rx="3" />
        <path d="M3.5 10h17M16 14.5h1.5" />
      </>
    ),
  },
  {
    section: 'tokens',
    to: '/settings/tokens',
    label: 'Токены',
    icon: (
      <path d="m12 3.5 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3.5Z" />
    ),
  },
  {
    section: 'market',
    to: '/settings/market',
    label: 'Рынок и графики',
    icon: (
      <>
        <path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12V3.5Z" />
        <path d="M14.5 3.8A8.5 8.5 0 0 1 20.2 9.5H14.5V3.8Z" />
      </>
    ),
  },
  {
    section: 'bots',
    to: '/settings/bots',
    label: 'Роботы',
    icon: (
      <>
        <rect x="4.5" y="7" width="15" height="11.5" rx="3" />
        <path d="M12 3.5V7M8.5 12h.01M15.5 12h.01M9.5 15.5h5" />
      </>
    ),
  },
  {
    section: 'accounting',
    to: '/settings/accounting',
    label: 'Учёт и отчёты',
    icon: (
      <>
        <path d="M5 20V11M11 20V4M17 20v-6M3 20h18" />
      </>
    ),
  },
  {
    section: 'tasks',
    to: '/settings/tasks',
    label: 'Задачи и заметки',
    icon: (
      <>
        <path d="M9 6h11M9 12h11M9 18h11" />
        <path d="m3.5 6 1.2 1.2L7.5 4.5M3.5 12l1.2 1.2L7.5 10.5M3.5 18l1.2 1.2L7.5 16.5" />
      </>
    ),
  },
  {
    section: 'notifications',
    to: '/settings/notifications',
    label: 'Уведомления',
    icon: (
      <>
        <path d="M18 8.5a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </>
    ),
  },
  {
    section: 'audit',
    to: '/settings/audit',
    label: 'Аудит',
    icon: (
      <>
        <rect x="5" y="4" width="14" height="16.5" rx="2.5" />
        <path d="M9 8.5h6M9 12h6M9 15.5h4" />
      </>
    ),
  },
  {
    section: 'system',
    to: '/settings/system',
    label: 'Система',
    icon: <path d="M3.5 12h4l2-5 4 10 2-5h5" />,
  },
  {
    section: 'data-quality',
    to: '/settings/data-quality',
    label: 'Качество данных',
    icon: (
      <>
        <path d="M4 5.5h16M4 12h9M4 18.5h6" />
        <path d="m15 17 2 2 4-4.5" />
      </>
    ),
  },
  {
    section: 'data',
    to: '/settings/data',
    label: 'Данные',
    icon: (
      <>
        <path d="M12 15.5V4.5M8.5 8 12 4.5 15.5 8" />
        <path d="M4.5 14.5v3A2.5 2.5 0 0 0 7 20h10a2.5 2.5 0 0 0 2.5-2.5v-3" />
      </>
    ),
  },
  {
    section: 'export',
    to: '/settings/export',
    label: 'Экспорт',
    icon: (
      <>
        <path d="M12 3.5v11" />
        <path d="m7.5 10 4.5 4.5 4.5-4.5" />
        <path d="M5 20.5h14" />
      </>
    ),
  },
  {
    section: 'diagnostics',
    to: '/settings/diagnostics',
    label: 'Диагностика',
    icon: <path d="M4 8h13M14 5l3 3-3 3M20 16H7M10 13l-3 3 3 3" />,
  },
];

const allItems: readonly SettingsNavItem[] = [...primaryItems, ...secondaryItems];

function SetIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      className="fa-set-ic-svg"
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function SettingsNavLink({
  item,
  active,
  secondary = false,
}: {
  item: SettingsNavItem;
  active: boolean;
  secondary?: boolean;
}) {
  return (
    <Link
      to={item.to}
      className={`fa-set-item${active ? ' active' : ''}${secondary ? ' fa-set-item--secondary' : ''}`}
      data-set-section={item.section}
      aria-current={active ? 'page' : undefined}
    >
      <span className="fa-set-ic">
        <SetIcon>{item.icon}</SetIcon>
      </span>
      <span className="fa-set-label">{item.label}</span>
    </Link>
  );
}

/**
 * Scoped helpers for the ported mock classes:
 * - restores mock button styling that the mock base reset (button reset specificity) wins over,
 * - lets the mock heading win over the UI 2.0 #main h1 rule,
 * - keeps the 21-item nav usable (sticky scroll on desktop, row on mobile).
 */
const FRAME_CSS = `
html[data-design='signal'][data-ui='v2'] #main .fa-page h1.display-title {
  color: var(--ink) !important;
  font-family: var(--font-display) !important;
  font-size: 29px !important;
  font-weight: 300 !important;
  letter-spacing: -0.03em !important;
  line-height: 1.05 !important;
}
html[data-design='signal'] .fa-page .fa-set-nav {
  top: 78px;
  max-height: calc(100dvh - 180px);
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
}
html[data-design='signal'] .fa-page .fa-set-divider {
  height: 1px;
  margin: 6px 4px;
  background: var(--line);
  flex: none;
}
html[data-design='signal'] .fa-page .fa-set-item--secondary {
  min-height: 34px;
  font-size: 11.5px;
}
html[data-design='signal'] .fa-page .fa-set-item--secondary .fa-set-ic {
  width: 24px;
  height: 24px;
  border-radius: 8px;
}
html[data-design='signal'] .fa-page .fa-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink-2);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  text-decoration: none;
  text-align: center;
  vertical-align: middle;
  cursor: pointer;
}
html[data-design='signal'] .fa-page .fa-btn:hover {
  border-color: var(--line-strong);
  color: var(--ink);
  background: var(--surface-soft);
}
html[data-design='signal'] .fa-page .fa-btn.primary {
  background: var(--cobalt);
  border-color: var(--cobalt);
  color: #fff;
}
html[data-design='signal'] .fa-page .fa-btn.primary:hover {
  background: var(--cobalt-deep);
  border-color: var(--cobalt-deep);
  color: #fff;
}
html[data-design='signal'] .fa-page .fa-btn.soft {
  background: var(--cobalt-soft);
  border-color: transparent;
  color: var(--cobalt);
}
html[data-design='signal'] .fa-page .fa-btn.sm {
  height: 28px;
  padding: 0 9px;
  border-radius: 8px;
  font-size: 11.5px;
}
html[data-design='signal'] .fa-page .fa-btn.icon {
  width: 30px;
  padding: 0;
}
html[data-design='signal'] .fa-page .fa-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
html[data-design='signal'] .fa-page .fa-switch {
  width: 38px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: var(--line-strong);
  position: relative;
  flex: none;
  transition: background 0.15s;
}
html[data-design='signal'] .fa-page .fa-switch:after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18);
  transition: transform 0.15s;
}
html[data-design='signal'] .fa-page .fa-switch[aria-checked='true'] {
  background: var(--cobalt);
}
html[data-design='signal'] .fa-page .fa-switch[aria-checked='true']:after {
  transform: translateX(16px);
}
html[data-design='signal'] .fa-page .fa-switch:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
html[data-design='signal'] .fa-page .fa-pill {
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--surface);
  color: var(--muted);
  font-family: inherit;
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  cursor: pointer;
}
html[data-design='signal'] .fa-page .fa-pill:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}
html[data-design='signal'] .fa-page .fa-pill.active {
  background: var(--cobalt-soft);
  border-color: transparent;
  color: var(--ink);
  font-weight: 500;
}
html[data-design='signal'] .fa-page .fa-theme-tile {
  border: 1.5px solid var(--line);
  border-radius: 11px;
  padding: 9px;
  text-align: left;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
html[data-design='signal'] .fa-page .fa-theme-tile.active {
  border-color: var(--cobalt);
  box-shadow: 0 0 0 3px var(--cobalt-soft);
}
html[data-design='signal'] .fa-page .fa-swatch {
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 50%;
  border: 2px solid var(--surface);
  box-shadow: 0 0 0 1px var(--line-strong);
  cursor: pointer;
}
html[data-design='signal'] .fa-page .fa-swatch.active {
  box-shadow: 0 0 0 2px var(--cobalt);
}
html[data-design='signal'] .fa-page .fa-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 11px;
  font-family: inherit;
  font-size: 12.5px;
  color: var(--muted);
  white-space: nowrap;
  border: 0;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  text-decoration: none;
  background: transparent;
  cursor: pointer;
}
html[data-design='signal'] .fa-page .fa-tab:hover {
  color: var(--ink);
}
html[data-design='signal'] .fa-page .fa-tab.active {
  color: var(--ink);
  font-weight: 500;
  border-bottom-color: var(--cobalt);
}
html[data-design='signal'] .fa-page .fa-select {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23677389' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9.5l6 6 6-6'/%3E%3C/svg%3E") !important;
  background-repeat: no-repeat !important;
  background-position: right 10px center !important;
  background-size: 12px 12px !important;
}
html[data-design='signal'] .fa-page .fa-input[type='checkbox'] {
  width: 15px;
  height: 15px;
  padding: 0;
  border-radius: 4px;
  accent-color: var(--cobalt);
}
html[data-design='signal'] .fa-page input[type='color'].fa-swatch {
  -webkit-appearance: none;
  appearance: none;
  padding: 0;
  overflow: hidden;
}
html[data-design='signal'] .fa-page input[type='color'].fa-swatch::-webkit-color-swatch-wrapper {
  padding: 0;
}
html[data-design='signal'] .fa-page input[type='color'].fa-swatch::-webkit-color-swatch {
  border: 0;
  border-radius: 50%;
}
@media (max-width: 760px) {
  html[data-design='signal'] .fa-page .fa-settings-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  html[data-design='signal'] .fa-page .fa-set-nav {
    position: static;
    max-height: none;
    flex-direction: row;
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    padding: 4px;
    border-radius: 12px;
  }
  html[data-design='signal'] .fa-page .fa-set-item,
  html[data-design='signal'] .fa-page .fa-set-item--secondary {
    flex: none;
    min-height: 34px;
    padding: 0 9px;
    gap: 6px;
    font-size: 11.5px;
  }
  html[data-design='signal'] .fa-page .fa-set-divider {
    display: none;
  }
  html[data-design='signal'] .fa-page .fa-set-ic {
    width: 24px;
    height: 24px;
    border-radius: 8px;
  }
  html[data-design='signal'] .fa-page .fa-set-panel {
    padding: 14px 14px 16px;
    border-radius: 12px;
  }
  html[data-design='signal'] .fa-page .fa-set-row {
    flex-wrap: wrap;
    gap: 8px 16px;
  }
  html[data-design='signal'] .fa-page .fa-set-control {
    max-width: 100%;
    justify-content: flex-start;
  }
  html[data-design='signal'] .fa-page .fa-set-panel > h2 {
    font-size: 19px;
  }
  html[data-design='signal'] .fa-page .fa-theme-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  html[data-design='signal'] .fa-page .fa-form-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  html[data-design='signal'] .fa-page .fa-param-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  html[data-design='signal'] .fa-page .fa-table-wrap {
    overflow-x: auto;
  }
}
`;

export function SignalSettingsFrame({
  section,
  children,
}: {
  section: SettingsSection | 'hub';
  children: ReactNode;
}) {
  const currentLabel = allItems.find((item) => item.section === section)?.label;
  return (
    <div className="fa-page">
      <style>{FRAME_CSS}</style>
      <div className="view-head">
        <div>
          <div className="eyebrow">Settings</div>
          <h1 className="display-title">Настройки</h1>
        </div>
        <div className="head-meta">{currentLabel ?? ''}</div>
      </div>
      <div className="fa-settings-layout">
        <nav className="fa-set-nav" aria-label="Разделы настроек">
          {primaryItems.map((item) => (
            <SettingsNavLink key={item.section} item={item} active={item.section === section} />
          ))}
          <div className="fa-set-divider" aria-hidden="true" />
          {secondaryItems.map((item) => (
            <SettingsNavLink
              key={item.section}
              item={item}
              active={item.section === section}
              secondary
            />
          ))}
        </nav>
        <section className="fa-set-panel">{children}</section>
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
