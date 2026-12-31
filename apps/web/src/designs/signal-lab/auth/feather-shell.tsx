import { NexterLogo } from '@/components/nexter-logo';
import type { ReactNode } from 'react';
import { useFeatherReducedMotion } from './feather-motion';

export interface FeatherShellProps {
  meta: string;
  overlay?: boolean;
  children: ReactNode;
}

export function FeatherShell({ meta, overlay = false, children }: FeatherShellProps) {
  const reduced = useFeatherReducedMotion();

  return (
    <div
      className={overlay ? 'sl-auth sl-auth--lock' : 'sl-auth'}
      role={overlay ? 'dialog' : undefined}
      aria-modal={overlay ? 'true' : undefined}
      aria-label={overlay ? 'Блокировка Nexter' : undefined}
    >
      <header className="sl-auth-top">
        <span className="sl-auth-brand">
          <NexterLogo continuous={!reduced} className="sl-auth-logo" />
          <span className="sl-auth-word">Nexter</span>
        </span>
        <span className="sl-auth-meta">{meta}</span>
      </header>
      <main className="sl-auth-body">
        <div className="sl-auth-card">{children}</div>
      </main>
    </div>
  );
}
