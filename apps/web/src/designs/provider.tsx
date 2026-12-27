import type { ReactNode } from 'react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { loadDesignWithFallback } from './bootstrap';
import type { DesignManifest, DesignModule, LoadedDesign } from './contract';
import {
  applyDesignAttribute,
  readStoredDesignId,
  subscribeDesignPreference,
  writeDesignId,
} from './preferences';
import { designRegistry, type DesignRegistry } from './registry';
import type { DesignScreenId } from './screens';

export interface DesignContextValue {
  designId: string;
  manifest: DesignManifest;
  module: DesignModule;
  registry: DesignRegistry;
  manifests: readonly DesignManifest[];
  selectDesign: (id: string) => void;
}

const DesignContext = createContext<DesignContextValue | null>(null);

export function DesignsProvider({
  children,
  registry = designRegistry,
  initial,
}: {
  children: ReactNode;
  registry?: DesignRegistry;
  initial?: LoadedDesign;
}) {
  const [active, setActive] = useState<LoadedDesign | null>(initial ?? null);
  const activeId = active?.id ?? null;
  const requestSeq = useRef(0);

  useEffect(() => {
    if (initial) applyDesignAttribute(initial.id);
  }, [initial]);

  useEffect(() => {
    if (!active) {
      const seq = ++requestSeq.current;
      void loadDesignWithFallback(registry, readStoredDesignId(registry))
        .then(({ loaded, fellBack }) => {
          if (seq !== requestSeq.current) return;
          if (fellBack) writeDesignId(loaded.id, registry);
          applyDesignAttribute(loaded.id);
          setActive(loaded);
        })
        .catch((error: unknown) => {
          console.error('[designs] Failed to load the default design', error);
        });
    }

    return subscribeDesignPreference(() => {
      const nextId = readStoredDesignId(registry);
      if (nextId === activeId) return;
      const seq = ++requestSeq.current;
      void loadDesignWithFallback(registry, nextId)
        .then(({ loaded, fellBack }) => {
          if (seq !== requestSeq.current) return;
          if (fellBack) writeDesignId(loaded.id, registry);
          applyDesignAttribute(loaded.id);
          setActive(loaded);
        })
        .catch((error: unknown) => {
          console.error(`[designs] Failed to switch to design "${nextId}"`, error);
        });
    });
  }, [registry, active, activeId]);

  const selectDesign = useCallback(
    (id: string) => {
      writeDesignId(id, registry);
    },
    [registry],
  );

  const contextValue = useMemo<DesignContextValue | null>(() => {
    if (!active) return null;
    return {
      designId: active.id,
      manifest: active.manifest,
      module: active.module,
      registry,
      manifests: registry.listManifests(),
      selectDesign,
    };
  }, [active, registry, selectDesign]);

  if (!contextValue) return null;
  return <DesignContext.Provider value={contextValue}>{children}</DesignContext.Provider>;
}

export function useOptionalDesign(): DesignContextValue | null {
  return useContext(DesignContext);
}

export function useDesign(): DesignContextValue {
  const context = useContext(DesignContext);
  if (!context) {
    throw new Error('useDesign must be used inside DesignsProvider');
  }
  return context;
}

export function DesignScreen({ id, fallback }: { id: DesignScreenId | null; fallback: ReactNode }) {
  const design = useOptionalDesign();
  const Screen = id ? design?.module.screens?.[id] : undefined;
  if (!Screen || !id) return <>{fallback}</>;
  return <Screen screenId={id} />;
}
