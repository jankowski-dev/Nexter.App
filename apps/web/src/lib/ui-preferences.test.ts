import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ACCENT_COLORS,
  isUi2Stage1Path,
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
  it('persists and reads the studio theme', () => {
    stubStorage();
    writeTheme('studio');
    expect(store.get('nexter-theme')).toBe('studio');
    expect(readTheme()).toBe('studio');
  });

  it('persists and reads the financial theme', () => {
    stubStorage();
    writeTheme('financial');
    expect(store.get('nexter-theme')).toBe('financial');
    expect(readTheme()).toBe('financial');
  });

  it('falls back to light for an unknown value', () => {
    stubStorage();
    store.set('nexter-theme', 'unknown');
    expect(readTheme()).toBe('light');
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

  it('forces legacy when the server kill switch is off', () => {
    stubStorage();
    writeUiVersion('v2');
    vi.stubGlobal('window', { __NEXTER_UI_V2_ENABLED__: false });
    expect(readServerUiV2Enabled()).toBe(false);
    expect(resolveAppearance('light', readUiVersion(), readServerUiV2Enabled())).toEqual({
      theme: 'light',
      design: null,
      ui: null,
      themeColor: '#f6f7f9',
    });
  });
});

describe('resolveAppearance', () => {
  it('keeps legacy attributes unchanged by default', () => {
    expect(resolveAppearance('light', 'legacy', true)).toEqual({
      theme: 'light',
      design: null,
      ui: null,
      themeColor: '#f6f7f9',
    });
    expect(resolveAppearance('dark', 'legacy', true)).toEqual({
      theme: 'dark',
      design: null,
      ui: null,
      themeColor: '#202329',
    });
    expect(resolveAppearance('studio', 'legacy', true)).toEqual({
      theme: 'light',
      design: 'studio',
      ui: null,
      themeColor: '#e7ebf1',
    });
    expect(resolveAppearance('financial', 'legacy', true)).toEqual({
      theme: 'light',
      design: 'financial',
      ui: null,
      themeColor: '#c9c6d4',
    });
  });

  it('enables the UI 2.0 token layer only when requested and allowed', () => {
    expect(resolveAppearance('light', 'v2', true)).toEqual({
      theme: 'light',
      design: null,
      ui: 'v2',
      themeColor: '#f5f6fa',
    });
    expect(resolveAppearance('dark', 'v2', true)).toEqual({
      theme: 'dark',
      design: null,
      ui: 'v2',
      themeColor: '#111017',
    });
    expect(resolveAppearance('dark', 'v2', false)).toEqual({
      theme: 'dark',
      design: null,
      ui: null,
      themeColor: '#202329',
    });
  });
});

describe('UI 2.0 stage 1 scope', () => {
  it('matches only Settings and Workspace routes', () => {
    expect(isUi2Stage1Path('/settings')).toBe(true);
    expect(isUi2Stage1Path('/settings/interface')).toBe(true);
    expect(isUi2Stage1Path('/workspace')).toBe(true);
    expect(isUi2Stage1Path('/workspace/tasks')).toBe(true);
    expect(isUi2Stage1Path('/trading')).toBe(false);
    expect(isUi2Stage1Path('/settingsx')).toBe(false);
    expect(isUi2Stage1Path('/workspacefoo')).toBe(false);
  });

  it('activates only for v2 with the server flag on a stage 1 route', () => {
    expect(resolveUi2Scope('/settings/interface', 'v2', true)).toBe('settings-workspace');
    expect(resolveUi2Scope('/workspace/tasks', 'v2', true)).toBe('settings-workspace');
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
