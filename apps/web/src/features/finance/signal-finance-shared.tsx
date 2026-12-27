import type {
  FinanceAccountWithBalance,
  FinanceCategory,
  FinanceTransferKind,
  FinanceAccountKind,
  FinanceCurrency,
} from '@nexter/contracts';
import { Decimal } from 'decimal.js';
import { normalizeAmountInput } from '@/lib/expression';
import { pluralizeRu } from '@/lib/format';
import type { CSSProperties, ReactNode } from 'react';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';

const ICONS = {
  plus: <path d="M12 5.5v13M5.5 12h13" />,
  arrowUp: <path d="M7 17L17 7M9 7h8v8" />,
  arrowDown: <path d="M7 7l10 10M17 9v8H9" />,
  swap: (
    <>
      <path d="M4 8.5h15M15.5 5l3.5 3.5-3.5 3.5" />
      <path d="M20 15.5H5M8.5 12L5 15.5 8.5 19" />
    </>
  ),
  chart: (
    <>
      <path d="M4 19.5h16" />
      <path d="M6 16l4-5 3.5 3L18 7" />
      <circle cx="18" cy="7" r="1.3" fill="currentColor" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M4 12h16M12 4c2.5 2.3 2.5 13.7 0 16M12 4c-2.5 2.3-2.5 13.7 0 16" />
    </>
  ),
  wallet2: (
    <>
      <rect x="4" y="6.5" width="16" height="12" rx="2.5" />
      <path d="M4 10h16" />
      <circle cx="16" cy="14" r="1" fill="currentColor" />
    </>
  ),
  'credit-card': (
    <>
      <rect x="3.5" y="6" width="17" height="12" rx="2.2" />
      <path d="M3.5 10h17" />
      <path d="M7 14.5h4" />
    </>
  ),
  card: (
    <>
      <rect x="3.5" y="6" width="17" height="12" rx="2.2" />
      <path d="M3.5 10h17" />
      <path d="M7 14.5h3" />
    </>
  ),
  cash: (
    <>
      <rect x="3.5" y="6.5" width="17" height="11" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6.5 9.5v5M17.5 9.5v5" />
    </>
  ),
  bank: (
    <>
      <path d="M4 9.5L12 4l8 5.5z" />
      <path d="M6 10.5V18M10 10.5V18M14 10.5V18M18 10.5V18M4 18.5h16" />
    </>
  ),
  piggy: (
    <>
      <path d="M5 13a6.5 6.5 0 0 1 11.5-4.2H19v3.2l-1.8.8a6.5 6.5 0 0 1-2.7 4.9V20h-3v-1.7H9V20H6v-2.4A6.4 6.4 0 0 1 5 13z" />
      <circle cx="15" cy="12" r=".7" fill="currentColor" />
      <path d="M8 7.5L6.5 5" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="6" height="6" rx="1.5" />
      <rect x="14" y="4" width="6" height="6" rx="1.5" />
      <rect x="4" y="14" width="6" height="6" rx="1.5" />
      <rect x="14" y="14" width="6" height="6" rx="1.5" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  chevron: <path d="M9.5 6l6 6-6 6" />,
  percent: (
    <>
      <path d="M6 18L18 6" />
      <circle cx="7.5" cy="7.5" r="2" />
      <circle cx="16.5" cy="16.5" r="2" />
    </>
  ),
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14" rx="2.2" />
      <path d="M4 10h16M8 3.5v4M16 3.5v4" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v6M12 7.5h.01" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  cart: (
    <>
      <path d="M3.5 4.5h2.2l2 10.5h10.3" />
      <path d="M7 8.5h12l-1.4 6.5H8.4" />
      <circle cx="9.5" cy="19" r="1.2" />
      <circle cx="17" cy="19" r="1.2" />
    </>
  ),
  home: (
    <>
      <path d="M4 11l8-7 8 7" />
      <path d="M6 9.5V20h12V9.5" />
      <path d="M10 20v-5.5h4V20" />
    </>
  ),
  car: (
    <>
      <path d="M4 16v-3l2-5h12l2 5v3" />
      <path d="M4 16h16v3H4z" />
      <circle cx="7.5" cy="19" r="1.3" />
      <circle cx="16.5" cy="19" r="1.3" />
    </>
  ),
  coffee: (
    <>
      <path d="M4.5 8h12v7a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4z" />
      <path d="M16.5 9.5h2a2.5 2.5 0 0 1 0 5h-2" />
      <path d="M8 4v2M12 4v2" />
    </>
  ),
  ticket: (
    <>
      <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />
      <path d="M14 6.5v11" />
    </>
  ),
  wifi: (
    <>
      <path d="M4 9.5a12 12 0 0 1 16 0M7 13a8 8 0 0 1 10 0M10 16.3a3.5 3.5 0 0 1 4 0" />
      <circle cx="12" cy="19" r=".8" fill="currentColor" />
    </>
  ),
  heart: <path d="M12 20s-7-4.2-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 15.8 12 20 12 20z" />,
  briefcase: (
    <>
      <rect x="3.5" y="7.5" width="17" height="12" rx="2.2" />
      <path d="M9 7.5V5.5h6v2" />
      <path d="M3.5 13h17" />
    </>
  ),
  laptop: (
    <>
      <rect x="5" y="5" width="14" height="10" rx="1.8" />
      <path d="M3.5 18.5h17" />
    </>
  ),
  coins: (
    <>
      <circle cx="9" cy="9" r="4.5" />
      <path d="M14.5 7.2A4.5 4.5 0 1 1 15 15.8" />
      <path d="M9 6.8v4.4M7.6 8.9h2.8" />
    </>
  ),
  gift: (
    <>
      <rect x="4" y="9" width="16" height="4" rx="1" />
      <path d="M5.5 13v7h13v-7M12 9v11" />
      <path d="M12 9C10 4 6.5 6 8 9M12 9c2-5 5.5-3 4 0" />
    </>
  ),
  book: (
    <>
      <path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z" />
      <path d="M5 5.5v15" />
      <path d="M9 7.5h6" />
    </>
  ),
  plane: <path d="M3.5 13.5l17-6.5-4 9.5-4.5-2-2 4.5-1.5-4.5z" />,
  paw: (
    <>
      <circle cx="7" cy="9.5" r="1.8" />
      <circle cx="12" cy="7.5" r="1.8" />
      <circle cx="17" cy="9.5" r="1.8" />
      <path d="M12 12c-3 0-5.5 2.5-5.5 5 0 2 1.6 2.8 3.2 2.2 1.5-.5 3.1-.5 4.6 0 1.6.6 3.2-.2 3.2-2.2 0-2.5-2.5-5-5.5-5z" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5l7 2.5v5.5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 0 1-13.7 5.7M4 12a8 8 0 0 1 13.7-5.7" />
      <path d="M18 3.5v3.8h-3.8M6 20.5v-3.8h3.8" />
    </>
  ),
  trash: <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9L18 7M10 11v5M14 11v5" />,
  edit: (
    <>
      <path d="M4 20l4.5-1L19 8.5 15.5 5 5 15.5z" />
      <path d="M13.5 7l3.5 3.5" />
    </>
  ),
  archive: (
    <>
      <path d="M4 7h16v13H4Z" />
      <path d="M3 4h18v3H3ZM9.5 11h5" />
    </>
  ),
} as const;

