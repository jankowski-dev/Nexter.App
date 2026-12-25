import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { useConfirm } from '@/lib/confirm';
import { toRussianError } from '@/lib/error-messages';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type {
  HealthHabit,
  HealthHabitCreateRequest,
  HealthHabitUpdateRequest,
} from '@nexter/contracts';
import {
  createHealthHabit,
  fetchHealthHabits,
  setHealthHabitLog,
  updateHealthHabit,
} from './health-api';
import { fmtDayMonth, fmtDayShort, todayIso, weekdayFull, weekdayShort } from './health-dates';
import { plural } from './health-format';
import { HabitEditorDrawer, scheduleFromDraft, type HabitDraft } from './health-habit-drawer';
import {
  adherenceFor,
  bestStreak,
  currentStreak,
  habitDayState,
  historyDays,
  lastNDays,
  scheduleLabel,
  scheduledOn,
  todayProgress,
} from './health-habits-logic';
import { HabitIcon, HealthIcon } from './health-icons';
import { healthKeys } from './health-queries';
import { HealthNotice, HealthProgress, useHealthNotice } from './health-ui';
import { HealthSectionFrame } from './health-frame';
import { cn } from '@/lib/utils';

type HabitFilter = 'active' | 'archived';

type HabitEditor = { mode: 'new' } | { mode: 'edit'; habitId: string } | null;

function HabitWeekChecks({ habit, today }: { habit: HealthHabit; today: string }) {
  const days = lastNDays(today, 7);
  return (
    <span className="health-week-checks" role="group" aria-label="Последние 7 дней">
      {days.map((iso) => {
        const state = habitDayState(habit, iso);
        const label = `${fmtDayShort(iso)}: ${
          state === 'done' ? 'выполнено' : state === 'missed' ? 'не отмечено' : 'не по расписанию'
        }`;
        return (
          <span
            key={iso}
            className={cn(
              'health-week-check',
              state === 'done' && 'done',
              state === 'missed' && 'missed',
              state === 'off' && 'off',
              iso === today && 'today',
            )}
            title={label}
            role="img"
            aria-label={label}
          >
            <i>{weekdayShort(iso).slice(0, 1)}</i>
            <b>{state === 'done' ? <HealthIcon name="check" className="h-3 w-3" /> : null}</b>
          </span>
        );
      })}
    </span>
  );
}

