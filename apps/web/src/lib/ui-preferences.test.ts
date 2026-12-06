import { afterEach, describe, expect, it, vi } from 'vitest';
import { readTheme, writeTheme } from './ui-preferences';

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
