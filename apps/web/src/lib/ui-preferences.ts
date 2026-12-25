export type ThemePreference = 'signal' | 'signal-dark' | 'studio';
export type ResolvedTheme = 'light' | 'dark';
export type UiVersion = 'legacy' | 'v2';
export type Ui2Scope = 'settings-workspace' | 'trading-finance' | null;

export interface DocumentAppearance {
  theme: ResolvedTheme;
  design: 'signal' | 'studio';
  ui: 'v2' | null;
  themeColor: string;
}

export const DEFAULT_THEME: ThemePreference = 'signal';

const LEGACY_THEME_MAP: Readonly<Record<string, ThemePreference>> = {
  light: 'signal',
  dark: 'signal-dark',
  financial: 'signal',
};

export function isSignalTheme(theme: ThemePreference): boolean {
  return theme === 'signal' || theme === 'signal-dark';
}

export function normalizeTheme(value: string | null | undefined): ThemePreference {
  if (value === 'signal' || value === 'signal-dark' || value === 'studio') return value;
  if (value && Object.prototype.hasOwnProperty.call(LEGACY_THEME_MAP, value)) {
    return LEGACY_THEME_MAP[value]!;
  }
  return DEFAULT_THEME;
}

declare global {
  interface Window {
    __NEXTER_UI_V2_ENABLED__?: boolean;
  }
}

const THEME_KEY = 'nexter-theme';
const UI_VERSION_KEY = 'nexter-ui-version';
const IDLE_LOCK_KEY = 'nexter-idle-lock-minutes';
const POSITIVE_COLOR_KEY = 'nexter-positive-color';
const NEGATIVE_COLOR_KEY = 'nexter-negative-color';
const PREFERENCE_EVENT = 'nexter-ui-preference';

export const DEFAULT_ACCENT_COLORS = {
  positive: '#0284c7',
  negative: '#e11d48',
} as const;

export interface AccentColors {
  positive: string;
  negative: string;
}

function isHexColor(value: string | null): value is string {
  return value !== null && /^#[0-9a-f]{6}$/i.test(value);
}

export function readAccentColors(): AccentColors {
  try {
    const positive = localStorage.getItem(POSITIVE_COLOR_KEY);
    const negative = localStorage.getItem(NEGATIVE_COLOR_KEY);
    return {
      positive: isHexColor(positive) ? positive : DEFAULT_ACCENT_COLORS.positive,
      negative: isHexColor(negative) ? negative : DEFAULT_ACCENT_COLORS.negative,
    };
  } catch {
    return { ...DEFAULT_ACCENT_COLORS };
  }
}

export function applyAccentColors(colors: AccentColors): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--positive', colors.positive);
  root.style.setProperty('--negative', colors.negative);
}

export function writeAccentColors(colors: AccentColors): void {
  try {
    localStorage.setItem(POSITIVE_COLOR_KEY, colors.positive);
    localStorage.setItem(NEGATIVE_COLOR_KEY, colors.negative);
  } catch {
    // Storage may be unavailable; the current session still uses the colors.
  }
  applyAccentColors(colors);
  emitPreference(POSITIVE_COLOR_KEY);
  emitPreference(NEGATIVE_COLOR_KEY);
}

export const DEFAULT_IDLE_LOCK_MINUTES = 5;

export const idleLockOptions = [
  { value: 0, label: 'Не блокировать' },
  { value: 1, label: '1 минута' },
  { value: 3, label: '3 минуты' },
  { value: 5, label: '5 минут' },
  { value: 10, label: '10 минут' },
  { value: 15, label: '15 минут' },
  { value: 30, label: '30 минут' },
  { value: 60, label: '1 час' },
] as const;

export function readTheme(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    const theme = normalizeTheme(stored);
    // Migrate removed themes (light, dark, financial) once so pre-paint stays in sync.
    if (stored !== null && stored !== theme && stored in LEGACY_THEME_MAP) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {
        // Storage may be unavailable; the normalized value still applies.
      }
    }
    return theme;
  } catch {
    return DEFAULT_THEME;
  }
}

export function writeTheme(theme: ThemePreference): void {
  try {
    localStorage.setItem(THEME_KEY, normalizeTheme(theme));
  } catch {
    // Storage may be unavailable; the current session still uses the theme.
  }
  emitPreference(THEME_KEY);
}

export function readUiVersion(): UiVersion {
  try {
    return localStorage.getItem(UI_VERSION_KEY) === 'v2' ? 'v2' : 'legacy';
  } catch {
    return 'legacy';
  }
}

