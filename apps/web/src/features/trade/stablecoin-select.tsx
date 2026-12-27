import { TokenIcon } from '@/components/token-icon';
import { OmIcon } from '@/components/ui/om-icons';
import { formatTokenAmount } from '@/lib/format';
import type { SwapToken } from '@nexter/contracts';
import { useEffect, useRef, useState } from 'react';

function balanceLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return formatTokenAmount(value, 4);
}

export interface TradeCurrencyOption {
  symbol: string;
  name: string;
  logoUrl?: string | null;
  balance?: string | null;
}

export function TradeCurrencySelect({
  options,
  value,
  onChange,
  disabled = false,
  testId = 'trade-source-select',
  ariaLabel = 'Выбор валюты',
  showBalance = true,
}: {
  options: TradeCurrencyOption[];
  value: string;
  onChange: (symbol: string) => void;
  disabled?: boolean;
  testId?: string;
  ariaLabel?: string;
  showBalance?: boolean;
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
    <div ref={rootRef} className="om-currency-root">
      <button
        type="button"
        data-testid={testId}
        className="om-currency-pill"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={
          selected && selected.balance !== undefined
            ? `${ariaLabel}: ${selected.symbol}, баланс ${balanceLabel(selected.balance)}`
            : `${ariaLabel}: ${selected?.symbol ?? '—'}`
        }
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        {selected ? (
          <TokenIcon
            logoUrl={selected.logoUrl ?? null}
            symbol={selected.symbol}
            className="om-token om-token-sm text-[8px]"
          />
        ) : null}
        <span className="om-currency-symbol">{selected?.symbol ?? '—'}</span>
        {showBalance && selected?.balance !== undefined ? (
          <span className="om-currency-balance">{balanceLabel(selected.balance)}</span>
        ) : null}
        <OmIcon name="chevron-down" className="om-currency-chevron" />
      </button>

      {open ? (
        <div className="om-currency-menu" role="listbox" aria-label={ariaLabel}>
          {options.map((option) => {
            const active = option.symbol === selected?.symbol;
            return (
              <button
                key={option.symbol}
                type="button"
                role="option"
                aria-selected={active}
                className={`om-currency-option ${active ? 'is-active' : ''}`}
                onClick={() => {
                  onChange(option.symbol);
                  setOpen(false);
                }}
              >
                <span className="om-currency-option-main">
                  <TokenIcon
                    logoUrl={option.logoUrl ?? null}
                    symbol={option.symbol}
                    className="om-token om-token-md text-[10px]"
                  />
                  <span className="om-currency-option-text">
                    <span className="om-currency-option-symbol">{option.symbol}</span>
                    <span className="om-currency-option-name">{option.name}</span>
                  </span>
                </span>
                {option.balance !== undefined ? (
                  <span className="om-currency-option-balance">
                    <span>{balanceLabel(option.balance)}</span>
                    <small>на кошельке</small>
                  </span>
                ) : null}
                {active ? <OmIcon name="check" className="om-currency-option-check" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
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
  return (
    <TradeCurrencySelect
      options={options.map((option) => ({
        symbol: option.symbol,
        name: option.name,
        logoUrl: null,
        balance: balances.get(option.symbol) ?? null,
      }))}
      value={value}
      onChange={onChange}
      disabled={disabled}
      testId="stablecoin-select-trigger"
    />
  );
}
