import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ACCENT_COLORS,
  DEFAULT_SIGNAL_PREFERENCES,
  DEFAULT_THEME,
  SIGNAL_ACCENTS,
  applyDocumentAppearance,
  applySignalPreferences,
  isSettingsWorkspacePath,
  isTradingFinancePath,
  normalizeSignalAccent,
  normalizeSignalDensity,
  normalizeSignalMotion,
  normalizeSignalToggle,
  normalizeTheme,
  readAccentColors,
  readSignalPreferences,
  readTheme,
  resetAppearance,
  resolveAppearance,
  resolvePageScope,
  writeAccentColors,
  writeSignalPreference,
  writeSignalPreferences,
  writeTheme,
} from './ui-preferences';

const store = new Map<string, string>();

afterEach(() => {
  store.clear();
  vi.unstubAllGlobals();
});

function stubStorage(): void {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
}

function stubDocument(theme: 'light' | 'dark' = 'light') {
  const properties = new Map<string, string>();
  const documentElement = {
    dataset: { theme } as Record<string, string>,
    style: {
      setProperty: (name: string, value: string) => {
        properties.set(name, value);
      },
    },
  };
  vi.stubGlobal('document', {
    documentElement,
    querySelector: () => null,
  });
  return { documentElement, properties };
}

describe('theme preference', () => {
  it('defaults to Signal when nothing is stored', () => {
    stubStorage();
    expect(readTheme()).toBe('signal');
    expect(DEFAULT_THEME).toBe('signal');
  });

  it('persists and reads Signal and Signal Dark', () => {
    stubStorage();
    writeTheme('signal');
    expect(store.get('nexter-theme')).toBe('signal');
    expect(readTheme()).toBe('signal');

    writeTheme('signal-dark');
    expect(store.get('nexter-theme')).toBe('signal-dark');
    expect(readTheme()).toBe('signal-dark');
  });

  it('migrates legacy light, financial, studio and dark values', () => {
    stubStorage();
    for (const [legacy, expected] of [
      ['light', 'signal'],
      ['financial', 'signal'],
      ['studio', 'signal'],
      ['dark', 'signal-dark'],
    ] as const) {
      store.set('nexter-theme', legacy);
      expect(readTheme()).toBe(expected);
      expect(store.get('nexter-theme')).toBe(expected);
    }

    expect(normalizeTheme('studio')).toBe('signal');
    expect(normalizeTheme('dark')).toBe('signal-dark');
    expect(normalizeTheme('signal-dark')).toBe('signal-dark');
  });

  it('removes the legacy UI version key when reading the theme', () => {
    stubStorage();
    store.set('nexter-theme', 'studio');
    store.set('nexter-ui-version', 'v2');
    expect(readTheme()).toBe('signal');
    expect(store.has('nexter-ui-version')).toBe(false);
  });

  it('falls back to Signal for an unknown value', () => {
    stubStorage();
    store.set('nexter-theme', 'unknown');
    expect(readTheme()).toBe('signal');
  });
});

describe('resolveAppearance', () => {
  it('resolves Signal and Signal Dark', () => {
    expect(resolveAppearance('signal')).toEqual({
      theme: 'light',
      themeColor: '#f3f5f9',
    });
    expect(resolveAppearance('signal-dark')).toEqual({
      theme: 'dark',
      themeColor: '#0e1420',
    });
  });
});

