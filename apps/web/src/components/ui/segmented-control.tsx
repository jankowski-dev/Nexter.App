import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  title?: string;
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
  tone?: 'emerald' | 'amber' | 'sky';
  className?: string;
  buttonClassName?: string;
}) {
  const tabs = role === 'tablist';
  const activeTone = {
    emerald: 'bg-emerald-50 font-medium text-emerald-800 ring-1 ring-emerald-200',
    amber: 'bg-amber-100 font-medium text-amber-950 ring-1 ring-amber-300',
    sky: 'bg-sky-50 font-medium text-sky-700 ring-1 ring-sky-200',
  }[tone];

  return (
    <div
      role={role}
      aria-label={ariaLabel}
      className={cn(
        'flex flex-wrap gap-1 rounded-xl border border-zinc-200 bg-zinc-50 p-1',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role={tabs ? 'tab' : undefined}
            aria-selected={tabs ? active : undefined}
            aria-pressed={tabs ? undefined : active}
            disabled={option.disabled}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-lg transition-colors',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm',
              active ? activeTone : 'text-zinc-500 hover:bg-white hover:text-zinc-900',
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