export function writeUiVersion(version: UiVersion): void {
  try {
    localStorage.setItem(UI_VERSION_KEY, version);
  } catch {
    // Storage may be unavailable; the current session still uses the version.
  }
  emitPreference(UI_VERSION_KEY);
}

export function readServerUiV2Enabled(): boolean {
  if (typeof window === 'undefined') return true;
  return window.__NEXTER_UI_V2_ENABLED__ !== false;
}

export function resolveAppearance(
  theme: ThemePreference,
  uiVersion: UiVersion,
  serverUiV2Enabled: boolean,
): DocumentAppearance {
  if (isSignalTheme(theme)) {
    const dark = theme === 'signal-dark';
    // Signal is built on UI 2.0 tokens, so the layer is always on for it.
    return {
      theme: dark ? 'dark' : 'light',
      design: 'signal',
      ui: 'v2',
      themeColor: dark ? '#0e1420' : '#f3f5f9',
    };
  }

  const ui = uiVersion === 'v2' && serverUiV2Enabled ? 'v2' : null;
  return {
    theme: 'light',
    design: 'studio',
    ui,
    themeColor: ui === 'v2' ? '#f5f6fa' : '#e7ebf1',
  };
}

/** Keep route matching in sync with apps/web/public/theme.js pre-paint scope. */
export function isUi2Stage1Path(pathname: string): boolean {
  return (
    pathname === '/settings' ||
    pathname.startsWith('/settings/') ||
    pathname === '/workspace' ||
    pathname.startsWith('/workspace/') ||
    pathname === '/health' ||
    pathname.startsWith('/health/')
  );
}

const UI2_TRADING_PATHS = new Set([
  '/trading',
  '/trading/overview',
  '/trading/tokens',
  '/trading/orders',
  '/trading/journal',
  '/trading/statistics',
  '/trading/robots',
  '/trading/sandbox',
  '/dashboard',
  '/import',
]);

export function isUi2TradingFinancePath(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return (
    UI2_TRADING_PATHS.has(normalized) ||
    normalized.startsWith('/trading/trades/') ||
    normalized === '/finance' ||
    normalized.startsWith('/finance/')
  );
}

export function resolveUi2Scope(
  pathname: string,
  uiVersion: UiVersion,
  serverUiV2Enabled: boolean,
  theme?: ThemePreference,
): Ui2Scope {
  const signal = theme !== undefined && isSignalTheme(theme);
  if (!signal && (uiVersion !== 'v2' || !serverUiV2Enabled)) return null;
  if (isUi2Stage1Path(pathname)) return 'settings-workspace';
  if (isUi2TradingFinancePath(pathname)) return 'trading-finance';
  return null;
}

export function applyDocumentAppearance(appearance: DocumentAppearance): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = appearance.theme;
  root.dataset.design = appearance.design;
  if (appearance.ui === 'v2') {
    root.dataset.ui = 'v2';
  } else {
    delete root.dataset.ui;
  }
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', appearance.themeColor);
}

export function readIdleLockMinutes(): number {
  try {
    const raw = localStorage.getItem(IDLE_LOCK_KEY);
    if (raw === null) return DEFAULT_IDLE_LOCK_MINUTES;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_IDLE_LOCK_MINUTES;
    return idleLockOptions.some((option) => option.value === parsed)
      ? parsed
      : DEFAULT_IDLE_LOCK_MINUTES;
  } catch {
    return DEFAULT_IDLE_LOCK_MINUTES;
  }
}

export function writeIdleLockMinutes(minutes: number): void {
  try {
    localStorage.setItem(IDLE_LOCK_KEY, String(minutes));
  } catch {
    // Storage may be unavailable; the current session still uses the value.
  }
  emitPreference(IDLE_LOCK_KEY);
}

export function subscribeUiPreference(key: string, listener: () => void): () => void {
  function onCustom(event: Event) {
    const detail = (event as CustomEvent<{ key?: string }>).detail;
    if (!detail?.key || detail.key === key) listener();
  }

  function onStorage(event: StorageEvent) {
    if (event.key === key) listener();
  }

  window.addEventListener(PREFERENCE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(PREFERENCE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

function emitPreference(key: string): void {
  try {
    window.dispatchEvent(new CustomEvent(PREFERENCE_EVENT, { detail: { key } }));
  } catch {
    // CustomEvent is available in browsers; ignore unusual environments.
  }
}