export type SignalIconName = keyof typeof ICONS;

export const SIGNAL_CATEGORY_ICONS: ReadonlyArray<SignalIconName> = [
  'cart',
  'home',
  'car',
  'coffee',
  'ticket',
  'grid',
  'wifi',
  'heart',
  'briefcase',
  'laptop',
  'coins',
  'gift',
  'book',
  'plane',
  'paw',
  'shield',
];

export function isSignalIconName(value: string | null | undefined): value is SignalIconName {
  return Boolean(value && Object.prototype.hasOwnProperty.call(ICONS, value));
}

export function SignalIcon({
  name,
  size = 18,
  className,
}: {
  name: SignalIconName | string;
  size?: number;
  className?: string;
}) {
  const iconName: SignalIconName = isSignalIconName(name) ? name : 'grid';
  return (
    <svg
      className={className ? `ic ${className}` : 'ic'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[iconName]}
    </svg>
  );
}

export interface SignalChromeCounts {
  journal: number;
  accounts: number;
  categories: number;
}

export type SignalFinanceTabId = 'overview' | 'journal' | 'accounts' | 'categories' | 'statistics';

export function SignalTabs({
  active,
  counts,
  onNavigate,
}: {
  active: SignalFinanceTabId;
  counts: SignalChromeCounts;
  onNavigate: (tab: SignalFinanceTabId) => void;
}) {
  const items: Array<{
    id: SignalFinanceTabId;
    label: string;
    href: string;
    count?: number;
    testId?: string;
  }> = [
    { id: 'overview', label: 'Обзор', href: '/finance/overview', testId: 'finance-overview-tab' },
    {
      id: 'journal',
      label: 'Журнал',
      href: '/finance/journal',
      count: counts.journal,
      testId: 'finance-journal-tab',
    },
    {
      id: 'accounts',
      label: 'Счета',
      href: '/finance/accounts',
      count: counts.accounts,
      testId: 'finance-accounts-tab',
    },
    {
      id: 'categories',
      label: 'Категории',
      href: '/finance/categories',
      count: counts.categories,
      testId: 'finance-categories-tab',
    },
    {
      id: 'statistics',
      label: 'Статистика',
      href: '/finance/statistics',
      testId: 'finance-statistics-tab',
    },
  ];
  return (
    <nav className="fa-tabs" aria-label="Разделы финансов" role="tablist">
      {items.map((item) => (
        <a
          key={item.id}
          className={item.id === active ? 'fa-tab active' : 'fa-tab'}
          href={item.href}
          data-testid={item.testId}
          role="tab"
          aria-selected={item.id === active}
          onClick={(event) => {
            event.preventDefault();
            onNavigate(item.id);
          }}
        >
          {item.label}
          {item.count != null ? <span className="cnt">{item.count}</span> : null}
        </a>
      ))}
    </nav>
  );
}

