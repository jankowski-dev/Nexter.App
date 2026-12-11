import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ACCENT_COLORS,
  readAccentColors,
  readTheme,
  writeAccentColors,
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
