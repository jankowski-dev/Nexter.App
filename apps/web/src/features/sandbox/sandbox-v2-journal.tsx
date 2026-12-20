import { NavIcon } from '@/components/nav-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { FilterTabs } from '@/components/ui/filter-tabs';
import {
  BookmarkIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  FolderIcon,
  PlayIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { OmIcon } from '@/components/ui/om-icons';
import { Select } from '@/components/ui/select';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Switch } from '@/components/ui/switch';
import { useAutoDismissNotice } from '@/lib/use-auto-dismiss-notice';
import { toRussianError } from '@/lib/error-messages';
import { formatDate, formatPct, formatUsd } from '@/lib/format';
import { useMemo, useState, type ReactNode } from 'react';
import type { SandboxReplaySummary, SandboxReplayVerdict } from '@nexter/contracts';
import {
  useSandboxPresets,
  useSandboxReplays,
  useSandboxStrategies,
  useSandboxTokens,
  useUpdateSandboxReplay,
} from './sandbox-hooks';
import {
  sandboxReplayPeriodLabel,
  sandboxReplayStatusLabels,
  sandboxReplayStatusTones,
} from './sandbox-replay-helpers';
import {
  sandboxV2FilterReplays,
  sandboxV2JournalCounts,
  sandboxV2JournalFilters,
  sandboxV2JournalKpis,
  sandboxV2JournalSortOptions,
  sandboxV2VerdictLabels,
  isSandboxV2Active,
  type SandboxV2JournalFilter,
  type SandboxV2JournalSort,
} from './sandbox-v2-helpers';
import { SandboxV2Kpi, SandboxV2StateIcon, SandboxV2TokenChip } from './sandbox-v2-ui';

function valueTone(value: number | null): string {
  if (value === null) return '';
  return value > 0 ? 'is-pos' : value < 0 ? 'is-neg' : '';
}