export function SignalPageHead({
  title,
  actions,
  meta,
}: {
  title: string;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className="view-head">
      <div>
        <div className="eyebrow">Finance</div>
        <h1 className="display-title">{title}</h1>
      </div>
      {actions ? (
        <div className="fa-main-action-bar">{actions}</div>
      ) : meta ? (
        <div className="head-meta">{meta}</div>
      ) : null}
    </div>
  );
}

export function SignalKpi({
  label,
  value,
  sub,
  icon,
  tone = 'ice',
  valueClass = '',
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon: SignalIconName;
  tone?: 'ice' | 'mint' | 'rose' | 'lav';
  valueClass?: string;
}) {
  return (
    <div className="fa-kpi kpi-card">
      <div className="fa-kpi-top">
        <span className={`fa-kpi-ic ${tone}`}>
          <SignalIcon name={icon} size={14} />
        </span>
        <small>{label}</small>
      </div>
      <b className={valueClass}>{value}</b>
      {sub ? <span className="sub">{sub}</span> : null}
    </div>
  );
}

/* ── Formatting helpers ───────────────────────────────────────── */

const numberFormatters = new Map<string, Intl.NumberFormat>();

function formatter(digits: number): Intl.NumberFormat {
  const key = String(digits);
  let instance = numberFormatters.get(key);
  if (!instance) {
    instance = new Intl.NumberFormat('ru-RU', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    numberFormatters.set(key, instance);
  }
  return instance;
}

export function financeNumber(value: string | number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '—';
  return formatter(digits).format(numeric);
}

export function financeNumberNorm(value: string | number | null | undefined, digits = 2): string {
  return financeNumber(value, digits).replace('-', '−');
}

export function financeSigned(value: string | number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '—';
  const sign = numeric > 0 ? '+' : numeric < 0 ? '−' : '';
  return `${sign}${formatter(digits).format(Math.abs(numeric))}`;
}

export function financeSignedNorm(value: string | number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '—';
  const sign = numeric > 0 ? '+' : numeric < 0 ? '−' : '';
  return `${sign}${formatter(digits).format(Math.abs(numeric))}`;
}

export function financeRate4(value: string | number | null | undefined): string {
  return financeNumber(value, 4);
}

export function trimDecimalInput(value: string | null | undefined, digits = 6): string {
  if (value === null || value === undefined || value === '') return '';
  try {
    const decimal = new Decimal(value);
    if (!decimal.isFinite()) return '';
    return decimal.toFixed(digits).replace(/\.?0+$/, '') || '0';
  } catch {
    return '';
  }
}

export function parseDecimal(raw: string): Decimal | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = normalizeAmountInput(trimmed);
  if (!normalized) return null;
  try {
    const decimal = new Decimal(normalized);
    return decimal.isFinite() ? decimal : null;
  } catch {
    return null;
  }
}

