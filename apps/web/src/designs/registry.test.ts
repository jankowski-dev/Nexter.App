import { describe, expect, it, vi } from 'vitest';
import type { DesignManifest, DesignModule } from './contract';
import { designRegistry, createDesignRegistry } from './registry';

function manifest(id: string, name = id): DesignManifest {
  return {
    id,
    name,
    description: `Design ${name}`,
    version: '1.0.0',
    themes: ['light', 'dark'],
  };
}

function moduleFor(id: string): DesignModule {
  return {
    Shell: () => null,
    AuthLayout: () => null,
    screens: {
      dashboard: ({ screenId }) => `Screen ${id}:${screenId}`,
    },
  };
}

describe('createDesignRegistry', () => {
  it('sorts the default design first and resolves unknown ids to the default', async () => {
    const registry = createDesignRegistry({
      manifests: [
        { id: 'beta', manifest: manifest('beta', 'Beta') },
        { id: 'signal', manifest: manifest('signal', 'Signal') },
      ],
      loaders: {
        beta: () => Promise.resolve({ design: moduleFor('beta') }),
        signal: () => Promise.resolve({ design: moduleFor('signal') }),
      },
    });

    expect(registry.defaultId).toBe('signal');
    expect(registry.listManifests().map((item) => item.id)).toEqual(['signal', 'beta']);
    expect(registry.getManifest('beta')?.name).toBe('Beta');
    expect(registry.resolveId('missing')).toBe('signal');
    expect(registry.resolveId(null)).toBe('signal');
    const loaded = await registry.load('missing');
    expect(loaded.id).toBe('signal');
  });

  it('validates manifests, duplicate ids, loaders and the default design', () => {
    expect(() =>
      createDesignRegistry({
        manifests: [{ id: 'signal', manifest: manifest('signal') }],
        loaders: {},
      }),
    ).toThrow('has no module loader');
    expect(() =>
      createDesignRegistry({
        manifests: [{ id: 'wrong', manifest: manifest('other') }],
        loaders: { wrong: () => Promise.resolve({ design: moduleFor('wrong') }) },
      }),
    ).toThrow('must match folder');
    expect(() =>
      createDesignRegistry({
        manifests: [
          { id: 'signal', manifest: manifest('signal') },
          { id: 'signal', manifest: manifest('signal') },
        ],
        loaders: { signal: () => Promise.resolve({ design: moduleFor('signal') }) },
      }),
    ).toThrow('Duplicate design id');
    expect(() =>
      createDesignRegistry({
        manifests: [{ id: 'signal', manifest: { ...manifest('signal'), themes: [] } }],
        loaders: { signal: () => Promise.resolve({ design: moduleFor('signal') }) },
      }),
    ).toThrow('themes');
    expect(() =>
      createDesignRegistry({
        manifests: [{ id: 'beta', manifest: manifest('beta') }],
        loaders: { beta: () => Promise.resolve({ design: moduleFor('beta') }) },
      }),
    ).toThrow('Default design "signal" is not installed');
    expect(() =>
      createDesignRegistry({
        manifests: [{ id: 'signal', manifest: { ...manifest('signal'), id: 'ui' + '2' } }],
        loaders: { signal: () => Promise.resolve({ design: moduleFor('signal') }) },
      }),
    ).toThrow('must match folder');
  });

  it('caches loaded modules and retries after a failed load', async () => {
    const loader = vi
      .fn<() => Promise<{ design: DesignModule }>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ design: moduleFor('alt') });
    const registry = createDesignRegistry({
      manifests: [
        { id: 'signal', manifest: manifest('signal') },
        { id: 'alt', manifest: manifest('alt', 'Alt') },
      ],
      loaders: {
        signal: () => Promise.resolve({ design: moduleFor('signal') }),
        alt: loader,
      },
    });

    await expect(registry.load('alt')).rejects.toThrow('offline');
    const loaded = await registry.load('alt');
    expect(loaded.id).toBe('alt');
    expect(loaded.module).toBeTruthy();
    await registry.load('alt');
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('discovers the built-in Signal design', () => {
    expect(designRegistry.resolveId(null)).toBe('signal');
    expect(designRegistry.getManifest('signal')?.themes).toEqual(['light', 'dark']);
  });

  it('discovers the editable Signal Lab copy alongside Signal', () => {
    expect(designRegistry.resolveId('signal-lab')).toBe('signal-lab');
    expect(designRegistry.getManifest('signal-lab')?.name).toBe('Signal Lab');
    expect(designRegistry.getManifest('signal-lab')?.themes).toEqual(['light', 'dark']);
  });
});
