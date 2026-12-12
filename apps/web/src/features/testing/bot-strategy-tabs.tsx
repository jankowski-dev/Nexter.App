import { NavIcon } from '@/components/nav-icon';
import { FolderIcon } from '@/components/ui/icons';
import { useStudioDesign } from '@/lib/design';
import { cn } from '@/lib/utils';
import type { BotSummary } from '@nexter/contracts';

export interface BotStrategyTab {
  key: string | null;
  label: string;
  count: number;
}

export function botStrategyTabs(bots: readonly BotSummary[]): BotStrategyTab[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const bot of bots) {
    const existing = counts.get(bot.strategy.key);
    counts.set(bot.strategy.key, {
      label: bot.strategy.name,
      count: (existing?.count ?? 0) + 1,
    });
  }
  return [
    { key: null, label: 'Все', count: bots.length },
    ...[...counts.entries()]
      .sort(([, left], [, right]) => right.count - left.count)
      .map(([key, value]) => ({ key, label: value.label, count: value.count })),
  ];
}

function tabClass(active: boolean, studio: boolean): string {
  return cn(
    'inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition',
    active
      ? studio
        ? 'border-[#ddd3ff] bg-[#f1edff] font-medium text-[#5b21b6]'
        : 'border-emerald-200 bg-emerald-50 font-medium text-emerald-800'
      : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900',
  );
}

function countClass(active: boolean, studio: boolean): string {
  return cn(
    'rounded-full px-1.5 text-[10px] tabular-nums',
    active
      ? studio
        ? 'bg-white/80 text-[#5b21b6]'
        : 'bg-white text-emerald-800'
      : 'bg-zinc-100 text-zinc-500',
  );
}

export function BotStrategyTabs({
  bots,
  value,
  onChange,
}: {
  bots: readonly BotSummary[];
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const studio = useStudioDesign();
  const tabs = botStrategyTabs(bots);

  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Стратегии роботов">
      {tabs.map((tab) => {
        const active = tab.key === value;
        return (
          <button
            key={tab.key ?? 'all'}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.key)}
            className={tabClass(active, studio)}
          >
            {tab.key === null ? (
              <FolderIcon className="h-4 w-4" />
            ) : (
              <NavIcon name="testing" className="h-4 w-4" />
            )}
            {tab.label}
            <span className={countClass(active, studio)}>{tab.count}</span>
          </button>
        );
      })}
    </div>
  );
}
