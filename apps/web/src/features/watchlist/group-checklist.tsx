import { Badge } from '@/components/ui/badge';
import type { WatchlistGroup } from '@nexter/contracts';

export function toggleGroupSelection(value: string[], id: string): string[] {
  const current = [...new Set(value)];
  if (!current.includes(id)) return [...current, id];
  if (current.length <= 1) return value;
  return current.filter((item) => item !== id);
}

export function GroupChecklist({
  groups,
  value,
  onChange,
  primaryId = null,
  disabled = false,
  label = 'Группы',
}: {
  groups: WatchlistGroup[];
  value: string[];
  onChange: (groupIds: string[]) => void;
  primaryId?: string | null;
  disabled?: boolean;
  label?: string;
}) {
  const selected = new Set(value);

  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</legend>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {groups.map((group) => {
          const checked = selected.has(group.id);
          return (
            <label
              key={group.id}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm transition-colors ${
                checked
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-zinc-200 bg-white text-zinc-700'
              } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              <input
                type="checkbox"
                value={group.id}
                checked={checked}
                disabled={disabled}
                onChange={() => {
                  const next = toggleGroupSelection(value, group.id);
                  if (next !== value) onChange(next);
                }}
                className="h-4 w-4 shrink-0 rounded border-zinc-300 accent-emerald-600"
              />
              <span className="min-w-0 flex-1 truncate">{group.name}</span>
              {group.id === primaryId ? <Badge tone="info">Основная</Badge> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
