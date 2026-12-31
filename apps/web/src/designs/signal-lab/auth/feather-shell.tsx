import { NexterLogo } from '@/components/nexter-logo';
import type { ReactNode, RefObject } from 'react';
import { useFeatherReducedMotion } from './feather-motion';

export interface FeatherShellProps {
  meta: string;
  overlay?: boolean;
  containerRef?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

export function FeatherShell({ meta, overlay = false, containerRef, children }: FeatherShellProps) {
  const reduced = useFeatherReducedMotion();

  return (
    <div
      ref={containerRef}
      className={overlay ? 'sl-auth sl-auth--lock' : 'sl-auth'}
      role={overlay ? 'dialog' : undefined}
      aria-modal={overlay ? 'true' : undefined}
      aria-label={overlay ? 'Блокировка Nexter' : undefined}
      tabIndex={overlay ? -1 : undefined}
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
