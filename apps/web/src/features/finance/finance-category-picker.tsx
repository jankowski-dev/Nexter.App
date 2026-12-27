import { filterBySearch } from '@/lib/search';
import { cn } from '@/lib/utils';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type { FinanceCategory } from '@nexter/contracts';
import { categoryColorClass } from './category-colors';

export function filterFinanceCategories(
  categories: readonly FinanceCategory[],
  query: string,
): FinanceCategory[] {
  return filterBySearch(categories, query, (category) => [category.name]);
}

type PickerOption = {
  id: string;
  name: string;
  color: string | null;
};

export function FinanceCategoryPicker({
  categories,
  value,
  onChange,
}: {
  categories: readonly FinanceCategory[];
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();
  const selected = categories.find((category) => category.id === value) ?? null;
  const filtered = filterFinanceCategories(categories, query);
  const showUncategorized =
    !query.trim() ||
    filterBySearch([{ name: 'Без категории' }], query, (item) => [item.name]).length > 0;
  const options: PickerOption[] = [
    ...(showUncategorized ? [{ id: '', name: 'Без категории', color: null }] : []),
    ...filtered.map((category) => ({
      id: category.id,
      name: category.name,
      color: category.color,
    })),
  ];

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }

    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  function choose(next: string) {
    onChange(next);
    setQuery('');
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) => Math.min(options.length - 1, current + 1));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => Math.max(0, current - 1));
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(Math.max(0, options.length - 1));
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const option = options[activeIndex];
      if (option) choose(option.id);
    }
  }

  return (
    <div ref={rootRef} className="fin-picker">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Категория: ${selected?.name ?? 'Без категории'}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => setOpen((current) => !current)}
        className="fin-picker-trigger"
      >
        <span className="fin-picker-value">
          {selected ? (
            <span
              className={cn(
                'fin-dot',
                categoryColorClass[selected.color ?? 'default'] ?? categoryColorClass.default,
              )}
            />
          ) : (
            <span className="fin-dot fin-dot--muted" />
          )}
          <span className="fin-picker-label">{selected?.name ?? 'Без категории'}</span>
        </span>
        <span className="fin-picker-chevron" aria-hidden="true">
          ▾
        </span>
      </button>

      {open ? (
        <div className="fin-picker-menu">
          <div className="fin-picker-search">
            <input
              autoFocus
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={onSearchKeyDown}
              placeholder="Поиск категории"
              aria-label="Поиск категории"
              role="combobox"
              aria-expanded
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={
                options[activeIndex] ? `${listboxId}-option-${activeIndex}` : undefined
              }
            />
          </div>
          <div role="listbox" id={listboxId} aria-label="Категории" className="fin-picker-list">
            {options.map((option, index) => {
              const isSelected = value === option.id;
              const isActive = activeIndex === index;
              return (
                <button
                  key={option.id || 'uncategorized'}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  id={`${listboxId}-option-${index}`}
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(option.id)}
                  className={cn(
                    'fin-picker-option',
                    isSelected && 'is-selected',
                    isActive && 'is-active',
                  )}
                >
                  <span
                    className={cn(
                      'fin-dot',
                      option.color
                        ? (categoryColorClass[option.color] ?? categoryColorClass.default)
                        : 'fin-dot--muted',
                    )}
                  />
                  <span className="fin-picker-option-name">{option.name}</span>
                  {isSelected ? <span className="fin-picker-check">✓</span> : null}
                </button>
              );
            })}
            {options.length === 0 ? <p className="fin-picker-empty">Ничего не найдено</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
