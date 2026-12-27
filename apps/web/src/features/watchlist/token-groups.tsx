import { CheckIcon, FolderIcon } from '@/components/ui/icons';
import { useStudioDesign } from '@/lib/design';
import { cn } from '@/lib/utils';
import type { WatchlistGroup } from '@nexter/contracts';
import { toggleGroupSelection } from './group-checklist';

function groupClass(active: boolean, studio: boolean): string {
  return cn(
    'ui-filter-tab inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition',
    active
      ? studio
        ? 'border-[#ddd3ff] bg-[#f1edff] font-medium text-[#5b21b6]'
        : 'border-emerald-200 bg-emerald-50 font-medium text-emerald-800'
      : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900',
  );
}

function countClass(active: boolean, studio: boolean): string {
  return cn(
    'ui-filter-count rounded-full px-1.5 text-[10px] tabular-nums',
    active
      ? studio
        ? 'bg-white/80 text-[#5b21b6]'
        : 'bg-white text-emerald-800'
      : 'bg-zinc-100 text-zinc-500',
  );
}

export function TokenGroupTabs({
  groups,
  value,
  onChange,
  onIntent,
  showAll = true,
}: {
  groups: WatchlistGroup[];
  value: string | null;
  onChange: (value: string | null) => void;
  onIntent?: (value: string | null) => void;
  showAll?: boolean;
}) {
  const studio = useStudioDesign();

  return (
    <div className="ui-filter-tabs flex flex-wrap gap-2" role="tablist" aria-label="Группы токенов">
      {showAll ? (
        <button
          type="button"
          role="tab"
          aria-selected={value === null}
          onPointerEnter={() => onIntent?.(null)}
          onFocus={() => onIntent?.(null)}
          onClick={() => onChange(null)}
          className={groupClass(value === null, studio)}
        >
          <FolderIcon className="h-4 w-4" />
          Все
        </button>
      ) : null}
      {groups.map((group) => {
        const active = group.id === value;
        return (
          <button
            key={group.id}
            type="button"
            role="tab"
            aria-selected={active}
            onPointerEnter={() => onIntent?.(group.id)}
            onFocus={() => onIntent?.(group.id)}
            onClick={() => onChange(group.id)}
            className={groupClass(active, studio)}
          >
            <FolderIcon className="h-4 w-4" />
            {group.name}
            <span className={countClass(active, studio)}>{group.entryCount}</span>
          </button>
        );
      })}
    </div>
  );
}

export function TokenGroupPicker({
  groups,
  value,
  onChange,
  disabled = false,
}: {
  groups: WatchlistGroup[];
  value: string[];
  onChange: (groupIds: string[]) => void;
  disabled?: boolean;
}) {
  const studio = useStudioDesign();
  const selected = new Set(value);

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Группы токена">
      {groups.map((group) => {
        const checked = selected.has(group.id);
        return (
          <button
            key={group.id}
            type="button"
            role="checkbox"
            aria-checked={checked}
            disabled={disabled}
            onClick={() => {
              const next = toggleGroupSelection(value, group.id);
              if (next !== value) onChange(next);
            }}
            className={cn(groupClass(checked, studio), disabled && 'cursor-not-allowed opacity-60')}
          >
            <span
              className={cn(
                'flex h-4 w-4 items-center justify-center rounded-full border',
                checked
                  ? studio
                    ? 'border-[#6c4cf1] bg-[#6c4cf1] text-white'
                    : 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-zinc-300 bg-white text-transparent',
              )}
            >
              <CheckIcon className="h-3 w-3" />
            </span>
            {group.name}
          </button>
        );
      })}
    </div>
  );
}