describe('page scope', () => {
  it('matches Settings, Tasks/Notes/Secrets/Files and Health routes', () => {
    expect(isSettingsWorkspacePath('/settings')).toBe(true);
    expect(isSettingsWorkspacePath('/settings/interface')).toBe(true);
    expect(isSettingsWorkspacePath('/workspace')).toBe(false);
    expect(isSettingsWorkspacePath('/workspace/tasks')).toBe(false);
    expect(isSettingsWorkspacePath('/tasks')).toBe(true);
    expect(isSettingsWorkspacePath('/tasks/')).toBe(true);
    expect(isSettingsWorkspacePath('/notes')).toBe(true);
    expect(isSettingsWorkspacePath('/secrets')).toBe(true);
    expect(isSettingsWorkspacePath('/files')).toBe(true);
    expect(isSettingsWorkspacePath('/health')).toBe(true);
    expect(isSettingsWorkspacePath('/health/nutrition')).toBe(true);
    expect(isSettingsWorkspacePath('/health/statistics')).toBe(true);
    expect(isSettingsWorkspacePath('/trading')).toBe(false);
    expect(isSettingsWorkspacePath('/settingsx')).toBe(false);
    expect(isSettingsWorkspacePath('/tasksfoo')).toBe(false);
    expect(isSettingsWorkspacePath('/healthx')).toBe(false);
  });

  it('matches every Trading screen, Dashboard, Import and Finance route', () => {
    for (const path of [
      '/trading',
      '/trading/overview',
      '/trading/tokens',
      '/trading/orders',
      '/trading/journal',
      '/trading/statistics',
      '/trading/robots',
      '/trading/sandbox',
      '/trading/trades/abc',
      '/dashboard',
      '/import',
      '/finance',
      '/finance/overview',
      '/finance/journal',
      '/finance/accounts',
      '/finance/statistics',
    ]) {
      expect(isTradingFinancePath(path)).toBe(true);
      expect(resolvePageScope(path)).toBe('trading-finance');
    }
    expect(isTradingFinancePath('/financex')).toBe(false);
    expect(resolvePageScope('/financex')).toBeNull();
  });

  it('resolves only the two page scopes and leaves other routes unscoped', () => {
    expect(resolvePageScope('/settings/interface')).toBe('settings-workspace');
    expect(resolvePageScope('/tasks')).toBe('settings-workspace');
    expect(resolvePageScope('/notes')).toBe('settings-workspace');
    expect(resolvePageScope('/secrets')).toBe('settings-workspace');
    expect(resolvePageScope('/files')).toBe('settings-workspace');
    expect(resolvePageScope('/workspace/tasks')).toBeNull();
    expect(resolvePageScope('/health/nutrition')).toBe('settings-workspace');
    expect(resolvePageScope('/health/habits')).toBe('settings-workspace');
    expect(resolvePageScope('/dashboard')).toBe('trading-finance');
    expect(resolvePageScope('/login')).toBeNull();
    expect(resolvePageScope('/')).toBeNull();
  });
});

describe('accent colors', () => {
  it('returns the default palette when nothing is stored', () => {
    stubStorage();
    expect(readAccentColors()).toEqual(DEFAULT_ACCENT_COLORS);
  });

  it('persists and reads custom positive and negative colors', () => {
    stubStorage();
    writeAccentColors({ positive: '#2563eb', negative: '#dc2626' });
    expect(store.get('nexter-positive-color')).toBe('#2563eb');
    expect(store.get('nexter-negative-color')).toBe('#dc2626');
    expect(readAccentColors()).toEqual({ positive: '#2563eb', negative: '#dc2626' });
  });

  it('ignores invalid stored colors', () => {
    stubStorage();
    store.set('nexter-positive-color', 'blue');
    store.set('nexter-negative-color', '#12345');
    expect(readAccentColors()).toEqual(DEFAULT_ACCENT_COLORS);
  });
});

