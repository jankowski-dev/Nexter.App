import type { ReactNode } from 'react';

export type NavIconName =
  | 'dashboard'
  | 'trading'
  | 'workspace'
  | 'heart'
  | 'tasks'
  | 'testing'
  | 'crypto'
  | 'portfolio'
  | 'operations'
  | 'watchlist'
  | 'statistics'
  | 'finance'
  | 'categories'
  | 'notes'
  | 'vault'
  | 'notifications'
  | 'settings'
  | 'security'
  | 'wallet'
  | 'audit'
  | 'system'
  | 'quality'
  | 'upload'
  | 'download'
  | 'ai'
  | 'sandbox';

const icons: Record<NavIconName, ReactNode> = {
  dashboard: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  trading: (
    <>
      <path d="M4 19V5M4 19h16" />
      <path d="m7 15 3.5-4 3 2.5L20 7" />
      <path d="M16.5 7H20v3.5" />
    </>
  ),
  workspace: (
    <>
      <rect x="3.5" y="7.5" width="17" height="12" rx="2.5" />
      <path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M3.5 12h17M10 12v2h4v-2" />
    </>
  ),
  heart: (
    <>
      <path d="M12 20s-7-4.2-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 15.8 12 20 12 20z" />
      <path d="M8 12.2h2.2l1-2 1.6 4 1-2H16" />
    </>
  ),
  tasks: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="m3.5 6 1.2 1.2L7.5 4.5M3.5 12l1.2 1.2L7.5 10.5M3.5 18l1.2 1.2L7.5 16.5" />
    </>
  ),
  testing: (
    <>
      <rect x="4.5" y="7" width="15" height="11.5" rx="3" />
      <path d="M12 3.5V7M8.5 12h.01M15.5 12h.01M9.5 15.5h5" />
    </>
  ),
  crypto: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.5 7.5h4a2.25 2.25 0 0 1 0 4.5h-4m0-4.5v9m0-4.5h4.5a2.25 2.25 0 0 1 0 4.5H9.5M11 5.5v2M13.5 5.5v2M11 16.5v2M13.5 16.5v2" />
    </>
  ),
  portfolio: (
    <>
      <path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12V3.5Z" />
      <path d="M14.5 3.8A8.5 8.5 0 0 1 20.2 9.5H14.5V3.8Z" />
    </>
  ),
  operations: (
    <>
      <path d="M4 8h13M14 5l3 3-3 3M20 16H7M10 13l-3 3 3 3" />
    </>
  ),
  watchlist: (
    <>
      <path d="m12 3.5 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3.5Z" />
    </>
  ),
  statistics: (
    <>
      <path d="M5 20V11M11 20V4M17 20v-6M3 20h18" />
    </>
  ),
  finance: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M3 10h18M7 15h3" />
    </>
  ),
  categories: (
    <>
      <path d="M20 13 12.5 20.5a2 2 0 0 1-2.8 0L3.5 14.3V4h10.3l6.2 6.2a2 2 0 0 1 0 2.8Z" />
      <circle cx="8" cy="8.5" r="1.4" />
    </>
  ),
  notes: (
    <>
      <path d="M6 4h10.5A2.5 2.5 0 0 1 19 6.5V20H8.5A2.5 2.5 0 0 1 6 17.5V4Z" />
      <path d="M9 4v16M12 8h4M12 12h4" />
    </>
  ),
  vault: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2" />
    </>
  ),
  notifications: (
    <>
      <path d="M18 8.5a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  security: (
    <>
      <path d="M12 3.5 19 6v5.2c0 4.4-2.8 7.6-7 9.3-4.2-1.7-7-4.9-7-9.3V6l7-2.5Z" />
      <path d="m9 12 2 2 4-4.5" />
    </>
  ),
  wallet: (
    <>
      <rect x="3.5" y="6" width="17" height="13" rx="3" />
      <path d="M3.5 10h17M16 14.5h1.5" />
    </>
  ),
  audit: (
    <>
      <rect x="5" y="4" width="14" height="16.5" rx="2.5" />
      <path d="M9 8.5h6M9 12h6M9 15.5h4" />
    </>
  ),
  system: (
    <>
      <path d="M3.5 12h4l2-5 4 10 2-5h5" />
    </>
  ),
  quality: (
    <>
      <path d="M4 5.5h16M4 12h9M4 18.5h6" />
      <path d="m15 17 2 2 4-4.5" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15.5V4.5M8.5 8 12 4.5 15.5 8" />
      <path d="M4.5 14.5v3A2.5 2.5 0 0 0 7 20h10a2.5 2.5 0 0 0 2.5-2.5v-3" />
    </>
  ),
  ai: (
    <>
      <path d="M12 3.5 13.8 8l4.5 1.8-4.5 1.8L12 16l-1.8-4.4L5.7 9.8 10.2 8 12 3.5Z" />
      <path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" />
    </>
  ),
  download: (
    <>
      <path d="M12 3.5v11" />
      <path d="m7.5 10 4.5 4.5 4.5-4.5" />
      <path d="M5 20.5h14" />
    </>
  ),
  sandbox: (
    <>
      <path d="M9.5 3.5h5M11 3.5v6.2L5.6 18a2 2 0 0 0 1.7 3h9.4a2 2 0 0 0 1.7-3L13 9.7V3.5" />
      <path d="M8 14.5h8" />
      <circle cx="10.5" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  settings: (
    <>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
};

export function NavIcon({
  name,
  className = 'h-4 w-4',
}: {
  name: NavIconName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icons[name]}
    </svg>
  );
}
