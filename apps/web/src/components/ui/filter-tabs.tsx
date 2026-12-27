import { FolderIcon } from '@/components/ui/icons';
import { useStudioDesign } from '@/lib/design';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

export interface FilterTabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
  icon?: ReactNode;
  testId?: string;
  /** Optional hover/focus prefetch hook. */
  onIntent?: () => void;
}

/**
 * Data-filter tabs in the same visual language as the Tokens groups and Files types:
 * rounded-full bordered chips, subtle active tint, optional leading icon and count.
 * Use this for filtering lists instead of dropdown filter menus.
 */
export function FilterTabs<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  className,
}: {
  value: T;
  options: ReadonlyArray<FilterTabOption<T>>;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  const studio = useStudioDesign();

  return (
    <div
      className={cn('ui-filter-tabs flex flex-wrap items-center gap-2', className)}
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={option.testId}
            onPointerEnter={option.onIntent}
            onFocus={option.onIntent}
            onClick={() => onChange(option.value)}
            className={cn(
              'ui-filter-tab inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition',
              active
                ? studio
                  ? 'border-[#ddd3ff] bg-[#f1edff] font-medium text-[#5b21b6]'
                  : 'border-emerald-200 bg-emerald-50 font-medium text-emerald-800'
                : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900',
            )}
          >
            {option.icon ?? <FolderIcon className="h-4 w-4" />}
            {option.label}
            {option.count !== undefined ? (
              <span
                className={cn(
                  'ui-filter-count rounded-full px-1.5 text-[10px] tabular-nums',
                  active
                    ? studio
                      ? 'bg-white/80 text-[#5b21b6]'
                      : 'bg-white text-emerald-800'
                    : 'bg-zinc-100 text-zinc-500',
                )}
              >
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
