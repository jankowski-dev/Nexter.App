import { createContext, useContext, type ReactNode } from 'react';

const StudioDesignContext = createContext(false);

export function StudioDesignProvider({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  return <StudioDesignContext.Provider value={active}>{children}</StudioDesignContext.Provider>;
}

export function useStudioDesign(): boolean {
  return useContext(StudioDesignContext);
}
