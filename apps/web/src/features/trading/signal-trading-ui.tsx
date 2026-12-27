import { Link } from '@tanstack/react-router';
import type { CSSProperties, ReactNode } from 'react';
import { useSignalTradingCounts } from './use-signal-trading-counts';
import './signal-trading-fixes.css';

/* ── Mock icons (1.3px line), 1:1 from design-preview/airy-signal/app.js ── */
const ICONS: Record<string, string> = {
  arrowUp: '<path d="M7 17L17 7M9 7h8v8"/>',
  arrowDown: '<path d="M7 7l10 10M17 9v8H9"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevron: '<path d="M9.5 6l6 6-6 6"/>',
  robot:
    '<rect x="5" y="8" width="14" height="11" rx="2.6"/><path d="M12 8V5M9 13h.01M15 13h.01M9.5 16h5"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
  sliders:
    '<path d="M4 7h9M18 7h2M4 12h4M13 12h7M4 17h11"/><circle cx="15.5" cy="7" r="2.1"/><circle cx="10.5" cy="12" r="2.1"/><circle cx="17.5" cy="17" r="2.1"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v6M12 7.5h.01"/>',
  swap: '<path d="M4 8.5h15M15.5 5l3.5 3.5-3.5 3.5"/><path d="M20 15.5H5M8.5 12L5 15.5 8.5 19"/>',
  star: '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
  chart:
    '<path d="M4 19.5h16"/><path d="M6 16l4-5 3.5 3L18 7"/><circle cx="18" cy="7" r="1.3" fill="currentColor"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9L18 7M10 11v5M14 11v5"/>',
  edit: '<path d="M4 20l4.5-1L19 8.5 15.5 5 5 15.5z"/><path d="M13.5 7l3.5 3.5"/>',
  refresh:
    '<path d="M20 12a8 8 0 0 1-13.7 5.7M4 12a8 8 0 0 1 13.7-5.7"/><path d="M18 3.5v3.8h-3.8M6 20.5v-3.8h3.8"/>',
  play: '<path d="M8 5.5l10 6.5-10 6.5z"/>',
  upload: '<path d="M12 16V4M7.5 8.5L12 4l4.5 4.5M4 16v3.5h16V16"/>',
  download: '<path d="M12 4v12M7.5 11.5L12 16l4.5-4.5M4 16v3.5h16V16"/>',
  briefcase:
    '<rect x="3.5" y="7.5" width="17" height="12" rx="2.2"/><path d="M9 7.5V5.5h6v2"/><path d="M3.5 13h17"/>',
  calendar:
    '<rect x="4" y="5.5" width="16" height="14" rx="2.2"/><path d="M4 10h16M8 3.5v4M16 3.5v4"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  eye: '<path d="M2.5 12s3.6-6 9.5-6 9.5 6 9.5 6-3.6 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/>',
  eyeOff:
    '<path d="M4 4l16 16M9.8 5.7A9.8 9.8 0 0 1 12 5.5c5.9 0 9.5 6 9.5 6a16.5 16.5 0 0 1-3.1 3.8M6.4 7.7A16.6 16.6 0 0 0 2.5 11.5s3.6 6 9.5 6c1.2 0 2.3-.2 3.3-.6"/>',
  file: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4.5h4.5"/>',
};

export type SignalIconName = keyof typeof ICONS | string;

