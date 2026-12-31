import { cn } from '@/lib/utils';
import type { RefObject } from 'react';
import { BackspaceIcon } from './feather-controls';
import { FEATHER_CODE_LENGTH } from './feather-model';

export interface FeatherPinCapsuleProps {
  inputId: string;
  value: string;
  error?: string;
  busy?: boolean;
  shake?: boolean;
  disabled?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
  onComplete: (value: string) => void;
}

export function FeatherPinCapsule({
  inputId,
  value,
  error,
  busy = false,
  shake = false,
  disabled = false,
  inputRef,
  onChange,
  onComplete,
}: FeatherPinCapsuleProps) {
  const hasError = Boolean(error);

  return (
    <div
      className={cn(
        'sl-auth-pin',
        hasError && 'is-error',
        busy && 'is-busy',
        shake && 'is-shake',
      )}
    >
      <label className="sr-only" htmlFor={inputId}>
        Код блокировки
      </label>
      {Array.from({ length: FEATHER_CODE_LENGTH }, (_, index) => (
        <span
          key={index}
          className={cn('sl-auth-pin-dot', index < value.length && 'is-filled')}
          aria-hidden="true"
        />
      ))}
      <input
        ref={inputRef}
        id={inputId}
        className="sl-auth-pin-native"
        type="password"
        inputMode="numeric"
        pattern="[0-9]{6}"
        maxLength={FEATHER_CODE_LENGTH}
        autoComplete="off"
        autoFocus
        disabled={disabled || busy}
        value={value}
        aria-invalid={hasError ? 'true' : 'false'}
        aria-describedby={hasError ? `${inputId}-error` : undefined}
        onChange={(event) => {
          const next = event.target.value.replace(/\D/g, '').slice(0, FEATHER_CODE_LENGTH);
          onChange(next);
          if (next.length === FEATHER_CODE_LENGTH) onComplete(next);
        }}
      />
    </div>
  );
}

export interface FeatherKeypadProps {
  disabled?: boolean;
  onDigit: (digit: string) => void;
  onBackspace: () => void;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function FeatherKeypad({ disabled = false, onDigit, onBackspace }: FeatherKeypadProps) {
  return (
    <div className="sl-auth-keypad" role="group" aria-label="Цифровая клавиатура">
      {KEYPAD_DIGITS.map((digit) => (
        <button
          key={digit}
          type="button"
          className="sl-auth-key"
          disabled={disabled}
          onClick={() => onDigit(digit)}
        >
          {digit}
        </button>
      ))}
      <span className="sl-auth-keypad-spacer" aria-hidden="true" />
      <button
        type="button"
        className="sl-auth-key"
        disabled={disabled}
        onClick={() => onDigit('0')}
      >
        0
      </button>
      <button
        type="button"
        className="sl-auth-key sl-auth-key--back"
        disabled={disabled}
        onClick={onBackspace}
        aria-label="Удалить цифру"
      >
        <BackspaceIcon />
      </button>
    </div>
  );
}
