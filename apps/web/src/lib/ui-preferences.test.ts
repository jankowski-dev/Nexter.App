import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ACCENT_COLORS,
  DEFAULT_THEME,
  isUi2Stage1Path,
  normalizeTheme,
  readAccentColors,
  readServerUiV2Enabled,
  readTheme,
  readUiVersion,
  resolveAppearance,
  resolveUi2Scope,
  writeAccentColors,
  writeTheme,
  writeUiVersion,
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

describe('theme preference', () => {
  it('defaults to Signal White when nothing is stored', () => {
    stubStorage();
    expect(readTheme()).toBe('signal');
    expect(DEFAULT_THEME).toBe('signal');
  });

  it('persists and reads the studio theme', () => {
    stubStorage();
    writeTheme('studio');
    expect(store.get('nexter-theme')).toBe('studio');
    expect(readTheme()).toBe('studio');
  });

  it('persists and reads Signal White and Signal Dark', () => {
    stubStorage();
    writeTheme('signal');
    expect(store.get('nexter-theme')).toBe('signal');
    expect(readTheme()).toBe('signal');

    writeTheme('signal-dark');
    expect(store.get('nexter-theme')).toBe('signal-dark');
    expect(readTheme()).toBe('signal-dark');
  });

  it('migrates legacy light, dark and financial values', () => {
    stubStorage();
    store.set('nexter-theme', 'light');
    expect(readTheme()).toBe('signal');
    expect(store.get('nexter-theme')).toBe('signal');

    store.set('nexter-theme', 'financial');
    expect(readTheme()).toBe('signal');
    expect(store.get('nexter-theme')).toBe('signal');

    store.set('nexter-theme', 'dark');
    expect(readTheme()).toBe('signal-dark');
    expect(store.get('nexter-theme')).toBe('signal-dark');

    expect(normalizeTheme('studio')).toBe('studio');
  });

  it('falls back to Signal White for an unknown value', () => {
    stubStorage();
    store.set('nexter-theme', 'unknown');
    expect(readTheme()).toBe('signal');
  });
});

describe('UI version preference', () => {
  it('defaults to legacy when nothing is stored', () => {
    stubStorage();
    expect(readUiVersion()).toBe('legacy');
    expect(readServerUiV2Enabled()).toBe(true);
  });

  it('persists and reads UI 2.0', () => {
    stubStorage();
    writeUiVersion('v2');
    expect(store.get('nexter-ui-version')).toBe('v2');
    expect(readUiVersion()).toBe('v2');
  });

  it('falls back to legacy for an unknown value', () => {
    stubStorage();
    store.set('nexter-ui-version', 'v3');
    expect(readUiVersion()).toBe('legacy');
  });

  it('forces legacy for Studio when the server kill switch is off', () => {
    stubStorage();
    writeUiVersion('v2');
    vi.stubGlobal('window', { __NEXTER_UI_V2_ENABLED__: false });
    expect(readServerUiV2Enabled()).toBe(false);
    expect(resolveAppearance('studio', readUiVersion(), readServerUiV2Enabled())).toEqual({
      theme: 'light',
      design: 'studio',
      ui: null,
      themeColor: '#e7ebf1',
    });
  });
});

