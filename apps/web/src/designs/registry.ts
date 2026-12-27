import type { DesignManifest, DesignModule, LoadedDesign } from './contract';

export const DESIGN_ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
export const DEFAULT_DESIGN_ID = 'signal';
export const RESERVED_DESIGN_IDS = new Set([
  ['legacy'].join(''),
  ['stu', 'dio'].join(''),
  ['ui', '2'].join(''),
  ['ui', '-v2'].join(''),
]);

export interface DesignManifestModule {
  default: DesignManifest;
}

export interface DesignEntryModule {
  design: DesignModule;
}

export interface DesignRegistryOptions {
  manifests: ReadonlyArray<{ id: string; manifest: DesignManifest }>;
  loaders: Readonly<Record<string, () => Promise<DesignEntryModule>>>;
  defaultId?: string;
}

export interface DesignRegistry {
  readonly defaultId: string;
  listManifests(): readonly DesignManifest[];
  getManifest(id: string): DesignManifest | undefined;
  resolveId(raw: string | null | undefined): string;
  load(raw: string): Promise<LoadedDesign>;
}

function validateManifest(folderId: string, manifest: DesignManifest | undefined): DesignManifest {
  if (!manifest || typeof manifest !== 'object') {
    throw new Error(`Design manifest "${folderId}" is missing or invalid`);
  }
  const { id, name, description, version, themes } = manifest;
  if (id !== folderId) {
    throw new Error(`Design manifest id "${id}" must match folder "${folderId}"`);
  }
  if (!DESIGN_ID_PATTERN.test(id)) {
    throw new Error(`Design id "${id}" must match ${DESIGN_ID_PATTERN}`);
  }
  if (RESERVED_DESIGN_IDS.has(id)) {
    throw new Error(`Design id "${id}" is reserved`);
  }
  if (!name?.trim() || !description?.trim() || !version?.trim()) {
    throw new Error(`Design "${id}" requires name, description and version`);
  }
  if (
    !Array.isArray(themes) ||
    themes.length === 0 ||
    themes.some((theme) => theme !== 'light' && theme !== 'dark')
  ) {
    throw new Error(`Design "${id}" themes must be a non-empty subset of light/dark`);
  }
  return manifest;
}

export function createDesignRegistry(options: DesignRegistryOptions): DesignRegistry {
  const defaultId = options.defaultId ?? DEFAULT_DESIGN_ID;
  const manifestsById = new Map<string, DesignManifest>();
  const entries: Array<{ id: string; manifest: DesignManifest }> = [];
  for (const entry of options.manifests) {
    const manifest = validateManifest(entry.id, entry.manifest);
    if (manifestsById.has(manifest.id)) {
      throw new Error(`Duplicate design id "${manifest.id}"`);
    }
    if (typeof options.loaders[entry.id] !== 'function') {
      throw new Error(`Design "${entry.id}" has no module loader`);
    }
    manifestsById.set(entry.id, manifest);
    entries.push({ id: entry.id, manifest });
  }
  if (!manifestsById.has(defaultId)) {
    throw new Error(`Default design "${defaultId}" is not installed`);
  }
  const sortedManifests = entries
    .map((entry) => entry.manifest)
    .sort((left, right) => {
      if (left.id === defaultId) return -1;
      if (right.id === defaultId) return 1;
      return left.name.localeCompare(right.name);
    });
  const cache = new Map<string, Promise<LoadedDesign>>();

  function resolveId(raw: string | null | undefined): string {
    return raw && manifestsById.has(raw) ? raw : defaultId;
  }

  async function loadUncached(id: string): Promise<LoadedDesign> {
    const manifest = manifestsById.get(id);
    const loader = options.loaders[id];
    if (!manifest || !loader) throw new Error(`Design "${id}" is not installed`);
    const module = await loader();
    if (!module?.design || typeof module.design.Shell !== 'function') {
      throw new Error(`Design "${id}" module does not export a valid design`);
    }
    return { id, manifest, module: module.design };
  }

  function load(raw: string): Promise<LoadedDesign> {
    const id = resolveId(raw);
    const existing = cache.get(id);
    if (existing) return existing;
    const pending = loadUncached(id).catch((error) => {
      cache.delete(id);
      throw error;
    });
    cache.set(id, pending);
    return pending;
  }

  return {
    defaultId,
    listManifests: () => sortedManifests,
    getManifest: (id) => manifestsById.get(id),
    resolveId,
    load,
  };
}

const discoveredManifests = import.meta.glob<DesignManifestModule>('./*/manifest.json', {
  eager: true,
});
const discoveredLoaders = import.meta.glob<DesignEntryModule>('./*/index.tsx');
const manifestEntries = Object.entries(discoveredManifests).map(([path, module]) => ({
  id: path.split('/')[1] ?? '',
  manifest: module.default,
}));
const loaderEntries = Object.fromEntries(
  Object.entries(discoveredLoaders).map(([path, loader]) => [path.split('/')[1] ?? '', loader]),
);

export const designRegistry: DesignRegistry = createDesignRegistry({
  manifests: manifestEntries,
  loaders: loaderEntries,
  defaultId: DEFAULT_DESIGN_ID,
});
