import { useAutoDismissNotice } from '@/lib/use-auto-dismiss-notice';
import { toRussianError } from '@/lib/error-messages';
import { useMemo, useState } from 'react';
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
  useSandboxReplays,
  useSandboxStrategies,
  useSandboxTokens,
  useUpdateSandboxReplay,
} from './sandbox-hooks';
import {
  sandboxV2FilterReplays,
  sandboxV2JournalCounts,
  sandboxV2JournalFilters,
  sandboxV2JournalKpis,
  type SandboxV2JournalFilter,
  type SandboxV2JournalSort,
} from './sandbox-v2-helpers';

export function SandboxV2Journal({
  onOpenReplay,
}: {
  onOpenReplay: (replay: SandboxReplaySummary) => void;
}) {
  const [filter, setFilter] = useState<SandboxV2JournalFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SandboxV2JournalSort>('new');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useAutoDismissNotice(notice, () => setNotice(null), 8000);

  const replays = useSandboxReplays({ includeArchived: true, limit: 100, offset: 0 });
  const tokens = useSandboxTokens(true);
  const strategies = useSandboxStrategies();
  const updateReplay = useUpdateSandboxReplay();

  const tokenList = tokens.data?.tokens ?? [];
  const templates = strategies.data?.data ?? [];

  const symbolByKey = useMemo(
    () => new Map(tokenList.map((token) => [token.tokenKey, token.symbol])),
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
    <div className="fa-page-content" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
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
          value={sort === 'new' ? 'date_desc' : sort === 'return' ? 'return_desc' : 'drawdown_desc'}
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
                      {strategyName(replay)} · {tokens.join(', ')} · {fmtDateLong(replay.fromTime)}{' '}
                      — {fmtDateLong(replay.toTime)} · {fmtDateShort(dateValue)}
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
          Песочница — независимый paper-контур: только исторические свечи и симуляция, без приватных
          ключей, подписи и биржевого исполнения.
        </span>
      </div>
    </div>
  );
}
