import { cn } from '@/lib/utils';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import './select-menu.css';

export interface SelectMenuOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectMenuProps {
  value: string;
  options: ReadonlyArray<SelectMenuOption>;
  onChange: (value: string) => void;
  ariaLabel: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
}

export interface FloatingPositionInput {
  trigger: { left: number; top: number; bottom: number; width: number };
  menu: { width: number; height: number };
  viewport: { width: number; height: number };
  minWidth?: number;
  gap?: number;
  margin?: number;
}

export interface FloatingPosition {
  left: number;
  top: number;
  width: number;
  placement: 'below' | 'above';
}

const DEFAULT_MIN_WIDTH = 200;
const DEFAULT_GAP = 6;
const DEFAULT_MARGIN = 8;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Pure viewport-aware placement for portal popovers (flip above when there is no room below). */
export function resolveFloatingPosition(input: FloatingPositionInput): FloatingPosition {
  const gap = input.gap ?? DEFAULT_GAP;
  const margin = input.margin ?? DEFAULT_MARGIN;
  const minWidth = input.minWidth ?? DEFAULT_MIN_WIDTH;
  const maxWidth = Math.max(0, input.viewport.width - margin * 2);
  const width = Math.min(Math.max(input.trigger.width, minWidth), maxWidth);
  const left = clamp(
    input.trigger.left,
    margin,
    Math.max(margin, input.viewport.width - width - margin),
  );

  const belowTop = input.trigger.bottom + gap;
  const maxBottom = input.viewport.height - margin;
  let top = belowTop;
  let placement: 'below' | 'above' = 'below';

  if (belowTop + input.menu.height > maxBottom) {
    const aboveTop = input.trigger.top - input.menu.height - gap;
    if (aboveTop >= margin) {
      top = aboveTop;
      placement = 'above';
    } else {
      top = Math.max(margin, maxBottom - input.menu.height);
    }
  }

  return { left, top, width, placement };
}

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="m6 9.5 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function nextEnabledIndex(
  options: ReadonlyArray<SelectMenuOption>,
  from: number,
  direction: 1 | -1,
): number {
  if (options.length === 0) return -1;
  let index = from;
  for (let step = 0; step < options.length; step += 1) {
    index = (index + direction + options.length) % options.length;
    if (!options[index]?.disabled) return index;
  }
  return -1;
}

function firstEnabledIndex(options: ReadonlyArray<SelectMenuOption>, fromEnd = false): number {
  if (fromEnd) {
    for (let index = options.length - 1; index >= 0; index -= 1) {
      if (!options[index]?.disabled) return index;
    }
    return -1;
  }
  for (let index = 0; index < options.length; index += 1) {
    if (!options[index]?.disabled) return index;
  }
  return -1;
}

