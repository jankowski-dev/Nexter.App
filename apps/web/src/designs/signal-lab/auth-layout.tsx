import { applySignalPreferences, useSignalPreferences } from '@/lib/ui-preferences';
import { useRouterState } from '@tanstack/react-router';
import { useEffect } from 'react';
import type { DesignAuthLayoutProps } from '../contract';
import { resolveFeatherAuthMeta } from './auth/feather-model';
import { FeatherShell } from './auth/feather-shell';

export function SignalLabAuthLayout({ children }: DesignAuthLayoutProps) {
  const preferences = useSignalPreferences();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    applySignalPreferences(preferences);
  }, [preferences]);

  return <FeatherShell meta={resolveFeatherAuthMeta(pathname)}>{children}</FeatherShell>;
}
