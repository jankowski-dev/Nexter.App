import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

export interface TabOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  testId?: string;
  /** Optional hover/focus prefetch hook (route chunks or page data). */
  onIntent?: () => void;
}

/**
 * Underline navigation tabs for switching page sections (Overview / Journal / ...).
 * Mode switches inside cards/toolbars use SegmentedControl instead.
 */
export function Tabs<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  className,
}: {
  value: T;
  options: ReadonlyArray<TabOption<T>>;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={cn('ui-tabs flex flex-wrap', className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={option.testId}
            disabled={option.disabled}
            onPointerEnter={option.onIntent}
            onFocus={option.onIntent}
            onClick={() => onChange(option.value)}
            className={cn('ui-tab', active && 'ui-tab--active')}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
