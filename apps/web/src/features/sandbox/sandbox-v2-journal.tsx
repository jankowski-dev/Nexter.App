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
import { useSignalDesign } from '@/lib/design';
import { toRussianError } from '@/lib/error-messages';
import { formatDate, formatPct, formatUsd } from '@/lib/format';
import { useMemo, useState, type ReactNode } from 'react';
import type { SandboxReplaySummary, SandboxReplayVerdict } from '@nexter/contracts';
import {
  fmtDateLong,
  fmtDateShort,
  normPct,
  num,
  signed,
  SignalEmpty,
  SignalIcon,
  SignalSearchInput,
} from '../trading/signal-trading-ui';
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
  const signal = useSignalDesign();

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

  if (signal) {
    const completedReplays = allReplays
      .filter((replay) => replay.status === 'completed' && replay.returnPct !== null)
      .sort((left, right) => num(right.returnPct) - num(left.returnPct));
    const bestReplay = completedReplays[0];
    const favoritesCount = allReplays.filter((replay) => replay.favorite).length;
    const failedWithError = allReplays.find((replay) => replay.status === 'failed' && replay.error);
    const verdictBadge = (verdict: SandboxReplayVerdict) => {
      if (verdict === 'promising') return <span className="fa-badge pos">Хорошо</span>;
      if (verdict === 'promoted') return <span className="fa-badge info">В роботах</span>;
      if (verdict === 'rejected') return <span className="fa-badge neg">Отклонить</span>;
      return <span className="fa-small fa-muted">—</span>;
    };
    const statusBadge = (replay: SandboxReplaySummary) => {
      if (replay.status === 'completed') return <span className="fa-badge pos">Завершён</span>;
      if (replay.status === 'running' || replay.status === 'queued') {
        return <span className="fa-badge info">В работе</span>;
      }
      if (replay.status === 'failed') return <span className="fa-badge neg">Ошибка</span>;
      return <span className="fa-badge neutral">Отменён</span>;
    };
    return (
      <div
        className="fa-page-content"
        style={{ display: 'flex', flexDirection: 'column', gap: 18 }}
      >
        <div className="fa-summary-strip">
          <div className="fa-kpi">
            <small>Прогонов</small>
            <b>{kpis.total}</b>
            <span className="sub">
              {kpis.completed} завершено · {kpis.active} в работе
            </span>
          </div>
          <div className="fa-kpi">
            <small>Средняя доходность</small>
            <b
              className={
                kpis.avgReturnPct === null ? undefined : kpis.avgReturnPct >= 0 ? 'pos' : 'neg'
              }
            >
              {kpis.avgReturnPct === null ? '—' : normPct(kpis.avgReturnPct)}
            </b>
            <span className="sub">по завершённым</span>
          </div>
          <div className="fa-kpi">
            <small>Лучший прогон</small>
            <b
              className={
                kpis.bestReturnPct === null ? undefined : kpis.bestReturnPct >= 0 ? 'pos' : 'neg'
              }
            >
              {kpis.bestReturnPct === null ? '—' : normPct(kpis.bestReturnPct)}
            </b>
            <span className="sub">{bestReplay ? bestReplay.name : 'нет данных'}</span>
          </div>
          <div className="fa-kpi">
            <small>Избранные</small>
            <b>{favoritesCount}</b>
            <span className="sub">отмечены закладкой</span>
          </div>
        </div>

        {notice ? (
          <div className="fa-inline-note warn" role="alert">
            <SignalIcon name="info" size={14} />
            <span>{notice}</span>
          </div>
        ) : null}

        <div className="fa-toolbar">
          <div className="fa-pill-row">
            {sandboxV2JournalFilters.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`fa-pill${filter === item.value ? ' active' : ''}`}
                aria-pressed={filter === item.value}
                data-testid={`sandbox-v2-filter-${item.value}`}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
                <span className="c">{counts[item.value]}</span>
              </button>
            ))}
          </div>
          <span className="fa-spacer" />
          <SignalSearchInput
            value={search}
            onChange={setSearch}
            placeholder="Поиск по прогону, стратегии, токену…"
            ariaLabel="Поиск экспериментов"
          />
          <select
            className="fa-select"
            aria-label="Сортировка прогонов"
            value={
              sort === 'new' ? 'date_desc' : sort === 'return' ? 'return_desc' : 'drawdown_desc'
            }
            onChange={(event) => {
              const value = event.target.value;
              setSort(
                value === 'return_desc' ? 'return' : value === 'drawdown_desc' ? 'drawdown' : 'new',
              );
            }}
          >
            <option value="date_desc">Сначала новые</option>
            <option value="return_desc">По доходности</option>
            <option value="drawdown_desc">По просадке</option>
          </select>
          <button
            type="button"
            className="fa-btn sm"
            onClick={() => setIncludeArchived((current) => !current)}
          >
            {includeArchived ? 'Скрыть архив' : 'Показать архив'}
          </button>
        </div>

        {replays.isPending ? (
          <section className="fa-list">
            <SignalEmpty>Загрузка прогонов…</SignalEmpty>
          </section>
        ) : replays.isError ? (
          <section className="fa-list">
            <div className="fa-empty" role="alert">
              <b>Не удалось загрузить прогоны песочницы</b>
              {toRussianError(replays.error, 'Повторите позже')}{' '}
              <button type="button" className="text-link" onClick={() => void replays.refetch()}>
                Повторить
              </button>
            </div>
          </section>
        ) : (
          <section className="fa-list">
            {filtered.length === 0 ? (
              <div className="fa-empty">
                <b>Прогонов не найдено</b>
                {allReplays.length === 0
                  ? 'Запустите новый исторический прогон.'
                  : 'Измените фильтр или запустите новый прогон.'}
              </div>
            ) : (
              filtered.map((replay) => {
                const completed = replay.status === 'completed';
                const returnPct = replay.returnPct !== null ? num(replay.returnPct) : null;
                const pnl =
                  completed && returnPct !== null
                    ? (num(replay.initialCapitalUsd) * returnPct) / 100
                    : null;
                const dateValue = replay.finishedAt ?? replay.queuedAt ?? replay.createdAt;
                const tokens = replay.tokenKeys.map(
                  (tokenKey) => symbolByKey.get(tokenKey) ?? tokenKey,
                );
                return (
                  <div
                    key={replay.id}
                    className="fa-run-card"
                    style={{ cursor: 'pointer' }}
                    data-testid={`sandbox-v2-run-${replay.id}`}
                    onClick={() => onOpenReplay(replay)}
                  >
                    <button
                      type="button"
                      className={`star${replay.favorite ? ' on' : ''}`}
                      aria-label={replay.favorite ? 'Убрать из избранного' : 'В избранное'}
                      aria-pressed={replay.favorite}
                      title={replay.favorite ? 'Убрать из избранного' : 'В избранное'}
                      onClick={(event) => {
                        event.stopPropagation();
                        updateFavorite(replay, !replay.favorite);
                      }}
                    >
                      <SignalIcon name="star" size={15} />
                    </button>
                    <span className="run-name">
                      <b>{replay.name}</b>
                      <small>
                        {strategyName(replay)} · {tokens.join(', ')} ·{' '}
                        {fmtDateLong(replay.fromTime)} — {fmtDateLong(replay.toTime)} ·{' '}
                        {fmtDateShort(dateValue)}
                        {replay.archivedAt ? ' · архив' : ''}
                      </small>
                    </span>
                    <span>{statusBadge(replay)}</span>
                    <span className="fa-list-val">
                      <small>Доходность</small>
                      <b
                        className={
                          completed && returnPct !== null
                            ? returnPct >= 0
                              ? 'pos'
                              : 'neg'
                            : undefined
                        }
                      >
                        {completed && returnPct !== null ? normPct(returnPct) : '—'}
                      </b>
                    </span>
                    <span className="fa-list-val fa-hide-md">
                      <small>PnL</small>
                      <b
                        className={
                          pnl !== null && pnl >= 0 ? 'pos' : pnl !== null ? 'neg' : undefined
                        }
                      >
                        {pnl !== null ? `${signed(pnl)} $` : '—'}
                      </b>
                    </span>
                    <span className="fa-list-val fa-hide-md">
                      <small>Сделок / PF</small>
                      <b>—</b>
                    </span>
                    <span className="fa-list-val">{verdictBadge(replay.verdict)}</span>
                    <span className="chev" style={{ color: 'var(--muted)' }}>
                      <SignalIcon name="chevron" size={15} />
                    </span>
                  </div>
                );
              })
            )}
          </section>
        )}

        {failedWithError ? (
          <div className="fa-inline-note warn">
            <SignalIcon name="info" size={14} />
            <span>
              <b>Ошибка последнего прогона:</b> {failedWithError.error}
            </span>
          </div>
        ) : null}
        <div className="fa-inline-note">
          <SignalIcon name="info" size={14} />
          <span>
            Песочница — независимый paper-контур: только исторические свечи и симуляция, без
            приватных ключей, подписи и биржевого исполнения.
          </span>
        </div>
      </div>
    );
  }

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
