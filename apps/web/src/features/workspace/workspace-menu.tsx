import { CheckIcon, ChevronDownIcon } from '@/components/ui/icons';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { cn } from '@/lib/utils';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SignalIcon, type SignalIconName } from './signal-icons';

export function WorkspaceMenu<T extends string>({
  label,
  icon,
  value,
  options,
  onChange,
  className,
  triggerLabel,
  signalIcon,
}: {
  label: string;
  icon: ReactNode;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; count?: number }>;
  onChange: (value: T) => void;
  className?: string;
  triggerLabel?: string;
  signalIcon?: SignalIconName;
}) {
  const studio = useStudioDesign();
  const signal = useSignalDesign();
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

  if (signal) {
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

  return (
    <div ref={rootRef} className={cn('ui2-menu relative', className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${current?.label ?? ''}`}
        title={`${label}: ${current?.label ?? ''}`}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'ui2-menu-trigger inline-flex h-9 items-center gap-1.5 border border-zinc-200/80 bg-white px-3 text-sm text-zinc-700 shadow-sm transition hover:border-zinc-300 hover:text-zinc-900',
          studio ? 'rounded-full' : 'rounded-xl',
          open && (studio ? 'border-[#d8d2ff] text-[#5b21b6]' : 'border-zinc-300 text-zinc-900'),
        )}
      >
        <span className="text-zinc-400">{icon}</span>
        <span className="max-w-40 truncate">{triggerLabel ?? current?.label ?? label}</span>
        <ChevronDownIcon
          className={cn('h-3.5 w-3.5 text-zinc-400 transition-transform', open && 'rotate-180')}
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label={label}
          className="ui2-menu-panel absolute right-0 top-full z-50 mt-2 min-w-48 rounded-xl border border-zinc-200 bg-white p-1 shadow-xl"
        >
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
                className={cn(
                  'ui2-menu-item flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                  active
                    ? studio
                      ? 'bg-[#f1edff] font-medium text-[#5b21b6]'
                      : 'bg-zinc-100 font-medium text-zinc-900'
                    : 'text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900',
                )}
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                  {active ? <CheckIcon className="h-3.5 w-3.5" /> : null}
                </span>
                <span className="truncate">{option.label}</span>
                {option.count != null ? (
                  <span className="ml-auto text-xs text-zinc-400">{option.count}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