export function SelectMenu({
  value,
  options,
  onChange,
  ariaLabel,
  disabled = false,
  placeholder,
  className,
  id,
}: SelectMenuProps) {
  const generatedId = useId();
  const baseId = id ?? `nx-select-${generatedId}`;
  const listboxId = `${baseId}-listbox`;
  const optionId = (index: number) => `${baseId}-option-${index}`;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<{
    left: number;
    top: number;
    width: number;
    placement: 'below' | 'above';
  } | null>(null);

  const closeMenu = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    setPosition(null);
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);

  const openMenu = useCallback(() => {
    if (disabled) return;
    if (!options.some((option) => !option.disabled)) return;
    const selectedIndex = options.findIndex((option) => option.value === value && !option.disabled);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : firstEnabledIndex(options));
    setPosition(null);
    setOpen(true);
  }, [disabled, options, value]);

  const choose = useCallback(
    (option: SelectMenuOption) => {
      if (option.disabled) return;
      onChange(option.value);
      closeMenu(true);
    },
    [closeMenu, onChange],
  );

  const moveActive = useCallback(
    (direction: 1 | -1) => {
      setActiveIndex((current) => {
        const base = current >= 0 ? current : direction === 1 ? options.length - 1 : 0;
        const next = nextEnabledIndex(options, base, direction);
        return next >= 0 ? next : current;
      });
    },
    [options],
  );

  useIsomorphicLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(
      Math.max(rect.width, DEFAULT_MIN_WIDTH),
      Math.max(0, window.innerWidth - DEFAULT_MARGIN * 2),
    );
    menu.style.width = `${width}px`;
    const menuRect = menu.getBoundingClientRect();
    const next = resolveFloatingPosition({
      trigger: { left: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width },
      menu: { width, height: menuRect.height },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    });
    setPosition({
      left: Math.round(next.left),
      top: Math.round(next.top),
      width: Math.round(next.width),
      placement: next.placement,
    });
  }, [open, options.length]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const option = menuRef.current?.querySelector<HTMLElement>(
      `[data-option-index="${activeIndex}"]`,
    );
    option?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, open, position]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: Event): void {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      closeMenu(false);
    }

    function onKeyDown(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return;
      if (triggerRef.current?.contains(event.target as Node)) return;
      event.preventDefault();
      closeMenu(true);
    }

    function onResize(): void {
      closeMenu(false);
    }

    function onScroll(event: Event): void {
      const target = event.target as Node | null;
      if (
        target &&
        menuRef.current &&
        (target === menuRef.current || menuRef.current.contains(target))
      ) {
        return;
      }
      closeMenu(false);
    }

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [closeMenu, open]);

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>): void {
    if (disabled) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      moveActive(event.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      if (open) {
        const active = activeIndex >= 0 ? options[activeIndex] : undefined;
        if (active) choose(active);
        return;
      }
      openMenu();
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      if (!open) return;
      event.preventDefault();
      const next = firstEnabledIndex(options, event.key === 'End');
      if (next >= 0) setActiveIndex(next);
      return;
    }
    if (event.key === 'Escape') {
      if (!open) return;
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
      return;
    }
    if (event.key === 'Tab') {
      if (open) closeMenu(false);
    }
  }

  const selected = options.find((option) => option.value === value);
  const hasValue = value !== '';
  const display = selected?.label ?? (hasValue ? value : (placeholder ?? ''));
  const isPlaceholder = !selected && !hasValue;

  const popoverStyle: CSSProperties = position
    ? {
        position: 'fixed',
        left: position.left,
        top: position.top,
        width: position.width,
        visibility: 'visible',
      }
    : { position: 'fixed', left: 0, top: 0, visibility: 'hidden' };

  return (
    <div className={cn('nx-select-menu', className)} data-open={open ? 'true' : undefined}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        className="nx-select-menu-trigger"
        onClick={() => {
          if (disabled) return;
          if (open) closeMenu(false);
          else openMenu();
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className={cn('nx-select-menu-value', isPlaceholder && 'is-placeholder')}>
          {display}
        </span>
        <span className="nx-select-menu-chev" aria-hidden="true">
          <ChevronIcon />
        </span>
      </button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              className={cn(
                'nx-select-menu-popover',
                position?.placement === 'above' && 'is-above',
              )}
              style={popoverStyle}
              onMouseDown={(event) => event.preventDefault()}
            >
              {options.map((option, index) => {
                const isSelected = option.value === value;
                const isActive = index === activeIndex;
                return (
                  <div
                    key={option.value}
                    id={optionId(index)}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={option.disabled || undefined}
                    data-option-index={index}
                    className={cn(
                      'nx-select-menu-option',
                      isSelected && 'is-selected',
                      isActive && 'is-active',
                      option.disabled && 'is-disabled',
                    )}
                    onMouseEnter={() => {
                      if (!option.disabled) setActiveIndex(index);
                    }}
                    onClick={() => choose(option)}
                  >
                    <span className="nx-select-menu-option-label">{option.label}</span>
                    {isSelected ? (
                      <span className="nx-select-menu-check" aria-hidden="true">
                        <CheckIcon />
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
