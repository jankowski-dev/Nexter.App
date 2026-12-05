import { cn } from '@/lib/utils';
import { useEffect, useRef, useState, type ReactNode } from 'react';

export type ChainCode = 'bsc' | 'ethereum';

export function BnbIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="h-4 w-4">
      <path d="m16 4 4.4 4.4L16 12.8l-4.4-4.4Z" fill="#F3BA2F" />
      <path d="m7.2 12.8 4.4 4.4-4.4 4.4L2.8 17.2Z" fill="#F3BA2F" />
      <path d="m24.8 12.8 4.4 4.4-4.4 4.4-4.4-4.4Z" fill="#F3BA2F" />
      <path d="m16 15.6 4.4 4.4-4.4 4.4-4.4-4.4Z" fill="#F3BA2F" />
      <path d="m16 27.2 4.4-4.4L16 25l-4.4-2.2Z" fill="#F3BA2F" opacity=".65" />
    </svg>
  );
}

export function EthIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="h-4 w-4">
      <path d="M16 3.5 24 16l-8 4.7L8 16Z" fill="#627EEA" />
      <path d="M16 21.9 24 17.2 16 29l-8-11.8Z" fill="#8A9DF1" />
    </svg>
  );
}

const chains: ReadonlyArray<{
  value: ChainCode;
  label: string;
  shortLabel: string;
  icon: ReactNode;
}> = [
  { value: 'bsc', label: 'BNB Smart Chain', shortLabel: 'BNB', icon: <BnbIcon /> },
  { value: 'ethereum', label: 'Ethereum', shortLabel: 'ETH', icon: <EthIcon /> },
];

export function ChainToggle({
  value,
  onChange,
  ariaLabel = 'Сеть кошелька',
  className,
  labelClassName = 'hidden md:inline',
  iconOnly = false,
}: {
  value: ChainCode;
  onChange: (chain: ChainCode) => void;
  ariaLabel?: string;
  className?: string;
  labelClassName?: string;
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const active = chains.find((chain) => chain.value === value) ?? chains[0]!;

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent): void {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${ariaLabel}: ${active.label}`}
        title={active.label}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          'flex items-center rounded-lg border border-zinc-200 bg-white text-xs font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50',
          iconOnly ? 'h-7 w-7 justify-center px-0' : 'h-8 gap-1.5 px-2',
          className,
        )}
      >
        <span className="flex h-5 w-5 items-center justify-center">{active.icon}</span>
        {iconOnly ? null : <span className={labelClassName}>{active.shortLabel}</span>}
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute right-0 top-full z-50 mt-2 w-48 rounded-xl border border-zinc-200 bg-white p-1 shadow-xl"
        >
          {chains.map((chain) => {
            const selected = chain.value === value;
            return (
              <button
                key={chain.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(chain.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                  selected
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900',
                )}
              >
                <span className="flex h-6 w-6 items-center justify-center">{chain.icon}</span>
                <span className="flex-1">{chain.label}</span>
                {selected ? <span className="text-emerald-600">✓</span> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