export function HealthHabitsPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const today = todayIso();
  const [filter, setFilter] = useState<HabitFilter>('active');
  const [editor, setEditor] = useState<HabitEditor>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const notice = useHealthNotice();

  const habitsQuery = useQuery({
    queryKey: healthKeys.habits,
    queryFn: () => fetchHealthHabits(true),
    staleTime: 15_000,
  });

  const allHabits = habitsQuery.data?.data ?? [];
  const activeHabits = allHabits.filter((habit) => habit.archivedAt === null);
  const archivedHabits = allHabits.filter((habit) => habit.archivedAt !== null);
  const editingHabit =
    editor?.mode === 'edit'
      ? (allHabits.find((habit) => habit.id === editor.habitId) ?? null)
      : null;

  const saveMutation = useMutation({
    mutationFn: (variables: { mode: 'new' | 'edit'; habitId?: string; draft: HabitDraft }) => {
      const schedule = scheduleFromDraft(variables.draft);
      const base = {
        name: variables.draft.name,
        icon: variables.draft.icon,
        color: variables.draft.color,
        schedule,
        startDate: variables.draft.startDate,
      };
      if (variables.mode === 'edit' && variables.habitId) {
        const body: HealthHabitUpdateRequest = {
          ...base,
          note: variables.draft.note ? variables.draft.note : null,
        };
        return updateHealthHabit(variables.habitId, body);
      }
      const body: HealthHabitCreateRequest = {
        ...base,
        note: variables.draft.note ? variables.draft.note : undefined,
      };
      return createHealthHabit(body);
    },
    onSuccess: (saved, variables) => {
      void queryClient.invalidateQueries({ queryKey: healthKeys.habits });
      void queryClient.invalidateQueries({ queryKey: ['health', 'statistics'] });
      setEditor(null);
      setEditorError(null);
      // Creating always reveals the active list; editing an archived habit keeps the archive view.
      if (variables.mode === 'new' || saved.archivedAt === null) setFilter('active');
      notice.showSuccess(variables.mode === 'edit' ? 'Привычка сохранена' : 'Привычка создана');
    },
    onError: (error) => setEditorError(toRussianError(error, 'Не удалось сохранить привычку')),
  });

  const archiveMutation = useMutation({
    mutationFn: (variables: { habit: HealthHabit; archived: boolean }) =>
      updateHealthHabit(variables.habit.id, { archived: variables.archived }),
    onSuccess: (updated, variables) => {
      void queryClient.invalidateQueries({ queryKey: healthKeys.habits });
      void queryClient.invalidateQueries({ queryKey: ['health', 'statistics'] });
      if (editor?.mode === 'edit' && editor.habitId === updated.id) {
        setEditor(null);
        setEditorError(null);
      }
      notice.showSuccess(
        variables.archived ? 'Привычка перенесена в архив' : 'Привычка восстановлена',
      );
    },
    onError: (error, variables) => {
      const message = toRussianError(error, 'Не удалось обновить привычку');
      if (editor?.mode === 'edit' && editor.habitId === variables.habit.id) {
        setEditorError(message);
      } else {
        notice.showError(message);
      }
    },
  });

  const logMutation = useMutation({
    mutationFn: (variables: { habit: HealthHabit; date: string; done: boolean }) =>
      setHealthHabitLog(variables.habit.id, variables.date, { done: variables.done }),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData<{ data: HealthHabit[] }>(healthKeys.habits, (previous) =>
        previous
          ? {
              data: previous.data.map((habit) => (habit.id === updated.id ? updated : habit)),
            }
          : { data: [updated] },
      );
      void queryClient.invalidateQueries({ queryKey: ['health', 'statistics'] });
      notice.showSuccess(
        variables.done ? `Отмечено: ${updated.name}` : `Отметка снята: ${updated.name}`,
      );
    },
    onError: (error) => notice.showError(toRussianError(error, 'Не удалось обновить отметку')),
  });

  const pendingLogId = logMutation.isPending ? logMutation.variables?.habit.id : null;
  const pendingArchiveId = archiveMutation.isPending ? archiveMutation.variables?.habit.id : null;

  const activeForStats = useMemo(() => activeHabits, [allHabits]);

  function openEditor(next: HabitEditor): void {
    setEditorError(null);
    setEditor(next);
  }

  function askArchive(habit: HealthHabit): void {
    void (async () => {
      const ok = await confirm({
        title: 'Архивировать привычку?',
        description: `Привычка «${habit.name}» и история отметок сохранятся в архиве. Её можно восстановить в любой момент.`,
        confirmLabel: 'Архивировать',
        cancelLabel: 'Отмена',
        variant: 'danger',
      });
      if (ok) archiveMutation.mutate({ habit, archived: true });
    })();
  }

  const actions = (
    <Button variant="primary" onClick={() => openEditor({ mode: 'new' })}>
      <HealthIcon name="plus" />
      Новая привычка
    </Button>
  );

  function renderHabitCard(habit: HealthHabit, archived: boolean) {
    const done = habit.logs.includes(today);
    const schedToday = scheduledOn(habit, today);
    const cur = currentStreak(habit, today);
    const best = bestStreak(habit, today);
    const logPending = pendingLogId === habit.id;
    const archivePending = pendingArchiveId === habit.id;

    return (
      <Card
        key={habit.id}
        className={cn(
          'health-habit-card',
          `health-tone-${habit.color}`,
          !archived && done && 'is-done',
          !archived && !schedToday && 'not-today',
        )}
        data-habit-id={habit.id}
        data-habit-archived={archived ? 'true' : 'false'}
      >
        <span className="health-tile health-tile--lg">
          <HabitIcon icon={habit.icon} className="h-5 w-5" />
        </span>
        <button
          type="button"
          className="health-habit-main"
          aria-label={`Изменить привычку ${habit.name}`}
          onClick={() => openEditor({ mode: 'edit', habitId: habit.id })}
        >
          <span className="health-habit-top">
            <span className="health-habit-title">{habit.name}</span>
            {archived ? <Badge>В архиве</Badge> : null}
          </span>
          <span className="health-habit-sched">
            {scheduleLabel(habit.schedule)} · с {fmtDayShort(habit.startDate)}
          </span>
          {habit.note ? <span className="health-habit-note">{habit.note}</span> : null}
          {!archived ? (
            <>
              <span className="health-habit-streaks">
                <span className="health-streak">
                  <b>{cur}</b> {plural(cur, 'день', 'дня', 'дней')} подряд
                </span>
                <span className="health-streak health-muted">Лучшая: {best}</span>
              </span>
              <HabitWeekChecks habit={habit} today={today} />
            </>
          ) : null}
        </button>
        {archived ? (
          <Button
            variant="secondary"
            disabled={archivePending}
            onClick={() => archiveMutation.mutate({ habit, archived: false })}
          >
            <HealthIcon name="refresh" />
            {archivePending ? 'Восстанавливаю…' : 'Восстановить'}
          </Button>
        ) : (
          <Button
            variant={done ? 'info' : 'primary'}
            aria-label={
              done ? `Снять отметку сегодня: ${habit.name}` : `Отметить сегодня: ${habit.name}`
            }
            aria-pressed={done}
            title={schedToday ? undefined : 'Привычка не запланирована на сегодня'}
            disabled={!schedToday || logPending || archivePending}
            onClick={() => logMutation.mutate({ habit, date: today, done: !done })}
          >
            <HealthIcon name={done ? 'check' : 'plus'} />
            {done ? 'Готово' : 'Отметить'}
          </Button>
        )}
      </Card>
    );
  }

  function renderContent() {
    if (habitsQuery.isPending) return <LoadingRows rows={6} />;
    if (habitsQuery.isError) {
      return (
        <ErrorState
          message={toRussianError(habitsQuery.error, 'Не удалось загрузить привычки')}
          onRetry={() => void habitsQuery.refetch()}
        />
      );
    }

    const progress = todayProgress(activeForStats, today);
    const history = historyDays(today, 30);
    const firstHistoryDay = history[0]!;
    const last7 = lastNDays(today, 7);
    const last30 = lastNDays(today, 30);
    const avg7 = adherenceFor(activeForStats, last7);
    const avg30 = adherenceFor(activeForStats, last30);
    const topHabits = activeForStats
      .map((habit) => ({
        habit,
        best: bestStreak(habit, today),
        cur: currentStreak(habit, today),
      }))
      .sort((a, b) => b.best - a.best || b.cur - a.cur)
      .slice(0, 4);
    const maxBest = Math.max(1, ...topHabits.map((item) => item.best));

    const filterTabs = (
      <FilterTabs
        value={filter}
        options={[
          { value: 'active', label: 'Активные', count: activeHabits.length },
          { value: 'archived', label: 'Архив', count: archivedHabits.length },
        ]}
        onChange={setFilter}
        ariaLabel="Фильтр привычек"
      />
    );

    if (filter === 'archived') {
      return (
        <>
          {filterTabs}
          <div className="health-soft-note">
            <HealthIcon name="info" className="h-4 w-4" />
            <span>Архивные привычки не входят в сегодняшний прогресс и статистику.</span>
          </div>
          {archivedHabits.length === 0 ? (
            <EmptyState
              title="В архиве пусто"
              description="Архивированные привычки появятся здесь — их можно восстановить и вернуть в активные."
            />
          ) : (
            <div className="health-habits-grid">
              {archivedHabits.map((habit) => renderHabitCard(habit, true))}
            </div>
          )}
        </>
      );
    }

    return (
      <>
        <div className="health-toolbar-row">{filterTabs}</div>

        <Card className="health-habits-summary">
          <div className="health-habits-date">
            <div className="health-eyebrow">Сегодня</div>
            <b>
              {fmtDayMonth(today)}, {weekdayFull(today)}
            </b>
          </div>
          <div className="health-habits-progress">
            <div className="health-habits-progress-top">
              <span>
                Выполнено {progress.done} из {progress.scheduled}
              </span>
              <b>{progress.pct}%</b>
            </div>
            <HealthProgress
              value={progress.pct}
              tone="success"
              label="Выполнение привычек сегодня"
            />
          </div>
        </Card>

        {activeForStats.length === 0 ? (
          <EmptyState
            title="Привычек пока нет"
            description="Создайте первую привычку и отмечайте её каждый день — серия и история появятся автоматически."
            action={
              <Button variant="primary" onClick={() => openEditor({ mode: 'new' })}>
                <HealthIcon name="plus" />
                Новая привычка
              </Button>
            }
          />
        ) : (
          <>
            <div className="health-habits-grid">
              {activeForStats.map((habit) => renderHabitCard(habit, false))}
            </div>

            <Card className="health-habits-history" aria-label="История привычек за 30 дней">
              <div className="health-card-head">
                <div>
                  <h3 className="health-card-title">История за 30 дней</h3>
                  <span className="health-muted">
                    {fmtDayShort(firstHistoryDay)} — {fmtDayShort(today)} · отметки по дням
                  </span>
                </div>
                <div className="health-history-legend">
                  <span className="health-legend-item">
                    <i className="health-legend-dot done" />
                    Выполнено
                  </span>
                  <span className="health-legend-item">
                    <i className="health-legend-dot missed" />
                    Пропуск
                  </span>
                  <span className="health-legend-item">
                    <i className="health-legend-dot off" />
                    Вне расписания
                  </span>
                </div>
              </div>
              <div
                className="health-history-scroll"
                role="group"
                aria-label="Теплокарта отметок за 30 дней"
              >
                <div className="health-history-grid">
                  <div className="health-history-row health-history-row-head" aria-hidden="true">
                    <span className="health-history-label" />
                    {history.map((iso, index) => (
                      <span
                        key={iso}
                        className={cn('health-history-tick', iso === today && 'today')}
                      >
                        {index % 5 === 0 || iso === today ? Number(iso.slice(8, 10)) : ''}
                      </span>
                    ))}
                  </div>
                  {activeForStats.map((habit) => (
                    <div
                      key={habit.id}
                      className="health-history-row"
                      data-history-habit={habit.id}
                    >
                      <button
                        type="button"
                        className={cn('health-history-label', `health-tone-${habit.color}`)}
                        title={habit.name}
                        onClick={() => openEditor({ mode: 'edit', habitId: habit.id })}
                      >
                        <i />
                        <span>{habit.name}</span>
                      </button>
                      {history.map((iso) => {
                        const state = habitDayState(habit, iso);
                        const label = `${habit.name}, ${fmtDayShort(iso)}: ${
                          state === 'done'
                            ? 'выполнено'
                            : state === 'missed'
                              ? 'не отмечено'
                              : 'не по расписанию'
                        }`;
                        return (
                          <span
                            key={iso}
                            className={cn(
                              'health-hcell',
                              `health-tone-${habit.color}`,
                              state === 'done' && 'done',
                              state === 'missed' && 'missed',
                              state === 'off' && 'off',
                              iso === today && 'today',
                            )}
                            data-date={iso}
                            data-state={state}
                            title={label}
                            role="img"
                            aria-label={label}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card className="health-habits-achievements" aria-label="Достижения и лучшие серии">
              <div className="health-card-head">
                <div>
                  <h3 className="health-card-title">Достижения и серии</h3>
                  <span className="health-muted">
                    Приверженность по расписанию и лучшие серии привычек
                  </span>
                </div>
              </div>
              <div className="health-ach-grid">
                <div className="health-ach-stats">
                  <div className="health-ach-stat" data-ach-stat="7d">
                    <div className="health-eyebrow">За 7 дней</div>
                    <div className="health-ach-num">
                      {avg7}
                      <small>%</small>
                    </div>
                    <HealthProgress value={avg7} tone="success" label="Приверженность за 7 дней" />
                    <span className="health-muted">средняя приверженность</span>
                  </div>
                  <div className="health-ach-stat" data-ach-stat="30d">
                    <div className="health-eyebrow">За 30 дней</div>
                    <div className="health-ach-num">
                      {avg30}
                      <small>%</small>
                    </div>
                    <HealthProgress
                      value={avg30}
                      tone="success"
                      label="Приверженность за 30 дней"
                    />
                    <span className="health-muted">
                      {activeForStats.length}{' '}
                      {plural(activeForStats.length, 'привычка', 'привычки', 'привычек')}
                    </span>
                  </div>
                </div>
                <div className="health-ach-list" aria-label="Лучшие серии">
                  {topHabits.map(({ habit, best, cur }) => (
                    <div
                      key={habit.id}
                      className={cn('health-ach-row', `health-tone-${habit.color}`)}
                      data-achievement={habit.id}
                    >
                      <span className="health-tile health-tile--sm">
                        <HabitIcon icon={habit.icon} className="h-4 w-4" />
                      </span>
                      <div className="health-ach-row-main">
                        <b>{habit.name}</b>
                        <HealthProgress
                          value={percentOf(best, maxBest)}
                          tone="tone"
                          label={`Лучшая серия: ${habit.name}`}
                        />
                        <span className="health-muted">
                          Лучшая серия: {best} {plural(best, 'день', 'дня', 'дней')} · сейчас {cur}
                        </span>
                      </div>
                      <span className="health-ach-best">
                        <b>{best}</b>
                        <small>{plural(best, 'день', 'дня', 'дней')}</small>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </>
        )}
      </>
    );
  }

  return (
    <HealthSectionFrame activeTab="habits" actions={actions}>
      <div className="health-stack">
        <HealthNotice notice={notice.notice} onDismiss={notice.clear} />
        {renderContent()}

        {editor ? (
          <HabitEditorDrawer
            key={`${editor.mode}-${editor.mode === 'edit' ? editor.habitId : 'new'}`}
            open
            mode={editor.mode}
            habit={editor.mode === 'edit' ? editingHabit : null}
            today={today}
            busy={saveMutation.isPending}
            restoring={
              archiveMutation.isPending &&
              archiveMutation.variables?.habit.id === (editor.mode === 'edit' ? editor.habitId : '')
            }
            error={editorError}
            onClose={() => {
              setEditor(null);
              setEditorError(null);
            }}
            onSave={(draft) =>
              saveMutation.mutate({
                mode: editor.mode,
                habitId: editor.mode === 'edit' ? editor.habitId : undefined,
                draft,
              })
            }
            onArchive={() => {
              if (editor.mode === 'edit' && editingHabit) askArchive(editingHabit);
            }}
            onRestore={() => {
              if (editor.mode === 'edit' && editingHabit) {
                archiveMutation.mutate({ habit: editingHabit, archived: false });
              }
            }}
          />
        ) : null}
      </div>
    </HealthSectionFrame>
  );
}

function percentOf(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((value / max) * 100)));
}
