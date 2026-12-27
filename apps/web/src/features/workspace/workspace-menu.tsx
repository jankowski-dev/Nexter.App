import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SignalIcon, type SignalIconName } from './signal-icons';

export function WorkspaceMenu<T extends string>({
  label,
  value,
  options,
  onChange,
  triggerLabel,
  signalIcon,
}: {
  label: string;
  icon?: ReactNode;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; count?: number }>;
  onChange: (value: T) => void;
  className?: string;
  triggerLabel?: string;
  signalIcon?: SignalIconName;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const trigger = triggerLabel ?? current?.label ?? label;
  return (
    <div ref={rootRef} className="ws-menu-wrap">
      <button
        type="button"
        className={`ws-menu-btn ${open ? 'open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${trigger}`}
        title={`${label}: ${trigger}`}
        onClick={() => setOpen((value) => !value)}
      >
        <SignalIcon name={signalIcon ?? 'filter'} size={14} />
        <span className="ws-menu-txt">{trigger}</span>
        <SignalIcon name="chevronDown" size={12} className="ws-menu-chev" />
      </button>
      {open ? (
        <div className="ws-menu" role="menu" aria-label={label}>
          {options.map((option) => {
            const active = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`ws-menu-item ${active ? 'active' : ''}`}
              >
                <span className="ws-menu-check">
                  {active ? <SignalIcon name="check" size={13} /> : null}
                </span>
                <span className="ws-menu-opt">{option.label}</span>
                {option.count != null ? <em className="ws-menu-count">{option.count}</em> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
