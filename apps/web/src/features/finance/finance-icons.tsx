import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

const ICONS = {
  grid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </>
  ),
  chart: (
    <>
      <path d="M4 19V5M4 19h16M7 15l3.5-4 3 2L20 7" />
      <path d="M16.5 7H20v3.5" />
    </>
  ),
  wallet: (
    <>
      <path d="M20 12V8a2 2 0 0 0-2-2H5a2 2 0 0 1 0-4h13v4" />
      <path d="M3 6v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4" />
      <path d="M16 12a2 2 0 0 0 0 4h5v-4Z" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  sort: <path d="M8 5v14M5 8l3-3 3 3M16 19V5M13 16l3 3 3-3" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronLeft: <path d="m15 6-6 6 6 6" />,
  chevronRight: <path d="m9 6 6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  arrowUp: <path d="M12 19V5M6 11l6-6 6 6" />,
  arrowDown: <path d="M12 5v14M6 13l6 6 6-6" />,
  swap: <path d="M4 8h13M14 5l3 3-3 3M20 16H7M10 13l-3 3 3 3" />,
  calendar: (
    <>
      <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
      <path d="M8 3.5v4M16 3.5v4M3.5 10h17" />
    </>
  ),
  card: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M3 9.5h18M7 14.5h4" />
    </>
  ),
  cash: (
    <>
      <rect x="3" y="6.5" width="18" height="11" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.5 9.5h.01M17.5 14.5h.01" />
    </>
  ),
  bank: (
    <>
      <path d="M4 20h16M4 10l8-5 8 5H4Z" />
      <path d="M6 20V10M10 20V10M14 20V10M18 20V10" />
    </>
  ),
  credit: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M3 9.5h18M8 15.5h8" />
    </>
  ),
  invest: (
    <>
      <path d="M4 19V5M4 19h16" />
      <path d="m7 15 3.5-3.5 3 3L20 8" />
      <path d="M20 12V8h-4" />
    </>
  ),
  savings: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="3" />
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 10.2v3.6M10.2 12h3.6" />
    </>
  ),
  pencil: (
    <>
      <path d="m4 20 4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z" />
      <path d="m13.5 7.5 3 3" />
    </>
  ),
  archive: (
    <>
      <path d="M4 7h16v13H4Z" />
      <path d="M3 4h18v3H3ZM9.5 11h5" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.9-4M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.9 4M20 20v-4h-4" />
    </>
  ),
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  folder: (
    <path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h4l2 2h6a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H6a2.5 2.5 0 0 1-2.5-2.5V7.5Z" />
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </>
  ),
  trend: (
    <>
      <path d="m3 17 6-6 4 4 8-8" />
      <path d="M15 7h6v6" />
    </>
  ),
  repeat: <path d="m17 2 4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4M21 13v3a2 2 0 0 1-2 2H3" />,
  alert: (
    <>
      <path d="M12 3 2.5 20h19Z" />
      <path d="M12 9v5M12 17h.01" />
    </>
  ),
  cart: (
    <>
      <circle cx="9" cy="20" r="1.4" />
      <circle cx="17" cy="20" r="1.4" />
      <path d="M3 4h2l2.2 11h11.3l2-8H6" />
    </>
  ),
} as const satisfies Record<string, ReactNode>;

export type FinanceIconName = keyof typeof ICONS;

export function FinanceIcon({ name, className }: { name: FinanceIconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn(
        'h-[18px] w-[18px] shrink-0 fill-none stroke-current stroke-[1.8] [stroke-linecap:round] [stroke-linejoin:round]',
        className,
      )}
    >
      {ICONS[name]}
    </svg>
  );
}

export const accountKindIcon: Record<string, FinanceIconName> = {
  cash: 'cash',
  card: 'card',
  bank: 'bank',
  savings: 'savings',
  investment: 'invest',
  credit: 'credit',
};
