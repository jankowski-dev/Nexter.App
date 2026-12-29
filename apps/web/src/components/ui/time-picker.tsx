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
import { resolveFloatingPosition } from './select-menu';
import './time-picker.css';

export interface TimePickerProps {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}

const TIME_VALUE_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MIN_WIDTH = 132;

function formatSlot(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Half-hour slots (or a custom step) from 00:00; a non-standard current value is inserted and sorted. */
export function buildTimeSlots(value = '', stepMinutes = 30): string[] {
  const step = Number.isFinite(stepMinutes) && stepMinutes > 0 ? Math.floor(stepMinutes) : 30;
  const slots: string[] = [];
  for (let minutes = 0; minutes < 24 * 60; minutes += step) {
    slots.push(formatSlot(minutes));
  }
  const current = value.trim();
  if (TIME_VALUE_RE.test(current) && !slots.includes(current)) {
    slots.push(current);
    slots.sort();
  }
  return slots;
}

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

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

export function TimePicker({
  value,
  onChange,
  ariaLabel,
  disabled = false,
  className,
}: TimePickerProps) {
  const generatedId = useId();
  const baseId = `nx-time-${generatedId}`;
  const listboxId = `${baseId}-listbox`;
  const optionId = (index: number) => `${baseId}-option-${index}`;
  const slots = buildTimeSlots(value);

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
    const selectedIndex = slots.indexOf(value);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setPosition(null);
    setOpen(true);
  }, [disabled, slots, value]);

  const choose = useCallback(
    (slot: string) => {
      onChange(slot);
      closeMenu(true);
    },
    [closeMenu, onChange],
  );

  useIsomorphicLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(
      Math.max(rect.width, MIN_WIDTH),
      Math.max(0, window.innerWidth - 16),
    );
    menu.style.width = `${width}px`;
    const menuRect = menu.getBoundingClientRect();
    const next = resolveFloatingPosition({
      trigger: { left: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width },
      menu: { width, height: menuRect.height },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      minWidth: MIN_WIDTH,
    });
    setPosition({
      left: Math.round(next.left),
      top: Math.round(next.top),
      width: Math.round(next.width),
      placement: next.placement,
    });
  }, [open, slots.length]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const option = menuRef.current?.querySelector<HTMLElement>(
      `[data-slot-index="${activeIndex}"]`,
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
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((current) => {
        const base = current >= 0 ? current : 0;
        return (base + direction + slots.length) % slots.length;
      });
      return;
    }
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      if (open) {
        const slot = slots[activeIndex];
        if (slot) choose(slot);
        return;
      }
      openMenu();
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      if (!open) return;
      event.preventDefault();
      setActiveIndex(event.key === 'Home' ? 0 : slots.length - 1);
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

  const displayValue = TIME_VALUE_RE.test(value) ? value : '--:--';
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
    <div className={cn('nx-time-picker', className)} data-open={open ? 'true' : undefined}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        className="nx-time-picker-trigger"
        onClick={() => {
          if (disabled) return;
          if (open) closeMenu(false);
          else openMenu();
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="nx-time-picker-ico" aria-hidden="true">
          <ClockIcon />
        </span>
        <span className="nx-time-picker-value">{displayValue}</span>
        <span className="nx-time-picker-chev" aria-hidden="true">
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
                'nx-time-picker-popover',
                position?.placement === 'above' && 'is-above',
              )}
              style={popoverStyle}
              onMouseDown={(event) => event.preventDefault()}
            >
              {slots.map((slot, index) => {
                const selected = slot === value;
                return (
                  <div
                    key={slot}
                    id={optionId(index)}
                    role="option"
                    aria-selected={selected}
                    data-slot-index={index}
                    className={cn(
                      'nx-time-picker-option',
                      selected && 'is-selected',
                      index === activeIndex && 'is-active',
                    )}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(slot)}
                  >
                    <span className="nx-time-picker-option-label">{slot}</span>
                    {selected ? (
                      <span className="nx-time-picker-check" aria-hidden="true">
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
