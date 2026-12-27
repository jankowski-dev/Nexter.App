import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadDesignWithFallback, preloadActiveDesign } from './bootstrap';
import type { DesignModule } from './contract';
import { DESIGN_STORAGE_KEY } from './preferences';
import { createDesignRegistry } from './registry';

const store = new Map<string, string>();

afterEach(() => {
  store.clear();
  vi.unstubAllGlobals();
});

function stubBrowser(search = '') {
  const dataset: Record<string, string> = {};
  const events: Array<{ type: string; detail?: unknown }> = [];
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
  const location = {
    pathname: '/dashboard',
    search,
    hash: '',
    href: `https://nexter.local/dashboard${search}`,
  };
  const history = {
    state: null as unknown,
    replaceState: vi.fn((state: unknown, _title: string, url: string) => {
      history.state = state;
      const parsed = new URL(url, 'https://nexter.local');
      location.pathname = parsed.pathname;
      location.search = parsed.search;
      location.hash = parsed.hash;
      location.href = parsed.href;
    }),
  };
  vi.stubGlobal('window', {
    location,
    history,
    dispatchEvent: (event: { type: string; detail?: unknown }) => {
      events.push(event);
      return true;
    },
  });
  vi.stubGlobal(
    'CustomEvent',
    class {
      type: string;
      detail?: unknown;
      constructor(type: string, init?: { detail?: unknown }) {
        this.type = type;
        this.detail = init?.detail;
      }
    },
  );
  vi.stubGlobal('document', { documentElement: { dataset } });
  return { dataset, events, location, history };
}

function createRegistry(altLoader?: () => Promise<{ design: DesignModule }>) {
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
          description: 'Alt',
          version: '1.0.0',
          themes: ['light', 'dark'],
        },
      },
    ],
    loaders: {
      signal: () => Promise.resolve({ design }),
      alt: altLoader ?? (() => Promise.resolve({ design })),
    },
  });
}

describe('design bootstrap', () => {
  it('loads an installed design and falls back to signal on load failure', async () => {
    const registry = createRegistry(() => Promise.reject(new Error('chunk failed')));
    const failed = await loadDesignWithFallback(registry, 'alt');
    expect(failed.loaded.id).toBe('signal');
    expect(failed.fellBack).toBe(true);

    const ok = await loadDesignWithFallback(createRegistry(), 'alt');
    expect(ok.loaded.id).toBe('alt');
    expect(ok.fellBack).toBe(false);
  });

  it('applies a valid query override, persists it and strips the query param', async () => {
    const browser = stubBrowser('?nexter-design=alt');
    const registry = createRegistry();
    const loaded = await preloadActiveDesign(registry);
    expect(loaded.id).toBe('alt');
    expect(store.get(DESIGN_STORAGE_KEY)).toBe('alt');
    expect(browser.location.search).toBe('');
    expect(browser.dataset.design).toBe('alt');
  });

  it('falls back to signal for an invalid query override and removes the param', async () => {
    const browser = stubBrowser('?nexter-design=missing');
    const registry = createRegistry();
    const loaded = await preloadActiveDesign(registry);
    expect(loaded.id).toBe('signal');
    expect(store.get(DESIGN_STORAGE_KEY)).toBe('signal');
    expect(browser.location.search).toBe('');
    expect(browser.dataset.design).toBe('signal');
  });

  it('falls back and normalizes storage when the stored design module fails', async () => {
    const browser = stubBrowser();
    store.set(DESIGN_STORAGE_KEY, 'alt');
    const registry = createRegistry(() => Promise.reject(new Error('chunk failed')));
    const loaded = await preloadActiveDesign(registry);
    expect(loaded.id).toBe('signal');
    expect(store.get(DESIGN_STORAGE_KEY)).toBe('signal');
    expect(browser.dataset.design).toBe('signal');
  });
});