export function SandboxV2Journal({
  onNewReplay,
  onOpenReplay,
  onOpenTokens,
  onOpenLibrary,
}: {
  onNewReplay: () => void;
  onOpenReplay: (replay: SandboxReplaySummary) => void;
  onOpenTokens: () => void;
  onOpenLibrary: () => void;
}) {
  const [filter, setFilter] = useState<SandboxV2JournalFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SandboxV2JournalSort>('new');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useAutoDismissNotice(notice, () => setNotice(null), 8000);

  const replays = useSandboxReplays({ includeArchived: true, limit: 100, offset: 0 });
  const tokens = useSandboxTokens(true);
  const presets = useSandboxPresets({ includeArchived: false });
  const strategies = useSandboxStrategies();
  const updateReplay = useUpdateSandboxReplay();

  const tokenList = tokens.data?.tokens ?? [];
  const templates = strategies.data?.data ?? [];

  const symbolByKey = useMemo(
    () => new Map(tokenList.map((token) => [token.tokenKey, token.symbol])),
    [tokenList],
  );
  const tokenNameByKey = useMemo(
    () => new Map(tokenList.map((token) => [token.tokenKey, token.name])),
    [tokenList],
  );
  const strategyLabelByKey = useMemo(
    () => new Map<string, string>(templates.map((template) => [template.key, template.name])),
    [templates],
  );

  const allReplays = replays.data?.replays ?? [];
  const kpis = sandboxV2JournalKpis(allReplays);
  const counts = sandboxV2JournalCounts(allReplays, includeArchived);
  const filtered = sandboxV2FilterReplays(allReplays, {
    filter,
    search,
    sort,
    includeArchived,
    symbolByKey,
    strategyLabelByKey,
  });

  function strategyName(replay: SandboxReplaySummary): string {
    if (!replay.strategyKey) return '—';
    return strategyLabelByKey.get(replay.strategyKey) ?? replay.strategyKey;
  }

  function updateFavorite(replay: SandboxReplaySummary, favorite: boolean): void {
    setNotice(null);
    updateReplay.mutate(
      { id: replay.id, body: { favorite } },
      {
        onError: (error) => setNotice(toRussianError(error, 'Не удалось обновить избранное')),
      },
    );
  }

  function updateVerdict(replay: SandboxReplaySummary, verdict: SandboxReplayVerdict): void {
    setNotice(null);
    updateReplay.mutate(
      { id: replay.id, body: { verdict } },
      {
        onError: (error) => setNotice(toRussianError(error, 'Не удалось сохранить вердикт')),
      },
    );
  }

  const filterIcons: Record<SandboxV2JournalFilter, ReactNode> = {
    all: <FolderIcon className="h-4 w-4" />,
    completed: <CheckIcon className="h-4 w-4" />,
    active: <ClockIcon className="h-4 w-4" />,
    failed: <OmIcon name="alert" className="h-4 w-4" />,
    favorites: <BookmarkIcon filled className="h-4 w-4" />,
  };

  const avgReturnLabel = kpis.avgReturnPct === null ? '—' : formatPct(String(kpis.avgReturnPct));
  const bestReturnLabel = kpis.bestReturnPct === null ? '—' : formatPct(String(kpis.bestReturnPct));

  return (
    <div className="sandbox-v2 sandbox-v2--journal">
      <div className="sandbox-v2-head">
        <div className="sandbox-v2-head-title">
          <span className="sandbox-v2-head-glyph">
            <NavIcon name="sandbox" />
          </span>
          <div className="sandbox-v2-head-copy">
            <h2 className="sandbox-v2-heading">Журнал экспериментов</h2>
            <p className="sandbox-v2-heading-sub">
              Исторические paper-прогоны на сохранённых свечах 1h · один прогон — одна стратегия ·
              виртуальные деньги
            </p>
          </div>
        </div>
        <div className="sandbox-v2-head-actions">
          <Button variant="secondary" onClick={onOpenLibrary}>
            <NavIcon name="sandbox" className="h-4 w-4" />
            Библиотека стратегий
            <span className="sandbox-v2-count">{presets.data?.presets.length ?? 0}</span>
          </Button>
          <Button variant="secondary" onClick={onOpenTokens}>
            <NavIcon name="watchlist" className="h-4 w-4" />
            Токены
          </Button>
          <Button onClick={onNewReplay}>
            <PlayIcon className="h-4 w-4" />
            Новый прогон
          </Button>
        </div>
      </div>

      <Card className="sandbox-v2-journal-stats">
        <SandboxV2Kpi
          icon="sandbox"
          tone="primary"
          label="Всего прогонов"
          value={replays.isPending ? '—' : String(kpis.total)}
          sub={kpis.archived > 0 ? `+${kpis.archived} в архиве` : 'без архива'}
        />
        <SandboxV2Kpi
          icon="testing"
          tone="sky"
          label="В работе"
          value={replays.isPending ? '—' : String(kpis.active)}
          sub="в очереди или считаются"
        />
        <SandboxV2Kpi
          icon="statistics"
          tone="success"
          label="Средняя доходность"
          value={replays.isPending ? '—' : avgReturnLabel}
          valueClassName={valueTone(kpis.avgReturnPct)}
          sub={`${kpis.completed} ${kpis.completed === 1 ? 'завершённый прогон' : 'завершённых прогонов'}`}
        />
        <SandboxV2Kpi
          icon="dashboard"
          tone="primary"
          label="Лучший результат"
          value={replays.isPending ? '—' : bestReturnLabel}
          valueClassName={valueTone(kpis.bestReturnPct)}
          sub="максимальная доходность"
        />
      </Card>

      {notice ? (
        <div className="sandbox-v2-inline-error" role="alert">
          {notice}
        </div>
      ) : null}

      <Card className="sandbox-v2-journal-board">
        <div className="sandbox-v2-journal-board-head">
          <div>
            <h3>История экспериментов</h3>
            <p>Нажмите на строку, чтобы открыть отчёт прогона</p>
          </div>
          <span className="sandbox-v2-journal-board-count">
            Показано {filtered.length} из {allReplays.length}
          </span>
        </div>

        <div className="sandbox-v2-toolbar">
          <FilterTabs
            value={filter}
            onChange={setFilter}
            ariaLabel="Фильтр прогонов"
            options={sandboxV2JournalFilters.map((item) => ({
              value: item.value,
              label: item.label,
              count: counts[item.value],
              icon: filterIcons[item.value],
              testId: `sandbox-v2-filter-${item.value}`,
            }))}
          />
          <div className="sandbox-v2-toolbar-right">
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Поиск экспериментов"
              aria-label="Поиск экспериментов"
              className="sandbox-v2-search"
            />
            <Select
              aria-label="Сортировка экспериментов"
              className="sandbox-v2-sort"
              value={sort}
              onChange={(event) => setSort(event.target.value as SandboxV2JournalSort)}
            >
              {sandboxV2JournalSortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <span className="sandbox-v2-archive-toggle">
              <Switch
                checked={includeArchived}
                onChange={setIncludeArchived}
                label="Показать архивные прогоны"
              />
              <span>Архив</span>
            </span>
          </div>
        </div>

        {replays.isPending ? (
          <div className="sandbox-v2-journal-board-pad">
            <LoadingRows rows={5} />
          </div>
        ) : replays.isError ? (
          <div className="sandbox-v2-journal-board-pad">
            <ErrorState
              message={toRussianError(replays.error, 'Не удалось загрузить прогоны песочницы')}
              onRetry={() => void replays.refetch()}
            />
          </div>
        ) : allReplays.length === 0 ? (
          <div className="sandbox-v2-empty">
            <CardTitle>Прогонов пока нет</CardTitle>
            <CardDescription>
              Запустите исторический прогон: он посчитает paper-результат на сохранённых свечах 1h и
              оставит отчёт, снимок данных и журнал решений.
            </CardDescription>
            <Button onClick={onNewReplay}>
              <PlayIcon className="h-4 w-4" />
              Новый прогон
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="sandbox-v2-empty">
            <CardTitle>Ничего не найдено</CardTitle>
            <CardDescription>
              {includeArchived
                ? 'Измените фильтр или поисковый запрос.'
                : 'Измените фильтр, поисковый запрос или включите архив.'}
            </CardDescription>
            <Button
              variant="secondary"
              onClick={() => {
                setFilter('all');
                setSearch('');
                setSort('new');
                setIncludeArchived(false);
              }}
            >
              Сбросить фильтры
            </Button>
          </div>
        ) : (
          <div className="sandbox-v2-run-list">
            {filtered.map((replay) => {
              const completed = replay.status === 'completed';
              const dateValue = replay.finishedAt ?? replay.queuedAt ?? replay.createdAt;
              const tone = sandboxReplayStatusTones[replay.status];
              return (
                <article
                  key={replay.id}
                  className={`sandbox-v2-run ${replay.status === 'failed' ? 'is-failed' : ''}`}
                  data-testid={`sandbox-v2-run-${replay.id}`}
                  onClick={() => onOpenReplay(replay)}
                >
                  <div className="sandbox-v2-run-main">
                    <SandboxV2StateIcon status={replay.status} />
                    <div className="sandbox-v2-run-info">
                      <div className="sandbox-v2-run-title-line">
                        <span className="sandbox-v2-run-name">{replay.name}</span>
                        <Badge tone={tone}>{sandboxReplayStatusLabels[replay.status]}</Badge>
                        {replay.archivedAt ? <Badge tone="neutral">Архив</Badge> : null}
                      </div>
                      <div className="sandbox-v2-run-meta">
                        <span>{strategyName(replay)}</span>
                        <span>{sandboxReplayPeriodLabel(replay.periodDays)}</span>
                        <span>{formatDate(dateValue)}</span>
                      </div>
                      <div className="sandbox-v2-run-tokens">
                        {replay.tokenKeys.map((tokenKey) => (
                          <SandboxV2TokenChip
                            key={tokenKey}
                            symbol={symbolByKey.get(tokenKey) ?? tokenKey}
                            name={tokenNameByKey.get(tokenKey)}
                            size="sm"
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="sandbox-v2-run-metrics">
                    <div className="sandbox-v2-run-cell">
                      <span>Капитал</span>
                      <b>{completed ? formatUsd(replay.finalEquityUsd) : '—'}</b>
                    </div>
                    <div className="sandbox-v2-run-cell">
                      <span>Доходность</span>
                      <b
                        className={valueTone(
                          completed && replay.returnPct ? Number(replay.returnPct) : null,
                        )}
                      >
                        {completed ? formatPct(replay.returnPct) : '—'}
                      </b>
                    </div>
                    <div className="sandbox-v2-run-cell">
                      <span>Просадка</span>
                      <b>
                        {completed ? formatPct(replay.maxDrawdownPct).replace(/^[-+]/, '') : '—'}
                      </b>
                    </div>
                  </div>

                  <div
                    className="sandbox-v2-run-actions"
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    <Button
                      variant="ghost"
                      className={`sandbox-v2-star-btn p-0 ${replay.favorite ? 'is-active' : ''}`}
                      aria-label={replay.favorite ? 'Убрать из избранного' : 'В избранное'}
                      aria-pressed={replay.favorite}
                      title={replay.favorite ? 'Убрать из избранного' : 'В избранное'}
                      onClick={() => updateFavorite(replay, !replay.favorite)}
                    >
                      <BookmarkIcon filled={replay.favorite} className="h-4 w-4" />
                    </Button>
                    <Select
                      aria-label={`Вердикт прогона ${replay.name}`}
                      className="sandbox-v2-verdict-select"
                      value={replay.verdict}
                      onChange={(event) =>
                        updateVerdict(replay, event.target.value as SandboxReplayVerdict)
                      }
                    >
                      {Object.entries(sandboxV2VerdictLabels).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                    <button
                      type="button"
                      className="sandbox-v2-run-chevron"
                      aria-label={`Открыть прогон ${replay.name}`}
                      onClick={() => onOpenReplay(replay)}
                    >
                      <ChevronRightIcon className="h-4 w-4" />
                    </button>
                  </div>

                  {replay.status === 'failed' && replay.error ? (
                    <p className="sandbox-v2-run-error">{replay.error}</p>
                  ) : null}
                  {isSandboxV2Active(replay.status) ? (
                    <span className="sandbox-v2-run-progress" aria-hidden="true">
                      <i className={replay.status === 'queued' ? 'is-queued' : 'is-running'} />
                    </span>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