export function parseNumber(raw: string): number {
  return parseDecimal(raw)?.toNumber() ?? NaN;
}

export function hasNumber(raw: string): boolean {
  return parseDecimal(raw) !== null;
}

export function toMoneyString(decimal: Decimal): string {
  return decimal.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function decimalText(
  value: string | number | Decimal | null | undefined,
  digits = 2,
): string {
  if (value === null || value === undefined || value === '') return '—';
  try {
    const decimal = value instanceof Decimal ? value : new Decimal(value);
    if (!decimal.isFinite()) return '—';
    return formatter(digits).format(decimal.toNumber());
  } catch {
    return '—';
  }
}

export function decimalTextNorm(
  value: string | number | Decimal | null | undefined,
  digits = 2,
): string {
  return decimalText(value, digits).replace('-', '−');
}

/* ── Dates ────────────────────────────────────────────────────── */

const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

const MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'май',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];
const WEEKDAYS = [
  'Воскресенье',
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
];

export function localIsoDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

export function shiftIsoDays(iso: string, deltaDays: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return date.toISOString().slice(0, 10);
}

export function weekdayDateLabel(iso: string): string {
  if (!iso) return '';
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return iso;
  const date = new Date(Date.UTC(year, month - 1, day));
  return `${WEEKDAYS[date.getUTCDay()]}, ${day} ${MONTHS_GENITIVE[month - 1]}`;
}

export function monthLabelFromKey(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return monthKey;
  const label = `${MONTHS_GENITIVE[month - 1]}`;
  return `${label} ${year}`;
}

export function monthShortYearLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return monthKey;
  return `${MONTHS_SHORT[month - 1]} ${year}`;
}

export function monthShortTitle(monthKey: string): string {
  const month = Number(monthKey.slice(5, 7));
  const value = MONTHS_SHORT[month - 1] ?? '';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function monthTitleFromKey(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) return monthKey;
  const name = new Intl.DateTimeFormat('ru-RU', { month: 'long' }).format(
    new Date(Date.UTC(year, month - 1, 1, 12)),
  );
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
}

export function shortDateLabel(iso: string): string {
  if (!iso) return '';
  const [, month, day] = iso.split('-').map(Number);
  if (!month || !day) return iso;
  return `${day} ${MONTHS_GENITIVE[month - 1]}`;
}

