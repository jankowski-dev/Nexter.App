import type { HealthHabitIcon } from '@nexter/contracts';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

const ICON_PATHS = {
  heart: <path d="M12 20s-7-4.2-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 15.8 12 20 12 20z" />,
  pulse: (
    <>
      <path d="M3 12h4l2-5 4 10 2.5-6 1.5 3h4" />
    </>
  ),
  apple: (
    <>
      <path d="M12 7c-2-2-6-1.5-6 3 0 4 3 8 5 9 1 0 1-.5 2-.5s1 .5 2 .5c2-1 5-5 5-9 0-4.5-4-5-6-3z" />
      <path d="M12 7c0-2 1-3.5 3-4" />
    </>
  ),
  bowl: (
    <>
      <path d="M4 12h16a8 8 0 0 1-16 0z" />
      <path d="M8 12c0-3 1.5-5 4-5s4 2 4 5" />
      <path d="M9 20h6" />
    </>
  ),
  utensils: (
    <>
      <path d="M6 3v7a2 2 0 0 0 4 0V3M8 10v11M16 3v18M16 3c2 1.5 3 3.5 3 6v3h-3" />
    </>
  ),
  dumbbell: (
    <>
      <path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12" />
    </>
  ),
  flame: (
    <>
      <path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-5 .5 1.5 1.5 2 2.5 2.5C11.5 8 12 5.5 12 3z" />
    </>
  ),
  moon: <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z" />,
  drop: <path d="M12 3.5c3.2 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2.8-6 6-10z" />,
  book: (
    <>
      <path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z" />
      <path d="M5 5.5v15" />
      <path d="M9 7.5h6" />
    </>
  ),
  walk: (
    <>
      <circle cx="13" cy="4.5" r="1.8" />
      <path d="M10 20l2-5-2.5-3.5L11 8l2.5 2 2.5 1.5M9 12l-2 3M14.5 15l2 5" />
    </>
  ),
  meditation: (
    <>
      <circle cx="12" cy="5" r="1.8" />
      <path d="M12 8v5M7 10.5l5 2.5 5-2.5M7.5 19l4.5-3 4.5 3M6 15.5l6 1 6-1" />
    </>
  ),
  phoneOff: (
    <>
      <rect x="7.5" y="3" width="9" height="18" rx="2.2" />
      <path d="M10.5 18h3" />
      <path d="M3.5 3.5l17 17" />
    </>
  ),
  run: (
    <>
      <circle cx="14.5" cy="4.5" r="1.8" />
      <path d="M8 20l2.5-5-2-3 2.5-3 3 2 3 1M10 19l5-5 3 4M5 11l3.5-2" />
    </>
  ),
  sugar: (
    <>
      <rect x="5" y="5" width="14" height="14" rx="3" />
      <path d="M8.5 8.5l7 7M15.5 8.5l-7 7" />
    </>
  ),
  stretch: (
    <>
      <circle cx="12" cy="4.5" r="1.8" />
      <path d="M12 8v5M6 9l6 2 6-2M9 20l3-5 3 5" />
    </>
  ),
  scale: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 9a5 5 0 0 1 8 0" />
      <path d="M12 9l2 3" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  plus: <path d="M12 5.5v13M5.5 12h13" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  trash: (
    <>
      <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9L18 7M10 11v5M14 11v5" />
    </>
  ),
  pencil: (
    <>
      <path d="M4 20l4.5-1L19 8.5 15.5 5 5 15.5z" />
      <path d="M13.5 7l3.5 3.5" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 0 1-13.7 5.7M4 12a8 8 0 0 1 13.7-5.7" />
      <path d="M18 3.5v3.8h-3.8M6 20.5v-3.8h3.8" />
    </>
  ),
  chevronLeft: <path d="M14.5 6l-6 6 6 6" />,
  chevronRight: <path d="M9.5 6l6 6-6 6" />,
  chevronDown: <path d="M6 9.5l6 6 6-6" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v6M12 7.5h.01" />
    </>
  ),
  warning: (
    <>
      <path d="M12 4l8.5 15h-17z" />
      <path d="M12 10v4M12 16.6h.01" />
    </>
  ),
  sparkles: (
    <>
      <path d="M11 4l1.4 3.8L16 9.2l-3.6 1.4L11 14.4 9.6 10.6 6 9.2l3.6-1.4z" />
      <path d="M18 13.5l.8 2.1 2.2.9-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.9z" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14" rx="2.2" />
      <path d="M4 10h16M8 3.5v4M16 3.5v4" />
    </>
  ),
  note: (
    <>
      <path d="M6 3.5h8l4 4v13H6z" />
      <path d="M14 3.5v4.5h4.5" />
      <path d="M9 12.5h6.5M9 16h4.5" />
    </>
  ),
  layers: (
    <>
      <path d="M12 3.5l8.5 4.6L12 12.7 3.5 8.1z" />
      <path d="M3.5 12.2L12 16.8l8.5-4.6M3.5 16l8.5 4.6L20.5 16" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type HealthIconName = keyof typeof ICON_PATHS;

export function HealthIcon({ name, className }: { name: HealthIconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn('health-icon', className ?? 'h-4 w-4')}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

const HABIT_ICON_ALIAS: Record<HealthHabitIcon, HealthIconName> = {
  water: 'drop',
  stretch: 'stretch',
  book: 'book',
  sugar: 'sugar',
  sleep: 'moon',
  walk: 'walk',
  phoneOff: 'phoneOff',
  meditation: 'meditation',
  run: 'run',
};

export function HabitIcon({ icon, className }: { icon: HealthHabitIcon; className?: string }) {
  return <HealthIcon name={HABIT_ICON_ALIAS[icon] ?? 'walk'} className={className} />;
}

export const HABIT_ICON_LABELS: Record<HealthHabitIcon, string> = {
  water: 'Вода',
  stretch: 'Растяжка',
  book: 'Книга',
  sugar: 'Без сахара',
  sleep: 'Сон',
  walk: 'Прогулка',
  phoneOff: 'Без телефона',
  meditation: 'Медитация',
  run: 'Бег',
};
