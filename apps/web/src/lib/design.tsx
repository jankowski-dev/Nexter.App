import { createContext, useContext, type ReactNode } from 'react';

export type DesignSkin = 'signal' | 'studio';

const DesignContext = createContext<DesignSkin>('signal');

export function DesignProvider({ skin, children }: { skin: DesignSkin; children: ReactNode }) {
  return <DesignContext.Provider value={skin}>{children}</DesignContext.Provider>;
}

export function useDesignSkin(): DesignSkin {
  return useContext(DesignContext);
}

export function useSignalDesign(): boolean {
  return useDesignSkin() === 'signal';
}

export function useStudioDesign(): boolean {
  return useDesignSkin() === 'studio';
}
