import type { ReactNode } from 'react';
import { FinanceIcon, type FinanceIconName } from './finance-icons';

export type FinanceModalTone = 'primary' | 'rose' | 'green' | 'amber';

export function FinanceModalHead({
  icon,
  tone = 'primary',
  title,
  subtitle,
}: {
  icon: FinanceIconName;
  tone?: FinanceModalTone;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="fin-head-info">
      <span className={`fin-head-icon fin-head-icon--${tone}`}>
        <FinanceIcon name={icon} className="h-5 w-5" />
      </span>
      <div className="fin-head-text">
        <h2 className="fin-title">{title}</h2>
        <p className="fin-subtitle">{subtitle}</p>
      </div>
    </div>
  );
}

export function FinanceModalError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div className="fin-error" role="alert">
      {error}
    </div>
  );
}

export function FinanceModalFooter({
  onClose,
  onSubmit,
  saving,
  submitLabel,
  cancelLabel = 'Отмена',
  note,
  disabled = false,
}: {
  onClose: () => void;
  onSubmit: () => void;
  saving: boolean;
  submitLabel: string;
  cancelLabel?: string;
  note?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <div className="fin-footer-inner">
      {note ? <span className="fin-footer-note">{note}</span> : null}
      <div className="fin-footer-actions">
        <button type="button" className="fin-btn fin-btn--ghost" onClick={onClose}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className="fin-btn fin-btn--primary"
          onClick={onSubmit}
          disabled={saving || disabled}
        >
          {saving ? 'Сохраняю…' : submitLabel}
        </button>
      </div>
    </div>
  );
}
