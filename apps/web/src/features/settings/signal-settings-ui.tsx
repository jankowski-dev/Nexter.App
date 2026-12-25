import type { CSSProperties, ReactNode } from 'react';

export type SignalIconName =
  | 'info'
  | 'check'
  | 'refresh'
  | 'copy'
  | 'bell'
  | 'chart'
  | 'wallet'
  | 'credit-card'
  | 'globe'
  | 'card'
  | 'arrowUp'
  | 'arrowDown';

const ICON_PATHS: Record<SignalIconName, ReactNode> = {
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v6M12 7.5h.01" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  refresh: (
    <>
      <path d="M20 12a8 8 0 0 1-13.7 5.7M4 12a8 8 0 0 1 13.7-5.7" />
      <path d="M18 3.5v3.8h-3.8M6 20.5v-3.8h3.8" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h8" />
    </>
  ),
  bell: (
    <>
      <path d="M6.5 9.5a5.5 5.5 0 1 1 11 0c0 4.5 1.8 5.5 1.8 5.5H4.7s1.8-1 1.8-5.5z" />
      <path d="M10 18.5a2.1 2.1 0 0 0 4 0" />
    </>
  ),
  chart: (
    <>
      <path d="M4 19.5h16" />
      <path d="M6 16l4-5 3.5 3L18 7" />
      <circle cx="18" cy="7" r="1.3" fill="currentColor" />
    </>
  ),
  wallet: (
    <>
      <rect x="4" y="6.5" width="16" height="12" rx="2.5" />
      <path d="M4 10h16" />
      <circle cx="16" cy="14" r="1" fill="currentColor" />
    </>
  ),
  'credit-card': (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.4" />
      <path d="M3.5 10h17" />
      <path d="M7 14.5h3.5" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M4 12h16M12 4c2.5 2.3 2.5 13.7 0 16M12 4c-2.5 2.3-2.5 13.7 0 16" />
    </>
  ),
  card: (
    <>
      <rect x="3.5" y="6" width="17" height="12" rx="2.2" />
      <path d="M3.5 10h17" />
      <path d="M7 14.5h3" />
    </>
  ),
  arrowUp: <path d="M7 17L17 7M9 7h8v8" />,
  arrowDown: <path d="M7 7l10 10M17 9v8H9" />,
};

export function SignalIcon({ name, size = 14 }: { name: SignalIconName; size?: number }) {
  return (
    <svg
      className="ic"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

export function SetRow({
  title,
  desc,
  children,
  noBorder = false,
  style,
}: {
  title: ReactNode;
  desc?: ReactNode;
  children?: ReactNode;
  noBorder?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div className="fa-set-row" style={{ ...(noBorder ? { borderTop: 0 } : null), ...style }}>
      <div className="info">
        <b>{title}</b>
        {desc ? <small>{desc}</small> : null}
      </div>
      <div className="fa-set-control">{children}</div>
    </div>
  );
}

export function SignalSwitch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="fa-switch"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  );
}

export function SignalNote({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: 'info' | 'warn';
}) {
  return (
    <div className={`fa-inline-note${tone === 'warn' ? ' warn' : ''}`}>
      <SignalIcon name="info" size={14} />
      <span>{children}</span>
    </div>
  );
}

export function SignalSaveBar({
  pending,
  saved,
  error,
  onSave,
  label = 'Сохранить настройки',
  extra,
}: {
  pending: boolean;
  saved?: boolean;
  error?: string | null;
  onSave: () => void;
  label?: string;
  extra?: ReactNode;
}) {
  return (
    <div className="fa-main-action-bar" style={{ marginTop: 12 }}>
      <button type="button" className="fa-btn primary" onClick={onSave} disabled={pending}>
        <SignalIcon name="check" size={13} />
        {pending ? 'Сохраняю…' : label}
      </button>
      {extra}
      {error ? (
        <span className="fa-small" role="alert" style={{ color: 'var(--danger)' }}>
          {error}
        </span>
      ) : null}
      {!error && saved ? <span className="fa-small fa-muted">Сохранено</span> : null}
    </div>
  );
}

export function SignalLoading({ label = 'Загружаю…' }: { label?: string }) {
  return (
    <div className="fa-inline-note">
      <SignalIcon name="refresh" size={14} />
      <span>{label}</span>
    </div>
  );
}

export function SignalError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="fa-inline-note warn" role="alert">
      <SignalIcon name="info" size={14} />
      <span style={{ flex: 1 }}>{message}</span>
      {onRetry ? (
        <button type="button" className="fa-btn sm" onClick={onRetry}>
          Повторить
        </button>
      ) : null}
    </div>
  );
}

export function SignalField({
  label,
  children,
  style,
}: {
  label: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <label className="fa-field" style={style}>
      <span>{label}</span>
      {children}
    </label>
  );
}
