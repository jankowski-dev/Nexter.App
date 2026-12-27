import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DesignModule } from './contract';
import {
  applyDesignAttribute,
  DESIGN_QUERY_PARAM,
  DESIGN_STORAGE_KEY,
  readStoredDesignId,
  resolveRequestedDesignId,
  writeDesignId,
} from './preferences';
import { createDesignRegistry } from './registry';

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

function createRegistry(loaders?: { alt?: () => Promise<{ design: DesignModule }> }) {
  const design: DesignModule = { Shell: () => null, AuthLayout: () => null };
  return createDesignRegistry({
    manifests: [
      {
        id: 'signal',
        manifest: {
          id: 'signal',
          name: 'Signal',
          description: 'Signal',
          version: '1.0.0',
          themes: ['light', 'dark'],
        },
      },
      {
        id: 'alt',
        manifest: {
          id: 'alt',
          name: 'Alt',
          description: 'Alt design',
          version: '1.0.0',
          themes: ['light', 'dark'],
        },
      },
    ],
    loaders: {
      signal: () => Promise.resolve({ design }),
      alt: loaders?.alt ?? (() => Promise.resolve({ design })),
    },
  });
}

describe('design preference', () => {
  it('defaults to signal and persists a valid design', () => {
    stubStorage();
    const registry = createRegistry();
    expect(readStoredDesignId(registry)).toBe('signal');

    expect(writeDesignId('alt', registry)).toBe('alt');
    expect(store.get(DESIGN_STORAGE_KEY)).toBe('alt');
    expect(readStoredDesignId(registry)).toBe('alt');
  });

  it('migrates unknown stored ids to the default design', () => {
    stubStorage();
    store.set(DESIGN_STORAGE_KEY, 'missing-design');
    const registry = createRegistry();
    expect(readStoredDesignId(registry)).toBe('signal');
    expect(store.get(DESIGN_STORAGE_KEY)).toBe('signal');
  });

  it('resolves a valid design from the query string before storage', () => {
    stubStorage();
    store.set(DESIGN_STORAGE_KEY, 'signal');
    const registry = createRegistry();
    expect(resolveRequestedDesignId(`?${DESIGN_QUERY_PARAM}=alt`, registry)).toEqual({
      id: 'alt',
      source: 'url',
      hadInvalidUrl: false,
    });
  });

  it('reports invalid query values and falls back to signal', () => {
    stubStorage();
    const registry = createRegistry();
    expect(resolveRequestedDesignId(`?${DESIGN_QUERY_PARAM}=nope`, registry)).toEqual({
      id: 'signal',
      source: 'url',
      hadInvalidUrl: true,
    });
  });

  it('uses storage/default source when the query has no design override', () => {
    stubStorage();
    store.set(DESIGN_STORAGE_KEY, 'alt');
    const registry = createRegistry();
    expect(resolveRequestedDesignId('', registry)).toMatchObject({ id: 'alt', source: 'storage' });
  });

  it('sets the data-design attribute on the document root', () => {
    const dataset: Record<string, string> = {};
    vi.stubGlobal('document', { documentElement: { dataset } });
    applyDesignAttribute('alt');
    expect(dataset.design).toBe('alt');
  });

  it('writeDesignId falls back for an unknown design', () => {
    stubStorage();
    const registry = createRegistry();
    expect(writeDesignId('missing', registry)).toBe('signal');
    expect(store.get(DESIGN_STORAGE_KEY)).toBe('signal');
  });
});
