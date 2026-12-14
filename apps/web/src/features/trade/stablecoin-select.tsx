import { TokenIcon } from '@/components/token-icon';
import { formatTokenAmount } from '@/lib/format';
import type { SwapToken } from '@nexter/contracts';
import { useEffect, useRef, useState } from 'react';

function balanceLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return formatTokenAmount(value, 4);
}

export function StablecoinSelect({
  options,
  value,
  onChange,
  balances,
  disabled = false,
}: {
  options: SwapToken[];
  value: string;
  onChange: (symbol: string) => void;
  balances: Map<string, string | null>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((item) => item.symbol === value) ?? options[0];

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="stablecoin-select-trigger"
        className="flex h-9 items-center gap-1.5 rounded-full bg-zinc-100/80 px-2.5 text-left text-xs text-zinc-900 outline-none transition hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-50"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Стейблкоин: ${selected?.symbol ?? '—'}, баланс ${balanceLabel(
          balances.get(selected?.symbol ?? ''),
        )}`}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        {selected ? (
          <TokenIcon logoUrl={null} symbol={selected.symbol} className="h-5 w-5 text-[8px]" />
        ) : null}
        <span className="font-semibold">{selected?.symbol ?? '—'}</span>
        <span className="font-mono text-[11px] tabular-nums text-zinc-500">
          {balanceLabel(balances.get(selected?.symbol ?? ''))}
        </span>
        <span aria-hidden="true" className="text-[10px] text-zinc-400">
          ▾
        </span>
      </button>

      {open ? (
        <div
          className="absolute right-0 top-full z-30 mt-1 w-64 overflow-hidden rounded-xl border border-zinc-200 bg-white p-1 shadow-xl"
          role="listbox"
          aria-label="Выбор стейблкоина"
        >
          {options.map((option) => {
            const active = option.symbol === selected?.symbol;
            return (
              <button
                key={option.symbol}
                type="button"
                role="option"
                aria-selected={active}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition ${
                  active ? 'bg-emerald-50 text-emerald-900' : 'text-zinc-800 hover:bg-zinc-50'
                }`}
                onClick={() => {
                  onChange(option.symbol);
                  setOpen(false);
                }}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <TokenIcon
                    logoUrl={null}
                    symbol={option.symbol}
                    className="h-7 w-7 text-[10px]"
                  />
                  <span className="min-w-0">
                    <span className="block font-medium">{option.symbol}</span>
                    <span className="block truncate text-[11px] text-zinc-500">{option.name}</span>
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-mono text-xs text-zinc-800">
                    {balanceLabel(balances.get(option.symbol))}
                  </span>
                  <span className="block text-[10px] text-zinc-500">на кошельке</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
