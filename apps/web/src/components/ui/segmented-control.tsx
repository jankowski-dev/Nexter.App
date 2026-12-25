import { cn } from '@/lib/utils';
import { useStudioDesign } from '@/lib/design';
import type { ReactNode } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  title?: string;
  testId?: string;
  /** Optional active-state emphasis; `danger` marks a destructive/negative choice. */
  tone?: 'danger';
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  role = 'group',
  size = 'md',
  stretch = false,
  tone = 'emerald',
  variant = 'default',
  className,
  buttonClassName,
}: {
  value: T;
  options: ReadonlyArray<SegmentedOption<T>>;
  onChange: (value: T) => void;
  ariaLabel: string;
  role?: 'group' | 'tablist';
  size?: 'sm' | 'md';
  stretch?: boolean;
  tone?: 'emerald' | 'amber' | 'sky' | 'rose';
  variant?: 'default' | 'underline' | 'studio';
  className?: string;
  buttonClassName?: string;
}) {
  const tabs = role === 'tablist';
  const studio = useStudioDesign();
  const resolvedVariant = studio && variant === 'default' ? 'studio' : variant;
  const activeTone = {
    emerald: 'bg-emerald-50 font-medium text-emerald-800 ring-1 ring-emerald-200',
    amber: 'bg-amber-100 font-medium text-amber-950 ring-1 ring-amber-300',
    sky: 'bg-sky-50 font-medium text-sky-700 ring-1 ring-sky-200',
    rose: 'bg-rose-50 font-medium text-rose-700 ring-1 ring-rose-200',
  }[tone];
  const containerTone = {
    default: 'rounded-xl border border-zinc-200 bg-zinc-50 p-1',
    underline: 'gap-6 border-b border-zinc-200/70 p-0',
    studio: 'rounded-full border border-zinc-200/70 bg-white p-1 shadow-sm',
  }[resolvedVariant];
  const buttonSize =
    resolvedVariant === 'underline'
      ? 'rounded-none px-0 py-2 text-[15px]'
      : size === 'sm'
        ? 'px-2.5 py-1 text-xs'
        : 'px-3 py-1.5 text-[15px]';
  const buttonShape =
    resolvedVariant === 'underline'
      ? 'rounded-none'
      : resolvedVariant === 'studio'
        ? 'rounded-full'
        : 'rounded-lg';
  const activeClass =
    resolvedVariant === 'underline'
      ? '-mb-px border-b-2 border-[var(--accent)] font-medium text-zinc-900'
      : resolvedVariant === 'studio'
        ? tone === 'rose'
          ? 'bg-negative-soft font-medium text-negative'
          : 'bg-[#f1edff] font-medium text-[#5b21b6] ring-1 ring-[#ddd3ff]'
        : activeTone;
  const inactiveClass =
    resolvedVariant === 'underline'
      ? '-mb-px border-b-2 border-transparent text-zinc-500 hover:text-zinc-900'
      : resolvedVariant === 'studio'
        ? 'text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900'
        : 'text-zinc-500 hover:bg-white hover:text-zinc-900';

  return (
    <div
      role={role}
      aria-label={ariaLabel}
      className={cn('ui-segmented flex flex-wrap gap-1', containerTone, className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            data-testid={option.testId}
            data-tone={option.tone}
            role={tabs ? 'tab' : undefined}
            aria-selected={tabs ? active : undefined}
            aria-pressed={tabs ? undefined : active}
            disabled={option.disabled}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={cn(
              'ui-segmented-option transition-colors',
              buttonShape,
              buttonSize,
              active
                ? option.tone === 'danger' && resolvedVariant === 'default'
                  ? 'bg-rose-50 font-medium text-rose-700 ring-1 ring-rose-200'
                  : activeClass
                : inactiveClass,
              stretch && 'flex-1',
              option.disabled && 'cursor-not-allowed opacity-50',
              buttonClassName,
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
