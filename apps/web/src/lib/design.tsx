import { createContext, useContext, type ReactNode } from 'react';

export type DesignSkin = 'classic' | 'studio' | 'financial';

const DesignContext = createContext<DesignSkin>('classic');

export function DesignProvider({ skin, children }: { skin: DesignSkin; children: ReactNode }) {
  return <DesignContext.Provider value={skin}>{children}</DesignContext.Provider>;
}

export function useDesignSkin(): DesignSkin {
  return useContext(DesignContext);
}

export function useStudioDesign(): boolean {
  return useDesignSkin() === 'studio';
}

export function useFinancialDesign(): boolean {
  return useDesignSkin() === 'financial';
}
