import type { ReactNode } from 'react';
import { OmIcon } from './om-icons';

export type StatusNoticeTone = 'info' | 'loading' | 'success' | 'warning' | 'error';

export function StatusNotice({
  tone = 'info',
  children,
  action,
  testId = 'modal-status-notice',
}: {
  tone?: StatusNoticeTone;
  children: ReactNode;
  action?: ReactNode;
  testId?: string;
}) {
  const icon =
    tone === 'loading' ? (
      <span className="om-spinner" aria-hidden="true" />
    ) : (
      <OmIcon
        name={
          tone === 'success' ? 'check' : tone === 'warning' || tone === 'error' ? 'alert' : 'info'
        }
        className="om-icon-sm"
      />
    );

  return (
    <div
      data-testid={testId}
      className={`om-notice om-notice--${tone}`}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <span className="om-notice-icon">{icon}</span>
      <span className="om-notice-text">{children}</span>
      {action ? <span className="om-notice-action">{action}</span> : null}
    </div>
  );
}
