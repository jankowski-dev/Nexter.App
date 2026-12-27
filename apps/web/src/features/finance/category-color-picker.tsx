import { cn } from '@/lib/utils';
import { useState } from 'react';
import {
  categoryColorHex,
  categoryColorLabel,
  categoryColorOptions,
  type CategoryColorOption,
} from './category-colors';

function selectedOption(value: string): CategoryColorOption {
  return (
    categoryColorOptions.find((option) => option.value === value) ??
    categoryColorOptions[categoryColorOptions.length - 1]!
  );
}

export function CategoryColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = selectedOption(value);

  return (
    <div
      className="fin-field fin-color-picker"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <span className="fin-field-label">Цвет</span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Цвет категории: ${categoryColorLabel(value)}`}
        onClick={() => setOpen((current) => !current)}
        className="fin-select-trigger"
      >
        <span className="fin-picker-value">
          <span
            className="fin-swatch-dot"
            style={{ background: categoryColorHex[value] ?? categoryColorHex.default }}
          />
          {selected.label}
        </span>
        <span className="fin-picker-chevron" aria-hidden="true">
          ▾
        </span>
      </button>

      {open ? (
        <div role="listbox" aria-label="Цвета категорий" className="fin-color-menu">
          {categoryColorOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === selected.value}
              aria-label={option.label}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
              className={cn('fin-color-option', option.value === selected.value && 'is-selected')}
            >
              <span
                className="fin-color-swatch"
                style={{ background: categoryColorHex[option.value] ?? categoryColorHex.default }}
              />
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
