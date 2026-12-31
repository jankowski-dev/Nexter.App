import { cn } from '@/lib/utils';
import { useEffect, useRef, type ReactNode } from 'react';

export function EyeIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.6" />
    </svg>
  );
}

export function EyeOffIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 3l18 18" />
      <path d="M10.6 6.1A9.7 9.7 0 0 1 12 6c6 0 9.5 6 9.5 6a16.6 16.6 0 0 1-3.2 3.8M6.3 7.7A16.5 16.5 0 0 0 2.5 12s3.5 6 9.5 6c1.5 0 2.9-.36 4.1-.9" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

export function BackspaceIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7 6-7Z" />
      <path d="m12 9 6 6M18 9l-6 6" />
    </svg>
  );
}

export function FeatherAlert({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p className="sl-auth-alert" role="alert" id={id}>
      {children}
    </p>
  );
}

export interface FeatherSubmitButtonProps {
  type?: 'submit' | 'button';
  loading?: boolean;
  loadingLabel?: string;
  done?: boolean;
  doneLabel?: string;
  disabled?: boolean;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}

export function FeatherSubmitButton({
  type = 'submit',
  loading = false,
  loadingLabel,
  done = false,
  doneLabel,
  disabled = false,
  className,
  onClick,
  children,
}: FeatherSubmitButtonProps) {
  const showDone = done;
  const showLoading = !showDone && loading;
  const busy = showDone || showLoading;
  const label = showDone
    ? (doneLabel ?? children)
    : showLoading
      ? (loadingLabel ?? children)
      : children;

  return (
    <button
      type={type}
      className={cn(
        'sl-auth-submit',
        showLoading && 'is-loading',
        showDone && 'is-done',
        className,
      )}
      disabled={busy || disabled}
      aria-busy={busy ? 'true' : undefined}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

export function FeatherSuccess({ title, subtitle }: { title: string; subtitle: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    containerRef.current?.focus();
  }, []);

  return (
    <div
      ref={containerRef}
      className="sl-auth-success"
      role="status"
      aria-live="polite"
      tabIndex={-1}
    >
      <span className="sl-auth-check" aria-hidden="true">
        <CheckIcon />
      </span>
      <h2 className="sl-auth-title sl-auth-title--unlock">{title}</h2>
      <p className="sl-auth-sub">{subtitle}</p>
    </div>
  );
}

export interface FeatherConfirmProps {
  id?: string;
  text: string;
  cancelLabel?: string;
  confirmLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function FeatherConfirm({
  id,
  text,
  cancelLabel = 'Отмена',
  confirmLabel = 'Сбросить и выйти',
  busy = false,
  onCancel,
  onConfirm,
}: FeatherConfirmProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  return (
    <div className="sl-auth-confirm" id={id} role="group" aria-label="Подтверждение выхода">
      <p className="sl-auth-confirm-text">{text}</p>
      <div className="sl-auth-confirm-actions">
        <button
          ref={cancelRef}
          type="button"
          className="sl-auth-btn-ghost"
          disabled={busy}
          onClick={onCancel}
        >
          {cancelLabel}
        </button>
        <button type="button" className="sl-auth-btn-solid" disabled={busy} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}