describe('resolveAppearance', () => {
  it('resolves Signal White and Signal Dark on UI 2.0', () => {
    expect(resolveAppearance('signal', 'legacy', true)).toEqual({
      theme: 'light',
      design: 'signal',
      ui: 'v2',
      themeColor: '#f3f5f9',
    });
    expect(resolveAppearance('signal-dark', 'legacy', true)).toEqual({
      theme: 'dark',
      design: 'signal',
      ui: 'v2',
      themeColor: '#0e1420',
    });
  });

  it('keeps UI 2.0 active for Signal regardless of stored UI version or server switch', () => {
    expect(resolveAppearance('signal', 'v2', false)).toEqual({
      theme: 'light',
      design: 'signal',
      ui: 'v2',
      themeColor: '#f3f5f9',
    });
    expect(resolveAppearance('signal-dark', 'v2', false)).toEqual({
      theme: 'dark',
      design: 'signal',
      ui: 'v2',
      themeColor: '#0e1420',
    });
  });

  it('keeps the Studio path and its opt-in UI 2.0 layer', () => {
    expect(resolveAppearance('studio', 'legacy', true)).toEqual({
      theme: 'light',
      design: 'studio',
      ui: null,
      themeColor: '#e7ebf1',
    });
    expect(resolveAppearance('studio', 'v2', true)).toEqual({
      theme: 'light',
      design: 'studio',
      ui: 'v2',
      themeColor: '#f5f6fa',
    });
    expect(resolveAppearance('studio', 'v2', false)).toEqual({
      theme: 'light',
      design: 'studio',
      ui: null,
      themeColor: '#e7ebf1',
    });
  });
});

describe('UI 2.0 stage 1 scope', () => {
  it('matches only Settings and Workspace routes', () => {
    expect(isUi2Stage1Path('/settings')).toBe(true);
    expect(isUi2Stage1Path('/settings/interface')).toBe(true);
    expect(isUi2Stage1Path('/workspace')).toBe(true);
    expect(isUi2Stage1Path('/workspace/tasks')).toBe(true);
    expect(isUi2Stage1Path('/health')).toBe(true);
    expect(isUi2Stage1Path('/health/nutrition')).toBe(true);
    expect(isUi2Stage1Path('/health/statistics')).toBe(true);
    expect(isUi2Stage1Path('/trading')).toBe(false);
    expect(isUi2Stage1Path('/settingsx')).toBe(false);
    expect(isUi2Stage1Path('/workspacefoo')).toBe(false);
    expect(isUi2Stage1Path('/healthx')).toBe(false);
  });

  it('activates only for v2 with the server flag on a stage 1 route', () => {
    expect(resolveUi2Scope('/settings/interface', 'v2', true)).toBe('settings-workspace');
    expect(resolveUi2Scope('/workspace/tasks', 'v2', true)).toBe('settings-workspace');
    expect(resolveUi2Scope('/health/nutrition', 'v2', true)).toBe('settings-workspace');
    expect(resolveUi2Scope('/health/habits', 'v2', true)).toBe('settings-workspace');
    expect(resolveUi2Scope('/workspace/tasks', 'legacy', true)).toBeNull();
    expect(resolveUi2Scope('/workspace/tasks', 'v2', false)).toBeNull();
  });
});

describe('UI 2.0 stage 2 scope', () => {
  it('matches every Trading screen, Dashboard and Import', () => {
    expect(resolveUi2Scope('/trading', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/trading/overview', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/trading/tokens', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/trading/orders', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/trading/journal', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/trading/statistics', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/trading/robots', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/trading/sandbox', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/trading/trades/abc', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/dashboard', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/import', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/dashboard', 'legacy', true)).toBeNull();
  });

  it('matches all Finance routes and respects legacy/server flags', () => {
    expect(resolveUi2Scope('/finance', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/finance/overview', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/finance/journal', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/finance/accounts', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/finance/statistics', 'v2', true)).toBe('trading-finance');
    expect(resolveUi2Scope('/finance/accounts', 'legacy', true)).toBeNull();
    expect(resolveUi2Scope('/trading/tokens', 'v2', false)).toBeNull();
    expect(resolveUi2Scope('/financex', 'v2', true)).toBeNull();
  });

  it('activates for Signal themes without stored UI version or server switch', () => {
    expect(resolveUi2Scope('/trading', 'legacy', false, 'signal')).toBe('trading-finance');
    expect(resolveUi2Scope('/settings/interface', 'legacy', false, 'signal-dark')).toBe(
      'settings-workspace',
    );
    expect(resolveUi2Scope('/dashboard', 'legacy', false, 'studio')).toBeNull();
    expect(resolveUi2Scope('/settings/interface', 'v2', true, 'studio')).toBe('settings-workspace');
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
