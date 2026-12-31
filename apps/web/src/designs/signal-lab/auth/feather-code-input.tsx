import { cn } from '@/lib/utils';
import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import {
  FEATHER_CODE_LENGTH,
  applyCodeCellInput,
  codeCellsFromValue,
  codeFromCells,
  normalizeCodeDigits,
} from './feather-model';

export interface FeatherCodeInputProps {
  legend: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  success?: boolean;
  disabled?: boolean;
  errorId?: string;
  autoFocus?: boolean;
  focusKey?: number;
}

export function FeatherCodeInput({
  legend,
  value,
  onChange,
  invalid = false,
  success = false,
  disabled = false,
  errorId,
  autoFocus = false,
  focusKey,
}: FeatherCodeInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const cells = codeCellsFromValue(value);

  function focusCell(index: number) {
    const bounded = Math.max(0, Math.min(FEATHER_CODE_LENGTH - 1, index));
    const input = refs.current[bounded];
    if (!input) return;
    input.focus();
    input.select();
  }

  useEffect(() => {
    if (focusKey === undefined) return;
    const current = codeCellsFromValue(value);
    const firstEmpty = current.findIndex((cell) => cell === '');
    focusCell(firstEmpty === -1 ? FEATHER_CODE_LENGTH - 1 : firstEmpty);
  }, [focusKey]);

  function handleChange(index: number, raw: string) {
    if (disabled) return;
    const position = Math.min(index, value.length);
    const nextCells = applyCodeCellInput(cells, position, raw);
    onChange(codeFromCells(nextCells));
    if (normalizeCodeDigits(raw).length > 0 && position < FEATHER_CODE_LENGTH - 1) {
      focusCell(position + 1);
    }
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (/^\d$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (index >= value.length) return;
      event.preventDefault();
      if (disabled) return;
      const position = Math.min(index, value.length);
      onChange(codeFromCells(applyCodeCellInput(cells, position, event.key)));
      if (position < FEATHER_CODE_LENGTH - 1) focusCell(position + 1);
      return;
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (disabled) return;
      const position = Math.min(index, value.length);
      if (position < value.length) {
        onChange(codeFromCells(applyCodeCellInput(cells, position, '')));
        focusCell(position);
      } else if (position > 0) {
        onChange(codeFromCells(applyCodeCellInput(cells, position - 1, '')));
        focusCell(position - 1);
      }
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusCell(index - 1);
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusCell(index + 1);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    if (disabled) return;
    const digits = normalizeCodeDigits(event.clipboardData.getData('text'));
    if (digits.length === 0) return;
    event.preventDefault();
    onChange(digits);
    focusCell(Math.min(digits.length, FEATHER_CODE_LENGTH - 1));
  }

  return (
    <fieldset className={cn('sl-auth-code', invalid && 'is-invalid', success && 'is-success')}>
      <legend className="sr-only">{legend}</legend>
      {cells.map((cell, index) => (
        <input
          key={index}
          ref={(element) => {
            refs.current[index] = element;
          }}
          className="sl-auth-cell"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={1}
          value={cell}
          disabled={disabled}
          autoFocus={autoFocus && index === 0}
          aria-label={`Цифра ${index + 1} из 6`}
          aria-invalid={invalid ? 'true' : 'false'}
          aria-describedby={errorId}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.currentTarget.select()}
        />
      ))}
    </fieldset>
  );
}