export function SignalIcon({
  name,
  size = 14,
  className,
}: {
  name: SignalIconName;
  size?: number;
  className?: string;
}) {
  const markup = ICONS[name] ?? '';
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
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

/* ── Number/date formatting, matching mock app.js ── */
const nf2 = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  if (digits === 2) return nf2.format(value);
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function num(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function signed(value: number, digits = 2): string {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${fmt(Math.abs(value), digits)}`;
}

export function signedFrom(value: string | number | null | undefined, digits = 2): string {
  return signed(num(value), digits);
}

export function normPct(value: number): string {
  return `${value >= 0 ? '+' : '−'}${fmt(Math.abs(value), 2)}%`;
}

export function normPctFrom(value: string | number | null | undefined): string {
  return normPct(num(value));
}

export function fmtPrice(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value >= 1000) return Number.isInteger(value) ? fmt(value, 0) : fmt(value, 2);
  if (value >= 1) return fmt(value, 2);
  if (value >= 0.01) return fmt(value, 3);
  return fmt(value, 5).replace(/0+$/, '').replace(/,$/, '');
}

export function fmtQty(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value >= 1000) return fmt(value, 0);
  if (value >= 1) return fmt(value, 2);
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 6 }).format(value);
}

export function fmtCap(value: number): string {
  const v = Number(value) || 0;
  if (v >= 1e12) return `${fmt(v / 1e12)} трлн $`;
  if (v >= 1e9) return `${fmt(v / 1e9)} млрд $`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace('.', ',')} млн $`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace('.', ',')} тыс. $`;
  return `${fmt(v)} $`;
}

export function fmtClock(iso: string | null | undefined, fallback: Date = new Date()): string {
  const date = iso ? new Date(iso) : fallback;
  const valid = Number.isNaN(date.getTime()) ? fallback : date;
  try {
    return valid.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function pluralRu(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

const MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'мая',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

export function fmtDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()] ?? ''}`;
}

export function fmtDateLong(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${date.getFullYear()}`;
}

export function fmtDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  return `${fmtDateShort(iso)}, ${fmtClock(iso)}`;
}

/** Deterministic token avatar color from symbol. */
export function tokenColor(symbol: string, known?: string | null): string {
  if (known) return known;
  const palette = [
    '#f7931a',
    '#627eea',
    '#9945ff',
    '#2a5ada',
    '#0ea5e9',
    '#c2a633',
    '#16a34a',
    '#db2777',
    '#0f766e',
    '#7c3aed',
  ];
  let hash = 0;
  for (let i = 0; i < symbol.length; i += 1) hash = (hash * 31 + symbol.charCodeAt(i)) >>> 0;
  return palette[hash % palette.length]!;
}

export function tokenInitials(symbol: string): string {
  return String(symbol || '?')
    .slice(0, 2)
    .toUpperCase();
}

export function SignalTokenAvatar({
  symbol,
  color,
  initials,
  size,
  style,
}: {
  symbol: string;
  color?: string | null;
  initials?: string | null;
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <span
      className="fa-tok"
      style={
        {
          '--c': tokenColor(symbol, color),
          ...(size ? { width: size, height: size } : {}),
          ...style,
        } as CSSProperties
      }
    >
      {initials || tokenInitials(symbol)}
    </span>
  );
}

export function SignalSparkline({
  values,
  color,
  w = 68,
  h = 20,
  className,
}: {
  values: readonly number[];
  color: string;
  w?: number;
  h?: number;
  className?: string;
}) {
  const arr = values.length > 1 ? values.map(Number) : [1, 1];
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const span = max - min || 1;
  const pts = arr
    .map(
      (value, index) =>
        `${((index / Math.max(1, arr.length - 1)) * (w - 2) + 1).toFixed(1)},${(h - 2 - ((value - min) / span) * (h - 4)).toFixed(1)}`,
    )
    .join(' ');
  return (
    <svg
      className={className ? `fa-chart-svg ${className}` : 'fa-chart-svg'}
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
    >
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SignalLineChart({
  values,
  w = 460,
  h = 120,
  color = 'var(--cobalt)',
  stroke = 2,
  dot = false,
}: {
  values: readonly number[];
  w?: number;
  h?: number;
  color?: string;
  stroke?: number;
  dot?: boolean;
}) {
  const arr = values.map(Number).filter(Number.isFinite);
  if (arr.length === 0) arr.push(0, 1);
  if (arr.length === 1) arr.push(arr[0]!);
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const span = max - min || 1;
  const pts = arr.map(
    (value, index) =>
      `${((index / Math.max(1, arr.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 4 - ((value - min) / span) * (h - 8)).toFixed(1)}`,
  );
  const last = pts[pts.length - 1]!.split(',');
  return (
    <svg
      className="fa-chart-svg"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ width: '100%', height: h }}
    >
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {dot ? <circle cx={last[0]} cy={last[1]} r="3" fill={color} /> : null}
    </svg>
  );
}

export function SignalProgress({ pct, tone }: { pct: number; tone?: 'pos' | 'neg' }) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  return (
    <div className="fa-progress">
      <i className={tone ?? ''} style={{ width: `${p}%` }} />
    </div>
  );
}

export function SignalEmpty({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <div className="fa-empty">
      {title ? <b>{title}</b> : null}
      {children}
    </div>
  );
}

const TABS: ReadonlyArray<{ id: string; label: string; to: string }> = [
  { id: 'overview', label: 'Обзор', to: '/trading' },
  { id: 'tokens', label: 'Токены', to: '/trading/tokens' },
  { id: 'orders', label: 'Ордера', to: '/trading/orders' },
  { id: 'journal', label: 'Журнал', to: '/trading/journal' },
  { id: 'statistics', label: 'Статистика', to: '/trading/statistics' },
  { id: 'robots', label: 'Роботы', to: '/trading/robots' },
  { id: 'sandbox', label: 'Песочница', to: '/trading/sandbox' },
];

export function SignalTradingTabs({
  active,
  counts,
  subTabs,
}: {
  active: string;
  counts?: Partial<Record<string, number>>;
  subTabs?: ReactNode;
}) {
  if (subTabs) return <>{subTabs}</>;
  return <SignalTradingTabsNav active={active} counts={counts} />;
}

function SignalTradingTabsNav({
  active,
  counts: overrides,
}: {
  active: string;
  counts?: Partial<Record<string, number>>;
}) {
  const dynamicCounts = useSignalTradingCounts(overrides);
  const countMap = dynamicCounts as Partial<Record<string, number>>;
  return (
    <nav className="fa-tabs" aria-label="Подразделы" data-trading-tabs-row>
      {TABS.map((tab) => (
        <Link
          key={tab.id}
          to={tab.to}
          className={`fa-tab ${tab.id === active ? 'active' : ''}`}
          activeOptions={{ exact: true }}
          aria-current={tab.id === active ? 'page' : undefined}
        >
          {tab.label}
          {countMap[tab.id] !== undefined ? <span className="cnt">{countMap[tab.id]}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function SignalPageFrame({
  active,
  title,
  eyebrow = 'Trading',
  actions,
  meta,
  counts,
  tabs,
  className,
  children,
}: {
  active: string;
  title: string;
  eyebrow?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  counts?: Partial<Record<string, number>>;
  tabs?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`fa-page trading-section-layout${className ? ` ${className}` : ''}`}>
      <div className="view-head">
        <div>
          <div className="eyebrow">{eyebrow}</div>
          <h1 className="display-title">{title}</h1>
        </div>
        {actions ? (
          <div className="fa-main-action-bar">{actions}</div>
        ) : meta ? (
          <div className="head-meta">{meta}</div>
        ) : null}
      </div>
      {tabs ?? <SignalTradingTabs active={active} counts={counts} />}
      <div data-trading-content>{children}</div>
    </div>
  );
}

export function SignalSearchInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel?: string;
}) {
  return (
    <label className="fa-search-input">
      <SignalIcon name="search" size={14} />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        autoComplete="off"
      />
    </label>
  );
}
