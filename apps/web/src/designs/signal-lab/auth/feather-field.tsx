import { cn } from '@/lib/utils';
import { useState, type InputHTMLAttributes, type ReactNode, type RefObject } from 'react';
import { EyeIcon, EyeOffIcon } from './feather-controls';

type FeatherInputMode = InputHTMLAttributes<HTMLInputElement>['inputMode'];

export interface FeatherFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'email' | 'password';
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  inputMode?: FeatherInputMode;
  maxLength?: number;
  minLength?: number;
  autoComplete?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  name?: string;
  required?: boolean;
  inputClassName?: string;
  trailing?: ReactNode;
}

export function FeatherField({
  id,
  label,
  value,
  onChange,
  type = 'text',
  error,
  disabled = false,
  autoFocus = false,
  inputMode,
  maxLength,
  minLength,
  autoComplete = 'off',
  inputRef,
  name,
  required,
  inputClassName,
  trailing,
}: FeatherFieldProps) {
  const invalid = error !== undefined;

  return (
    <div className={cn('sl-auth-field', value.length > 0 && 'has-value', invalid && 'is-invalid')}>
      <input
        id={id}
        ref={inputRef}
        name={name}
        className={cn('sl-auth-input', inputClassName)}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder=" "
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        disabled={disabled}
        inputMode={inputMode}
        maxLength={maxLength}
        minLength={minLength}
        required={required}
        aria-invalid={invalid ? 'true' : 'false'}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <label className="sl-auth-label" htmlFor={id}>
        {label}
      </label>
      {trailing}
      {error ? (
        <p className="sl-auth-field-error" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export interface FeatherPasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  autoComplete?: string;
}

export function FeatherPasswordField({
  id,
  label,
  value,
  onChange,
  error,
  disabled = false,
  autoFocus = false,
  autoComplete = 'off',
}: FeatherPasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <FeatherField
      id={id}
      label={label}
      value={value}
      onChange={onChange}
      type={visible ? 'text' : 'password'}
      error={error}
      disabled={disabled}
      autoFocus={autoFocus}
      autoComplete={autoComplete}
      inputClassName="sl-auth-input--pw"
      trailing={
        <button
          type="button"
          className="sl-auth-eye"
          aria-pressed={visible}
          aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
          disabled={disabled}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      }
    />
  );
}
