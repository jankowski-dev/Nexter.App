import { notifyUiPreference, subscribeUiPreference } from '@/lib/ui-preferences';
import { DEFAULT_DESIGN_ID, designRegistry, type DesignRegistry } from './registry';

export const DESIGN_STORAGE_KEY = 'nexter-design';
export const DESIGN_QUERY_PARAM = 'nexter-design';

export interface RequestedDesign {
  id: string;
  source: 'url' | 'storage' | 'default';
  hadInvalidUrl: boolean;
}

export function readStoredDesignId(registry: DesignRegistry = designRegistry): string {
  try {
    const raw = localStorage.getItem(DESIGN_STORAGE_KEY);
    const resolved = registry.resolveId(raw);
    if (raw !== null && raw !== resolved) {
      try {
        localStorage.setItem(DESIGN_STORAGE_KEY, resolved);
      } catch {
        // Storage may be unavailable; keep the resolved id in memory.
      }
    }
    return resolved;
  } catch {
    return registry.defaultId;
  }
}

/** Resolves an explicit `?nexter-design=<id>` override before the app boots. */
export function resolveRequestedDesignId(
  search: string,
  registry: DesignRegistry = designRegistry,
): RequestedDesign {
  const params = new URLSearchParams(search);
  const fromUrl = params.get(DESIGN_QUERY_PARAM);
  if (fromUrl !== null) {
    const resolved = registry.resolveId(fromUrl);
    if (fromUrl === resolved) {
      return { id: resolved, source: 'url', hadInvalidUrl: false };
    }
    return { id: resolved, source: 'url', hadInvalidUrl: true };
  }
  let hasStored = false;
  try {
    hasStored = localStorage.getItem(DESIGN_STORAGE_KEY) !== null;
  } catch {
    hasStored = false;
  }
  const id = readStoredDesignId(registry);
  return {
    id: id || registry.defaultId || DEFAULT_DESIGN_ID,
    source: hasStored ? 'storage' : 'default',
    hadInvalidUrl: false,
  };
}

export function persistDesignId(id: string, registry: DesignRegistry = designRegistry): string {
  const resolved = registry.resolveId(id);
  try {
    localStorage.setItem(DESIGN_STORAGE_KEY, resolved);
  } catch {
    // Storage may be unavailable; apply for this session only.
  }
  notifyUiPreference(DESIGN_STORAGE_KEY);
  return resolved;
}

export function writeDesignId(id: string, registry: DesignRegistry = designRegistry): string {
  return persistDesignId(id, registry);
}

export function subscribeDesignPreference(listener: () => void): () => void {
  return subscribeUiPreference(DESIGN_STORAGE_KEY, listener);
}

export function applyDesignAttribute(id: string): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.design = id;
}