describe('Signal appearance preferences', () => {
  it('defaults to comfortable cobalt with ticker and live on, normal motion', () => {
    stubStorage();
    expect(readSignalPreferences()).toEqual(DEFAULT_SIGNAL_PREFERENCES);
    expect(DEFAULT_SIGNAL_PREFERENCES).toEqual({
      density: 'comfortable',
      accent: 'cobalt',
      ticker: 'on',
      live: 'on',
      motion: 'normal',
    });
  });

  it('normalizes individual values and falls back for invalid storage', () => {
    expect(normalizeSignalDensity('dense')).toBe('dense');
    expect(normalizeSignalDensity('compact')).toBe('comfortable');
    expect(normalizeSignalAccent('rose')).toBe('rose');
    expect(normalizeSignalAccent('purple')).toBe('cobalt');
    expect(normalizeSignalToggle('off')).toBe('off');
    expect(normalizeSignalToggle('yes')).toBe('on');
    expect(normalizeSignalMotion('reduce')).toBe('reduce');
    expect(normalizeSignalMotion('fast')).toBe('normal');

    stubStorage();
    store.set('nexter-signal-density', 'compact');
    store.set('nexter-signal-accent', 'purple');
    store.set('nexter-signal-ticker', 'maybe');
    store.set('nexter-signal-live', 'true');
    store.set('nexter-signal-motion', 'fast');
    expect(readSignalPreferences()).toEqual(DEFAULT_SIGNAL_PREFERENCES);
  });

  it('persists typed preferences, emits events and applies attributes and CSS variables', () => {
    stubStorage();
    const doc = stubDocument('light');
    const events: string[] = [];
    vi.stubGlobal(
      'CustomEvent',
      class {
        detail: unknown;
        constructor(_type: string, init?: { detail?: unknown }) {
          this.detail = init?.detail;
        }
      },
    );
    vi.stubGlobal('window', {
      dispatchEvent: (event: { detail?: { key?: string } }) => {
        if (event.detail?.key) events.push(event.detail.key);
        return true;
      },
    });

    writeSignalPreference('density', 'dense');
    writeSignalPreference('accent', 'sage');
    writeSignalPreference('ticker', 'off');
    writeSignalPreference('live', 'off');
    writeSignalPreference('motion', 'reduce');

    expect(store.get('nexter-signal-density')).toBe('dense');
    expect(store.get('nexter-signal-accent')).toBe('sage');
    expect(store.get('nexter-signal-ticker')).toBe('off');
    expect(store.get('nexter-signal-live')).toBe('off');
    expect(store.get('nexter-signal-motion')).toBe('reduce');
    expect(readSignalPreferences()).toEqual({
      density: 'dense',
      accent: 'sage',
      ticker: 'off',
      live: 'off',
      motion: 'reduce',
    });
    expect(doc.documentElement.dataset).toMatchObject({
      density: 'dense',
      accent: 'sage',
      ticker: 'off',
      motion: 'reduce',
    });
    expect(doc.properties.get('--cobalt')).toBe(SIGNAL_ACCENTS.sage.base);
    expect(doc.properties.get('--cobalt-deep')).toBe(SIGNAL_ACCENTS.sage.deep);
    expect(doc.properties.get('--cobalt-soft')).toBe(SIGNAL_ACCENTS.sage.soft);
    expect(doc.properties.get('--ice')).toBe(SIGNAL_ACCENTS.sage.ice);
    expect(doc.properties.get('--fa-accent')).toBe(SIGNAL_ACCENTS.sage.base);
    expect(doc.properties.get('--fa-accent-deep')).toBe(SIGNAL_ACCENTS.sage.deep);
    expect(doc.properties.get('--fa-accent-soft')).toBe(SIGNAL_ACCENTS.sage.soft);
    expect(events).toContain('nexter-signal-density');
    expect(events).toContain('nexter-signal-accent');
    expect(events).toContain('nexter-signal-ticker');
    expect(events).toContain('nexter-signal-live');
    expect(events).toContain('nexter-signal-motion');

    // External storage updates bypass the cached snapshot.
    store.set('nexter-signal-density', 'standard');
    expect(readSignalPreferences().density).toBe('standard');
  });

  it('uses the dark soft and ice palette values in Signal Dark', () => {
    stubStorage();
    const doc = stubDocument('dark');
    applySignalPreferences({ ...DEFAULT_SIGNAL_PREFERENCES, accent: 'rose' });

    expect(doc.properties.get('--cobalt')).toBe(SIGNAL_ACCENTS.rose.base);
    expect(doc.properties.get('--cobalt-deep')).toBe(SIGNAL_ACCENTS.rose.deep);
    expect(doc.properties.get('--cobalt-soft')).toBe(SIGNAL_ACCENTS.rose.darkSoft);
    expect(doc.properties.get('--ice')).toBe(SIGNAL_ACCENTS.rose.darkIce);
    expect(doc.properties.get('--fa-accent')).toBe(SIGNAL_ACCENTS.rose.base);
    expect(doc.properties.get('--fa-accent-soft')).toBe(SIGNAL_ACCENTS.rose.soft);
  });

  it('re-applies signal variables when document appearance changes theme', () => {
    stubStorage();
    const doc = stubDocument('light');
    store.set('nexter-signal-accent', 'amber');
    applyDocumentAppearance(
      {
        theme: 'dark',
        themeColor: '#0e1420',
      },
      'signal',
    );

    expect(doc.documentElement.dataset).toMatchObject({
      theme: 'dark',
      design: 'signal',
      accent: 'amber',
    });
    expect(doc.documentElement.dataset.ui).toBeUndefined();
    expect(doc.properties.get('--cobalt')).toBe(SIGNAL_ACCENTS.amber.base);
    expect(doc.properties.get('--cobalt-soft')).toBe(SIGNAL_ACCENTS.amber.darkSoft);
    expect(doc.properties.get('--ice')).toBe(SIGNAL_ACCENTS.amber.darkIce);
  });

  it('writes a partial update without resetting other preferences', () => {
    stubStorage();
    const doc = stubDocument('light');
    writeSignalPreferences({ density: 'standard', ticker: 'off' });
    writeSignalPreferences({ accent: 'amber' });
    expect(readSignalPreferences()).toEqual({
      density: 'standard',
      accent: 'amber',
      ticker: 'off',
      live: 'on',
      motion: 'normal',
    });
    expect(doc.documentElement.dataset.density).toBe('standard');
    expect(doc.documentElement.dataset.accent).toBe('amber');
  });

  it('resets theme, density, accent, toggles, motion and accent colors to defaults', () => {
    stubStorage();
    const doc = stubDocument('dark');
    store.set('nexter-theme', 'studio');
    store.set('nexter-ui-version', 'v2');
    store.set('nexter-positive-color', '#111111');
    store.set('nexter-negative-color', '#222222');
    store.set('nexter-signal-density', 'dense');
    store.set('nexter-signal-accent', 'amber');
    store.set('nexter-signal-ticker', 'off');
    store.set('nexter-signal-live', 'off');
    store.set('nexter-signal-motion', 'reduce');

    resetAppearance();

    expect(store.get('nexter-theme')).toBe('signal');
    expect(store.has('nexter-ui-version')).toBe(false);
    expect(store.get('nexter-positive-color')).toBe(DEFAULT_ACCENT_COLORS.positive);
    expect(store.get('nexter-negative-color')).toBe(DEFAULT_ACCENT_COLORS.negative);
    expect(store.get('nexter-signal-density')).toBe('comfortable');
    expect(store.get('nexter-signal-accent')).toBe('cobalt');
    expect(store.get('nexter-signal-ticker')).toBe('on');
    expect(store.get('nexter-signal-live')).toBe('on');
    expect(store.get('nexter-signal-motion')).toBe('normal');
    expect(readSignalPreferences()).toEqual(DEFAULT_SIGNAL_PREFERENCES);
    expect(doc.documentElement.dataset).toMatchObject({
      theme: 'light',
      density: 'comfortable',
      accent: 'cobalt',
      ticker: 'on',
      motion: 'normal',
    });
    expect(doc.documentElement.dataset.ui).toBeUndefined();
    expect(doc.properties.get('--cobalt')).toBe(SIGNAL_ACCENTS.cobalt.base);
    expect(doc.properties.get('--positive')).toBe(DEFAULT_ACCENT_COLORS.positive);
    expect(doc.properties.get('--negative')).toBe(DEFAULT_ACCENT_COLORS.negative);
  });
});
