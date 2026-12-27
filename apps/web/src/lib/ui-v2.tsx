import { createContext, useContext, type ReactNode } from 'react';

const Ui2ScopeContext = createContext(false);

export function Ui2ScopeProvider({ active, children }: { active: boolean; children: ReactNode }) {
  return <Ui2ScopeContext.Provider value={active}>{children}</Ui2ScopeContext.Provider>;
}

export function useUi2Scope(): boolean {
  return useContext(Ui2ScopeContext);
}
