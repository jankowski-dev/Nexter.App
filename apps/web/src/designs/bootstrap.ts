import type { LoadedDesign } from './contract';
import {
  applyDesignAttribute,
  DESIGN_QUERY_PARAM,
  persistDesignId,
  resolveRequestedDesignId,
} from './preferences';
import { designRegistry, type DesignRegistry } from './registry';

export interface DesignLoadResult {
  loaded: LoadedDesign;
  fellBack: boolean;
}

export async function loadDesignWithFallback(
  registry: DesignRegistry,
  rawId: string | null | undefined,
): Promise<DesignLoadResult> {
  const requested = registry.resolveId(rawId);
  try {
    return { loaded: await registry.load(requested), fellBack: false };
  } catch (error) {
    if (requested === registry.defaultId) throw error;
    console.warn(
      `[designs] Failed to load design "${requested}", falling back to "${registry.defaultId}".`,
      error,
    );
    const loaded = await registry.load(registry.defaultId);
    return { loaded, fellBack: true };
  }
}

function stripDesignQueryParam(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(DESIGN_QUERY_PARAM)) return;
    url.searchParams.delete(DESIGN_QUERY_PARAM);
    const next = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, '', next);
  } catch {
    // Ignore unusual location objects.
  }
}

/**
 * Loads the active design before the first React render. An explicit
 * `?nexter-design=<id>` wins over localStorage, is validated against installed
 * packs and is removed from the address bar afterwards.
 */
export async function preloadActiveDesign(
  registry: DesignRegistry = designRegistry,
): Promise<LoadedDesign> {
  const search = typeof window === 'undefined' ? '' : window.location.search;
  const requested = resolveRequestedDesignId(search, registry);
  const result = await loadDesignWithFallback(registry, requested.id);
  if (requested.source === 'url') {
    persistDesignId(result.loaded.id, registry);
  } else if (result.fellBack) {
    persistDesignId(result.loaded.id, registry);
  }
  if (typeof window !== 'undefined') {
    if (requested.source === 'url') stripDesignQueryParam();
    applyDesignAttribute(result.loaded.id);
  }
  return result.loaded;
}
