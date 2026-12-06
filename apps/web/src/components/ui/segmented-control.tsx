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
  tone?: 'emerald' | 'amber' | 'sky';
  variant?: 'default' | 'underline' | 'studio';
  className?: string;
  buttonClassName?: string;
}) {
  const tabs = role === 'tablist';
  const activeTone = {
    emerald: 'bg-emerald-50 font-medium text-emerald-800 ring-1 ring-emerald-200',
    amber: 'bg-amber-100 font-medium text-amber-950 ring-1 ring-amber-300',
    sky: 'bg-sky-50 font-medium text-sky-700 ring-1 ring-sky-200',
  }[tone];
  const containerTone = {
    default: 'rounded-xl border border-zinc-200 bg-zinc-50 p-1',
    underline: 'gap-6 border-b border-zinc-200/70 p-0',
    studio: 'rounded-full border border-zinc-200/70 bg-white p-1 shadow-sm',
  }[variant];
  const buttonSize =
    variant === 'underline'
      ? 'rounded-none px-0 py-2 text-sm'
      : size === 'sm'
        ? 'px-2.5 py-1 text-xs'
        : 'px-3 py-1.5 text-sm';
  const buttonShape =
    variant === 'underline' ? 'rounded-none' : variant === 'studio' ? 'rounded-full' : 'rounded-lg';
  const activeClass =
    variant === 'underline'
      ? '-mb-px border-b-2 border-zinc-900 font-medium text-zinc-900'
      : variant === 'studio'
        ? 'bg-[#f1edff] font-medium text-[#5b21b6] ring-1 ring-[#ddd3ff]'
        : activeTone;
  const inactiveClass =
    variant === 'underline'
      ? '-mb-px border-b-2 border-transparent text-zinc-500 hover:text-zinc-900'
      : variant === 'studio'
        ? 'text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900'
        : 'text-zinc-500 hover:bg-white hover:text-zinc-900';

  return (
    <div
      role={role}
      aria-label={ariaLabel}
      className={cn('flex flex-wrap gap-1', containerTone, className)}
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
              'transition-colors',
              buttonShape,
              buttonSize,
              active ? activeClass : inactiveClass,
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