export function rangeLabelFromDates(from: string | null, to: string | null): string {
  if (!from || !to) return 'Всё время';
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  if (from === to) return `${fd} ${MONTHS_GENITIVE[fm - 1]} ${fy}`;
  if (fy === ty && fm === tm) {
    if (fd === 1) {
      const name = new Intl.DateTimeFormat('ru-RU', { month: 'long' }).format(
        new Date(Date.UTC(fy, fm - 1, 1, 12)),
      );
      return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${fy}`;
    }
    return `${fd} — ${td} ${MONTHS_GENITIVE[fm - 1]} ${fy}`;
  }
  if (fy === ty) return `${fd} ${MONTHS_GENITIVE[fm - 1]} — ${td} ${MONTHS_GENITIVE[tm - 1]} ${fy}`;
  return `${fd} ${MONTHS_GENITIVE[fm - 1]} ${fy} — ${td} ${MONTHS_GENITIVE[tm - 1]} ${ty}`;
}

/* ── Accounts helpers ─────────────────────────────────────────── */

export type SignalAccountKind =
  'card' | 'cash' | 'bank' | 'fx' | 'savings' | 'investment' | 'credit';

export const SIGNAL_ACCOUNT_KINDS: ReadonlyArray<{
  id: SignalAccountKind;
  label: string;
  icon: SignalIconName;
}> = [
  { id: 'card', label: 'Карта', icon: 'card' },
  { id: 'cash', label: 'Наличные', icon: 'cash' },
  { id: 'bank', label: 'Банк', icon: 'bank' },
  { id: 'fx', label: 'Валютный счёт', icon: 'globe' },
  { id: 'savings', label: 'Накопления', icon: 'piggy' },
  { id: 'investment', label: 'Инвестиции', icon: 'chart' },
  { id: 'credit', label: 'Кредит', icon: 'credit-card' },
];

export function signalAccountKindFromAccount(
  account: Pick<FinanceAccountWithBalance, 'kind' | 'currency'>,
): SignalAccountKind {
  if (account.kind === 'bank' && account.currency !== 'BYN') return 'fx';
  return account.kind;
}

export function backendAccountKind(kind: SignalAccountKind): FinanceAccountKind {
  return kind === 'fx' ? 'bank' : kind;
}

export function signalAccountKindMeta(kind: SignalAccountKind) {
  return SIGNAL_ACCOUNT_KINDS.find((item) => item.id === kind) ?? SIGNAL_ACCOUNT_KINDS[0];
}

export function sortSignalAccounts<
  T extends Pick<FinanceAccountWithBalance, 'kind' | 'currency' | 'name'>,
>(accounts: readonly T[]): T[] {
  const kindPriority: Record<FinanceAccountKind, number> = {
    card: 0,
    cash: 1,
    bank: 2,
    savings: 3,
    investment: 4,
    credit: 5,
  };
  const currencyPriority: Record<string, number> = { USD: 0, EUR: 1, CNY: 2, BYN: 3 };
  return accounts
    .map((account, index) => ({ account, index }))
    .sort((left, right) => {
      const kindDiff =
        (kindPriority[left.account.kind] ?? 9) - (kindPriority[right.account.kind] ?? 9);
      if (kindDiff !== 0) return kindDiff;
      if (left.account.kind === 'bank') {
        const curDiff =
          (currencyPriority[left.account.currency] ?? 9) -
          (currencyPriority[right.account.currency] ?? 9);
        if (curDiff !== 0) return curDiff;
      }
      return left.index - right.index;
    })
    .map((item) => item.account);
}

export function accountNativeToBase(
  account: Pick<FinanceAccountWithBalance, 'balance' | 'balanceBase' | 'currency' | 'fxRate'>,
  amount: number,
): number {
  if (account.currency === 'BYN') return amount;
  const rate = Number(account.fxRate);
  return Number.isFinite(rate) && rate > 0 ? amount * rate : amount;
}

export function accountBadgeTone(balanceBase: string | number): 'success' | 'danger' | 'zinc' {
  const value = Number(balanceBase);
  if (!Number.isFinite(value) || value === 0) return 'zinc';
  return value < 0 ? 'danger' : 'success';
}

/* ── Categories helpers ───────────────────────────────────────── */

export interface SignalCategoryColor {
  value: string;
  hex: string;
}

export const SIGNAL_CATEGORY_COLORS: ReadonlyArray<SignalCategoryColor> = [
  { value: 'blue', hex: '#3f6ae8' },
  { value: 'violet', hex: '#7b6ce8' },
  { value: 'sky', hex: '#2f9bd8' },
  { value: 'teal', hex: '#2aa7b8' },
  { value: 'green', hex: '#4f9b78' },
  { value: 'gray', hex: '#8b95a7' },
  { value: 'amber', hex: '#d5953a' },
  { value: 'red', hex: '#d4566d' },
  { value: 'emerald', hex: '#2f8f6b' },
  { value: 'indigo', hex: '#3d7dd8' },
];

const COLOR_ALIASES: Record<string, string> = {
  blue: '#3f6ae8',
  violet: '#7b6ce8',
  purple: '#7b6ce8',
  sky: '#2f9bd8',
  cyan: '#2aa7b8',
  teal: '#2aa7b8',
  green: '#4f9b78',
  gray: '#8b95a7',
  grey: '#8b95a7',
  amber: '#d5953a',
  orange: '#d5953a',
  yellow: '#d5953a',
  brown: '#a06a3a',
  red: '#d4566d',
  pink: '#d4566d',
  rose: '#d4566d',
  emerald: '#2f8f6b',
  indigo: '#3d7dd8',
};

export function signalCategoryHex(color: string | null | undefined, fallbackIndex = 0): string {
  if (color && /^#[0-9a-f]{3,8}$/i.test(color)) return color;
  if (color && COLOR_ALIASES[color.toLowerCase()]) return COLOR_ALIASES[color.toLowerCase()];
  const swatch = SIGNAL_CATEGORY_COLORS[fallbackIndex % SIGNAL_CATEGORY_COLORS.length];
  return swatch?.hex ?? '#8b95a7';
}

export function signalCategoryColorValue(
  color: string | null | undefined,
  fallbackIndex = 0,
): string {
  if (color) {
    const exact = SIGNAL_CATEGORY_COLORS.find(
      (item) => item.hex.toLowerCase() === color.toLowerCase(),
    );
    if (exact) return exact.value;
    const alias = SIGNAL_CATEGORY_COLORS.find((item) => item.value === color.toLowerCase());
    if (alias) return alias.value;
    if (color.toLowerCase() === 'purple') return 'violet';
    if (color.toLowerCase() === 'pink' || color.toLowerCase() === 'rose') return 'red';
    if (color.toLowerCase() === 'orange' || color.toLowerCase() === 'yellow') return 'amber';
    if (color.toLowerCase() === 'cyan') return 'sky';
  }
  return SIGNAL_CATEGORY_COLORS[fallbackIndex % SIGNAL_CATEGORY_COLORS.length]?.value ?? 'gray';
}

const CATEGORY_NAME_ICONS: Record<string, SignalIconName> = {
  Продукты: 'cart',
  Жильё: 'home',
  Транспорт: 'car',
  Кафе: 'coffee',
  Развлечения: 'ticket',
  Прочее: 'grid',
  'Связь и интернет': 'wifi',
  Здоровье: 'heart',
  Зарплата: 'briefcase',
  Фриланс: 'laptop',
  Проценты: 'coins',
  Подарки: 'gift',
  Образование: 'book',
  Путешествия: 'plane',
  Питомцы: 'paw',
  Страховка: 'shield',
};

export function signalCategoryIconName(
  category: Pick<FinanceCategory, 'icon' | 'name'>,
): SignalIconName {
  if (category.icon && isSignalIconName(category.icon)) return category.icon;
  const byName = CATEGORY_NAME_ICONS[category.name];
  if (byName) return byName;
  return 'grid';
}

/* ── Transfers ────────────────────────────────────────────────── */

export interface SignalTransferType {
  id: FinanceTransferKind;
  label: string;
}

export const SIGNAL_TRANSFER_TYPES: ReadonlyArray<SignalTransferType> = [
  { id: 'exchange', label: 'Обмен валют' },
  { id: 'card_topup', label: 'Пополнение карты' },
  { id: 'credit', label: 'Погашение кредита' },
  { id: 'other', label: 'Другое' },
];

export function signalTransferLabel(kind: FinanceTransferKind): string {
  return SIGNAL_TRANSFER_TYPES.find((item) => item.id === kind)?.label ?? 'Перевод';
}

export function defaultTransferKind(
  from: Pick<FinanceAccountWithBalance, 'currency'> | undefined,
  to: Pick<FinanceAccountWithBalance, 'kind' | 'currency'> | undefined,
): FinanceTransferKind {
  if (to?.kind === 'credit') return 'credit';
  if (from && to && from.currency !== to.currency) return 'exchange';
  return 'card_topup';
}

/* ── Modal shell helpers ──────────────────────────────────────── */

export function useSignalModal(onClose: () => void, active = true): void {
  useBodyScrollLock(true);
  useEffect(() => {
    if (!active) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    }
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [onClose, active]);
}

export function SignalOverlay({
  children,
  onClose,
  zIndex = 60,
}: {
  children: ReactNode;
  onClose: () => void;
  zIndex?: number;
}) {
  return createPortal(
    <div
      className="overlay"
      data-modal-overlay=""
      style={{ zIndex }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

export function SignalModalHead({
  title,
  sub,
  identity,
  onClose,
}: {
  title: string;
  sub?: string;
  identity: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="modal-head">
      <div className="m-head-main">
        {identity}
        <div className="m-head-text">
          <h2 className="modal-title">{title}</h2>
          {sub ? <div className="modal-sub">{sub}</div> : null}
        </div>
      </div>
      <button type="button" className="icon-btn modal-x" onClick={onClose} aria-label="Закрыть">
        <SignalIcon name="close" size={18} />
      </button>
    </div>
  );
}

export function SignalModalFooter({
  note,
  onClose,
  onSubmit,
  submitLabel,
  saving,
  disabled = false,
  cancelLabel = 'Отмена',
}: {
  note: ReactNode;
  onClose: () => void;
  onSubmit: () => void;
  submitLabel: string;
  saving: boolean;
  disabled?: boolean;
  cancelLabel?: string;
}) {
  return (
    <div className="modal-footer">
      <div className="m-foot-sum">
        <span className="m-demo-note">
          <SignalIcon name="info" size={13} />
          {note}
        </span>
      </div>
      <div className="m-foot-actions">
        <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={onSubmit}
          disabled={saving || disabled}
        >
          {saving ? 'Сохраняем…' : submitLabel}
        </button>
      </div>
    </div>
  );
}

export function SignalError({ error }: { error?: string | null }) {
  if (!error) return null;
  return (
    <div className="m-error" role="alert">
      {error}
    </div>
  );
}

export function SignalField({
  label,
  value,
  onChange,
  placeholder,
  suffix,
  prefix,
  error,
  type = 'text',
  inputMode,
  ariaLabel,
  onBlur,
  disabled,
  autoFocus,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  suffix?: string;
  prefix?: string;
  error?: string | null;
  type?: string;
  inputMode?: 'decimal' | 'text' | 'numeric';
  ariaLabel?: string;
  onBlur?: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
  maxLength?: number;
}) {
  return (
    <label className="m-field">
      <span className="m-field-label">{label}</span>
      <span className={error ? 'm-input-wrap has-error' : 'm-input-wrap'}>
        {prefix ? <span className="m-affix">{prefix}</span> : null}
        <input
          className={prefix || suffix ? 'm-input m-input-amount' : 'm-input'}
          type={type}
          inputMode={inputMode}
          autoComplete="off"
          spellCheck={false}
          value={value}
          placeholder={placeholder ?? ''}
          aria-label={ariaLabel ?? label}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          disabled={disabled}
          autoFocus={autoFocus}
          maxLength={maxLength}
        />
        {suffix ? <span className="m-affix m-affix-suffix">{suffix}</span> : null}
      </span>
      {error ? <span className="m-error">{error}</span> : null}
    </label>
  );
}

export const currencySymbol = (currency: FinanceCurrency): string =>
  currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency === 'CNY' ? '¥' : 'BYN';

export const SIGNAL_JOURNAL_QUERY_KEY = ['finance-journal', 'signal-all'] as const;

export function countLabel(count: number, one: string, few: string, many: string): string {
  return `${count} ${pluralizeRu(count, one, few, many)}`;
}

export const dynamicStyle = (vars: Record<string, string | number>): CSSProperties =>
  vars as CSSProperties;
