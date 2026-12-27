import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { toRussianError } from '@/lib/error-messages';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type {
  HealthWorkoutDay,
  HealthWorkoutFocus,
  HealthWorkoutPreset,
  HealthWorkoutStatus,
} from '@nexter/contracts';
import {
  fetchHealthCatalog,
  fetchHealthWorkoutDay,
  fetchHealthWorkoutDays,
  rerollHealthWorkoutDay,
  setHealthWorkoutPreset,
  setHealthWorkoutStatus,
  toggleHealthWorkoutItem,
} from './health-api';
import { dow, fmtDateRange, fmtDayMonth, fmtDayShort, weekDays, weekdayFull } from './health-dates';
import { useHealthDaySelection, useHealthToday } from './health-today';
import { formatNumber, percent, plural } from './health-format';
import { HealthIcon } from './health-icons';
import { healthKeys } from './health-queries';
import {
  HealthDayNav,
  HealthNotice,
  HealthProgress,
  WORKOUT_FOCUS_ICON,
  WORKOUT_FOCUS_LABEL,
  WORKOUT_FOCUS_TONE,
  WORKOUT_STATUS_LABEL,
  useHealthNotice,
} from './health-ui';
import { HealthSectionFrame } from './health-frame';
import { resolveLightActivityPresets } from './health-workout-helpers';
import {
  WorkoutLibraryDrawer,
  WorkoutPresetDrawer,
  workoutItemDetail,
} from './health-workout-drawers';
import { cn } from '@/lib/utils';

type WorkoutDrawer =
  | { type: 'library' }
  | { type: 'preset'; presetId: string; backToLibrary: boolean; light: boolean }
  | null;

const RECOVERY_TIPS: ReadonlyArray<{
  icon: 'drop' | 'moon' | 'walk' | 'stretch';
  tone: string;
  title: string;
  text: string;
}> = [
  { icon: 'drop', tone: 'ice', title: 'Вода', text: '2 л в течение дня' },
  { icon: 'moon', tone: 'lav', title: 'Сон', text: '7–8 часов' },
  { icon: 'walk', tone: 'sage', title: 'Прогулка', text: '20–30 минут спокойным шагом' },
  { icon: 'stretch', tone: 'peach', title: 'Растяжка', text: '5–10 минут перед сном' },
];

interface WeekDayCell {
  date: string;
  preset: HealthWorkoutPreset | null;
  isRest: boolean;
  isLight: boolean;
  status: HealthWorkoutStatus;
  focusLabel: string;
  state: 'done' | 'skipped' | 'rest' | 'planned';
}

function patternFocus(
  pattern: ReadonlyArray<{ weekday: number; focus: HealthWorkoutFocus }>,
  iso: string,
): HealthWorkoutFocus {
  const entry = pattern.find((item) => item.weekday === dow(iso));
  return entry?.focus ?? 'rest';
}

export function HealthWorkoutsPage() {
  const queryClient = useQueryClient();
  const today = useHealthToday();
  const [date, setDate] = useHealthDaySelection();
  const [drawer, setDrawer] = useState<WorkoutDrawer>(null);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const notice = useHealthNotice();

  const weekStart = weekDays(date)[0]!;
  const weekEnd = weekDays(date)[6]!;

  const catalogQuery = useQuery({
    queryKey: healthKeys.catalog,
    queryFn: fetchHealthCatalog,
    staleTime: 5 * 60_000,
  });
  const dayQuery = useQuery({
    queryKey: healthKeys.workoutDay(date),
    queryFn: () => fetchHealthWorkoutDay(date),
    placeholderData: (previous) => previous,
  });
  const weekQuery = useQuery({
    queryKey: healthKeys.workoutWeek(weekStart),
    queryFn: () => fetchHealthWorkoutDays(weekStart, weekEnd),
    placeholderData: (previous) => previous,
  });

  const catalog = catalogQuery.data ?? null;
  const day = dayQuery.data ?? null;
  const presetById = useMemo(
    () => new Map((catalog?.workoutPresets ?? []).map((preset) => [preset.id, preset])),
    [catalog],
  );
  const weekByDate = useMemo(
    () => new Map((weekQuery.data?.data ?? []).map((item) => [item.date, item])),
    [weekQuery.data],
  );
  const pattern = catalog?.weeklyPattern ?? [];
  const days: WeekDayCell[] = weekDays(date).map((iso) => {
    const cell = weekByDate.get(iso);
    const preset = cell?.presetId ? (presetById.get(cell.presetId) ?? null) : null;
    const isRest = cell?.isRest ?? false;
    const isLight = cell?.isLight ?? false;
    const status: HealthWorkoutStatus = cell?.status ?? 'planned';
    const focus = preset?.focus ?? patternFocus(pattern, iso);
    const focusLabel = preset
      ? isLight || preset.focus === 'rest'
        ? 'Лёгкая'
        : (WORKOUT_FOCUS_LABEL[preset.focus] ?? preset.focusLabel)
      : isRest
        ? 'Отдых'
        : WORKOUT_FOCUS_LABEL[focus];
    const state: WeekDayCell['state'] =
      status === 'done' ? 'done' : status === 'skipped' ? 'skipped' : isRest ? 'rest' : 'planned';
    return { date: iso, preset, isRest, isLight, status, focusLabel, state };
  });

  function storeDay(next: HealthWorkoutDay): void {
    queryClient.setQueryData(healthKeys.workoutDay(next.date), next);
    void queryClient.invalidateQueries({ queryKey: ['health', 'workout-week'] });
    void queryClient.invalidateQueries({ queryKey: ['health', 'statistics'] });
  }

  const rerollMutation = useMutation({
    mutationFn: () => rerollHealthWorkoutDay(date),
    onSuccess: (next) => {
      storeDay(next);
      const preset = next.presetId ? presetById.get(next.presetId) : null;
      notice.showSuccess(
        preset
          ? `${next.isLight ? 'Лёгкая тренировка' : 'Другое предложение'}: ${preset.title}`
          : 'Тренировка обновлена',
      );
    },
    onError: (error) => notice.showError(toRussianError(error, 'Не удалось подобрать тренировку')),
  });

  const presetMutation = useMutation({
    mutationFn: (variables: { presetId: string; light: boolean }) =>
      setHealthWorkoutPreset(date, { presetId: variables.presetId, light: variables.light }),
    onSuccess: (next, variables) => {
      storeDay(next);
      const preset = presetById.get(variables.presetId);
      setDrawerError(null);
      setDrawer(null);
      notice.showSuccess(`${fmtDayShort(date)}: ${preset?.title ?? 'тренировка выбрана'}`);
    },
    onError: (error) => {
      const message = toRussianError(error, 'Не удалось выбрать тренировку');
      if (drawer && drawer.type === 'preset') setDrawerError(message);
      else notice.showError(message);
    },
  });

  const statusMutation = useMutation({
    mutationFn: (status: HealthWorkoutStatus) => setHealthWorkoutStatus(date, { status }),
    onSuccess: (next, status) => {
      storeDay(next);
      notice.showSuccess(
        status === 'done'
          ? 'Тренировка завершена'
          : status === 'skipped'
            ? 'Тренировка пропущена'
            : 'Тренировка возвращена в план',
      );
    },
    onError: (error) =>
      notice.showError(toRussianError(error, 'Не удалось обновить статус тренировки')),
  });

  const itemMutation = useMutation({
    mutationFn: (variables: { itemId: string; done: boolean }) =>
      toggleHealthWorkoutItem(date, variables.itemId, { done: variables.done }),
    onSuccess: (next) => storeDay(next),
    onError: (error) => notice.showError(toRussianError(error, 'Не удалось обновить упражнение')),
  });

  const pendingItemId = itemMutation.isPending ? (itemMutation.variables?.itemId ?? null) : null;
  const rerollPending = rerollMutation.isPending;
  const presetPending = presetMutation.isPending;
  const statusPending = statusMutation.isPending;
  const dayLocked = day?.status === 'done' || day?.status === 'skipped';
  const isFuture = date > today;

  const loading = catalogQuery.isPending || dayQuery.isPending || weekQuery.isPending;
  const loadError = catalogQuery.error ?? dayQuery.error ?? weekQuery.error;
  const weekLoading = catalogQuery.isPending || (weekQuery.isPending && !weekQuery.data);
  const lockedTitle = 'Тренировка уже отмечена — сначала верните её в план';

  function retryAll(): void {
    if (catalogQuery.isError) void catalogQuery.refetch();
    if (dayQuery.isError) void dayQuery.refetch();
    if (weekQuery.isError) void weekQuery.refetch();
  }

  const actions = (
    <Button
      variant="secondary"
      disabled={!catalog}
      onClick={() => {
        setDrawerError(null);
        setDrawer({ type: 'library' });
      }}
    >
      <HealthIcon name="layers" />
      Все тренировки
    </Button>
  );

  function openPreset(presetId: string, backToLibrary: boolean, light?: boolean): void {
    const preset = presetById.get(presetId);
    setDrawerError(null);
    setDrawer({
      type: 'preset',
      presetId,
      backToLibrary,
      light: light ?? (preset?.focus === 'rest' || preset?.focus === 'mobility'),
    });
  }

  function renderContent() {
    if (loading) return <LoadingRows rows={6} />;
    if (loadError || !catalog || !day) {
      return (
        <ErrorState
          message={toRussianError(loadError, 'Не удалось загрузить тренировки')}
          onRetry={retryAll}
        />
      );
    }

    const currentPreset = day.presetId ? (presetById.get(day.presetId) ?? null) : null;
    const isLightDay = day.isLight || (currentPreset ? currentPreset.focus === 'rest' : false);
    const locked = dayLocked;

    // Week summary (Mon–Sun) from resolved week data.
    let weekDone = 0;
    let weekPlanned = 0;
    let weekSkipped = 0;
    let weekMinutes = 0;
    let weekKcal = 0;
    days.forEach((cell) => {
      const fallbackFocus = patternFocus(pattern, cell.date);
      const planned = cell.preset !== null || (!cell.isRest && fallbackFocus !== 'rest');
      if (planned) weekPlanned += 1;
      if (cell.status === 'done') {
        weekDone += 1;
        if (cell.preset) {
          weekMinutes += cell.preset.durationMin;
          weekKcal += cell.preset.kcal;
        }
      }
      if (cell.status === 'skipped') weekSkipped += 1;
    });
    const weekPct = weekPlanned ? Math.min(100, Math.round((weekDone / weekPlanned) * 100)) : 0;
    const allDone = weekPlanned > 0 && weekDone >= weekPlanned;
    const weekNote = weekSkipped
      ? `Пропущено: ${weekSkipped} · ${
          allDone ? 'план недели выполнен' : `осталось ${Math.max(0, weekPlanned - weekDone)}`
        }`
      : allDone
        ? 'План недели выполнен'
        : weekPlanned
          ? `Осталось выполнить: ${Math.max(0, weekPlanned - weekDone)}`
          : 'Тренировок на неделе нет';

    const lightPresets = resolveLightActivityPresets(catalog.workoutPresets);

    const presetDrawer = drawer?.type === 'preset' ? drawer : null;
    const presetDrawerData = presetDrawer ? (presetById.get(presetDrawer.presetId) ?? null) : null;

    const updateStatus = (status: HealthWorkoutStatus) => {
      if (statusPending) return;
      if (isFuture && status !== 'planned') return;
      statusMutation.mutate(status);
    };

    return (
      <>
        {!currentPreset ? (
          <>
            <Card className="health-workout-rest">
              <div className="health-workout-rest-main">
                <span className="health-rest-icon">
                  <HealthIcon name="moon" className="h-7 w-7" />
                </span>
                <div className="min-w-0">
                  <div className="health-eyebrow">{weekdayFull(date)} · день восстановления</div>
                  <h2 className="health-section-title">Отдых и восстановление</h2>
                  <p className="health-workout-desc">
                    По недельному плану сегодня отдых. Можно выбрать лёгкую тренировку — растяжку
                    или мобильность — либо оставить день полностью восстановительным.
                  </p>
                  <div className="health-tag-row health-rest-tips">
                    <span className="health-tag">
                      <HealthIcon name="drop" className="h-3 w-3" /> вода 2 л
                    </span>
                    <span className="health-tag">
                      <HealthIcon name="moon" className="h-3 w-3" /> сон 7–8 часов
                    </span>
                    <span className="health-tag">
                      <HealthIcon name="walk" className="h-3 w-3" /> спокойная прогулка
                    </span>
                  </div>
                  <div className="health-card-actions">
                    <Button
                      variant="primary"
                      disabled={rerollPending || dayLocked}
                      title={dayLocked ? lockedTitle : undefined}
                      onClick={() => {
                        if (rerollPending || dayLocked) return;
                        rerollMutation.mutate();
                      }}
                    >
                      <HealthIcon name="stretch" />
                      Выбрать лёгкую тренировку
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setDrawerError(null);
                        setDrawer({ type: 'library' });
                      }}
                    >
                      <HealthIcon name="layers" />
                      Все тренировки
                    </Button>
                  </div>
                </div>
              </div>
            </Card>

            <Card
              className="health-week-summary"
              aria-label="Итоги недели"
              data-week-summary="true"
            >
              <div className="health-week-sum-head">
                <div>
                  <h3 className="health-card-title">Итоги недели</h3>
                  <span className="health-muted">
                    {fmtDateRange(weekStart, weekEnd)} · по недельному плану
                  </span>
                </div>
                <Badge tone={allDone ? 'success' : 'info'}>
                  {weekDone} из {weekPlanned}{' '}
                  {plural(weekPlanned, 'тренировка', 'тренировки', 'тренировок')}
                </Badge>
              </div>
              <div className="health-week-sum-body">
                <div className="health-week-sum-main">
                  <div className="health-week-sum-progress">
                    <span>
                      Выполнено {weekDone} из {weekPlanned}
                    </span>
                    <b>{weekPct}%</b>
                  </div>
                  <HealthProgress value={weekPct} tone="peach" label="Выполнение плана недели" />
                  <div className="health-muted">{weekNote}</div>
                </div>
                <div className="health-week-sum-stats">
                  <div className="health-stat-tile" data-week-stat="done">
                    <span>
                      <HealthIcon name="check" className="h-3.5 w-3.5" /> Выполнено
                    </span>
                    <b>{weekDone}</b>
                  </div>
                  <div className="health-stat-tile" data-week-stat="planned">
                    <span>
                      <HealthIcon name="calendar" className="h-3.5 w-3.5" /> В плане
                    </span>
                    <b>{weekPlanned}</b>
                  </div>
                  <div className="health-stat-tile" data-week-stat="minutes">
                    <span>
                      <HealthIcon name="clock" className="h-3.5 w-3.5" /> Минуты
                    </span>
                    <b>{formatNumber(weekMinutes, 0)} мин</b>
                  </div>
                  <div className="health-stat-tile" data-week-stat="kcal">
                    <span>
                      <HealthIcon name="flame" className="h-3.5 w-3.5" /> Калории
                    </span>
                    <b>{formatNumber(weekKcal, 0)} ккал</b>
                  </div>
                </div>
              </div>
            </Card>

            {lightPresets.length ? (
              <section aria-label="Лёгкая активность на сегодня">
                <div className="health-section-head">
                  <div>
                    <h3 className="health-card-title">Лёгкая активность на сегодня</h3>
                    <span className="health-muted">Спокойная нагрузка вместо полного отдыха</span>
                  </div>
                </div>
                <div className="health-light-grid">
                  {lightPresets.map((preset) => (
                    <Card
                      key={preset.id}
                      className={cn(
                        'health-light-card',
                        `health-tone-${WORKOUT_FOCUS_TONE[preset.focus]}`,
                      )}
                      data-light-preset={preset.id}
                    >
                      <div className="health-light-head">
                        <span className="health-tile health-tile--md">
                          <HealthIcon
                            name={WORKOUT_FOCUS_ICON[preset.focus] ?? 'walk'}
                            className="h-5 w-5"
                          />
                        </span>
                        <div className="health-light-text">
                          <b>{preset.title}</b>
                          <span className="health-muted">
                            {preset.focusLabel} · {preset.levelLabel}
                          </span>
                        </div>
                      </div>
                      <div className="health-light-facts">
                        <span>
                          <HealthIcon name="clock" className="h-3.5 w-3.5" />
                          {formatNumber(preset.durationMin, 0)} мин
                        </span>
                        <span>
                          <HealthIcon name="flame" className="h-3.5 w-3.5" />
                          {formatNumber(preset.kcal, 0)} ккал
                        </span>
                        <span>
                          <HealthIcon name="dumbbell" className="h-3.5 w-3.5" />
                          {preset.equipment.join(' · ') || 'без снаряжения'}
                        </span>
                      </div>
                      <div className="health-card-actions">
                        <Button variant="ghost" onClick={() => openPreset(preset.id, false, true)}>
                          Подробнее
                        </Button>
                        <span className="health-spacer" />
                        <Button
                          variant="info"
                          disabled={presetPending || dayLocked}
                          title={dayLocked ? lockedTitle : undefined}
                          onClick={() => {
                            if (presetPending || dayLocked) return;
                            presetMutation.mutate({ presetId: preset.id, light: true });
                          }}
                        >
                          <HealthIcon name="check" />
                          Выбрать
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              </section>
            ) : null}

            <section aria-label="Советы по восстановлению">
              <div className="health-section-head">
                <div>
                  <h3 className="health-card-title">Восстановление сегодня</h3>
                  <span className="health-muted">Простые привычки для дня отдыха</span>
                </div>
              </div>
              <div className="health-recovery-grid">
                {RECOVERY_TIPS.map((tip) => (
                  <Card
                    key={tip.title}
                    className={cn('health-recovery-card', `health-tone-${tip.tone}`)}
                  >
                    <span className="health-tile health-tile--md">
                      <HealthIcon name={tip.icon} className="h-5 w-5" />
                    </span>
                    <div className="health-recovery-text">
                      <b>{tip.title}</b>
                      <span className="health-muted">{tip.text}</span>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          </>
        ) : (
          <>
            <Card
              className={cn(
                'health-workout-hero',
                `health-tone-${WORKOUT_FOCUS_TONE[currentPreset.focus] ?? 'sage'}`,
                isLightDay && 'is-light',
              )}
              data-preset-id={currentPreset.id}
            >
              <div className="health-workout-hero-top">
                <span className="health-tile health-tile--xl">
                  <HealthIcon
                    name={WORKOUT_FOCUS_ICON[currentPreset.focus] ?? 'dumbbell'}
                    className="h-6 w-6"
                  />
                </span>
                <div className="health-workout-head-text">
                  <div className="health-tag-row">
                    <Badge tone="info">
                      {isLightDay ? 'Лёгкая тренировка' : currentPreset.focusLabel}
                    </Badge>
                    <Badge tone="neutral">{currentPreset.levelLabel}</Badge>
                    {isLightDay ? <Badge tone="success">Восстановление</Badge> : null}
                  </div>
                  <h2 className="health-section-title">{currentPreset.title}</h2>
                </div>
              </div>
              <p className="health-workout-desc">{currentPreset.description}</p>
              <div className="health-workout-facts">
                <span className="health-fact">
                  <HealthIcon name="clock" className="h-3.5 w-3.5" />
                  {formatNumber(currentPreset.durationMin, 0)} мин
                </span>
                <span className="health-fact">
                  <HealthIcon name="flame" className="h-3.5 w-3.5" />
                  {formatNumber(currentPreset.kcal, 0)} ккал
                </span>
                <span className="health-fact">
                  <HealthIcon name="target" className="h-3.5 w-3.5" />
                  {currentPreset.levelLabel}
                </span>
                <span className="health-fact">
                  <HealthIcon name="dumbbell" className="h-3.5 w-3.5" />
                  {currentPreset.equipment.join(' · ') || 'Без снаряжения'}
                </span>
              </div>
              {currentPreset.tips.length ? (
                <ul className="health-tips-list">
                  {currentPreset.tips.map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              ) : null}
            </Card>

            {(() => {
              const preset = currentPreset;
              const items = preset.items;
              const doneCount = items.filter((item) => Boolean(day.itemsDone[item.id])).length;
              const pct = percent(doneCount, items.length);
              const status = day.status;
              return (
                <Card
                  className={cn('health-workout-checklist', `status-${status}`)}
                  aria-label="Чек-лист упражнений"
                >
                  <div className="health-checklist-head">
                    <div>
                      <h3 className="health-card-title">Упражнения</h3>
                      <span className="health-muted">
                        {doneCount} из {items.length}{' '}
                        {plural(items.length, 'упражнение', 'упражнения', 'упражнений')} · {pct}%
                      </span>
                    </div>
                    <Badge
                      tone={
                        status === 'done' ? 'success' : status === 'skipped' ? 'neutral' : 'info'
                      }
                    >
                      {WORKOUT_STATUS_LABEL[status]}
                    </Badge>
                  </div>
                  <HealthProgress value={pct} tone="peach" label="Выполнение упражнений" />
                  <div className="health-check-list">
                    {items.length === 0 ? (
                      <div className="health-empty-inline">Упражнения не заданы.</div>
                    ) : (
                      items.map((item) => {
                        const done = Boolean(day.itemsDone[item.id]);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className={cn(
                              'health-check-row',
                              done && 'done',
                              locked && 'is-locked',
                            )}
                            data-item-id={item.id}
                            aria-pressed={done}
                            aria-disabled={
                              locked || isFuture || pendingItemId === item.id || undefined
                            }
                            disabled={locked || isFuture || pendingItemId === item.id}
                            title={
                              isFuture
                                ? 'Будущий день — только планирование'
                                : locked
                                  ? lockedTitle
                                  : undefined
                            }
                            onClick={() => {
                              if (locked || isFuture || pendingItemId === item.id) return;
                              itemMutation.mutate({ itemId: item.id, done: !done });
                            }}
                          >
                            <span className="health-check-box">
                              {done ? <HealthIcon name="check" className="h-3.5 w-3.5" /> : null}
                            </span>
                            <span className="health-check-main">
                              <b>{item.title}</b>
                              {item.note ? <small>{item.note}</small> : null}
                            </span>
                            <span className="health-check-value">{workoutItemDetail(item)}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                  <div className="health-card-actions">
                    <Button
                      variant={status === 'done' ? 'info' : 'primary'}
                      disabled={status === 'done' || statusPending || isFuture}
                      title={isFuture ? 'Будущий день — только планирование' : undefined}
                      onClick={() => updateStatus('done')}
                    >
                      <HealthIcon name="check" />
                      {status === 'done' ? 'Тренировка выполнена' : 'Завершить тренировку'}
                    </Button>
                    {status === 'planned' ? (
                      <Button
                        variant="ghost"
                        disabled={statusPending || isFuture}
                        title={isFuture ? 'Будущий день — только планирование' : undefined}
                        onClick={() => updateStatus('skipped')}
                      >
                        Пропустить
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        disabled={statusPending}
                        onClick={() => updateStatus('planned')}
                      >
                        Вернуть в план
                      </Button>
                    )}
                    <span className="health-spacer" />
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setDrawerError(null);
                        setDrawer({ type: 'library' });
                      }}
                    >
                      <HealthIcon name="layers" />
                      Все тренировки
                    </Button>
                  </div>
                </Card>
              );
            })()}
          </>
        )}

        <div className="health-soft-note">
          <HealthIcon name="info" className="h-4 w-4" />
          <span>
            Расписание и рекомендации носят справочный характер и не являются медицинской
            консультацией. При самочувствии ниже обычного выберите отдых.
          </span>
        </div>

        <WorkoutLibraryDrawer
          key={`workout-library-${drawer?.type === 'library' ? 'open' : 'closed'}`}
          open={drawer?.type === 'library'}
          catalog={catalog}
          onClose={() => {
            setDrawerError(null);
            setDrawer(null);
          }}
          onOpenPreset={(presetId) => openPreset(presetId, true)}
        />

        <WorkoutPresetDrawer
          open={presetDrawer !== null}
          preset={presetDrawerData}
          backToLibrary={presetDrawer?.backToLibrary ?? false}
          light={presetDrawer?.light ?? false}
          busy={presetPending}
          error={drawerError}
          onClose={() => {
            setDrawerError(null);
            setDrawer(null);
          }}
          onBackToLibrary={() => {
            setDrawerError(null);
            setDrawer({ type: 'library' });
          }}
          onLightChange={(next) => {
            if (presetPending) return;
            if (presetDrawer) setDrawer({ ...presetDrawer, light: next });
          }}
          onPutOnDay={(preset) => {
            if (presetPending || dayLocked) return;
            setDrawerError(null);
            presetMutation.mutate({ presetId: preset.id, light: presetDrawer?.light ?? false });
          }}
        />
      </>
    );
  }

  return (
    <HealthSectionFrame activeTab="workouts" actions={actions}>
      <div className="health-stack">
        <HealthNotice notice={notice.notice} onDismiss={notice.clear} />
        <div className="health-toolbar-row">
          <HealthDayNav date={date} today={today} onChange={setDate} />
          <div className="health-toolbar-actions">
            {isFuture ? (
              <span className="health-future-note" data-health-future-note="true">
                <HealthIcon name="info" className="h-3.5 w-3.5" />
                Будущий день — только планирование
              </span>
            ) : null}
            <Button
              variant="secondary"
              disabled={loading || rerollPending || dayLocked || !day}
              title={dayLocked ? lockedTitle : undefined}
              onClick={() => {
                if (rerollPending || dayLocked) return;
                rerollMutation.mutate();
              }}
            >
              <HealthIcon name="refresh" />
              {rerollPending ? 'Подбираю…' : 'Другое предложение'}
            </Button>
            <Button
              variant="secondary"
              disabled={loading || presetPending || dayLocked || !catalog || !day}
              title={dayLocked ? lockedTitle : undefined}
              onClick={() => {
                setDrawerError(null);
                setDrawer({ type: 'library' });
              }}
            >
              Заменить
            </Button>
          </div>
        </div>
        {weekLoading ? (
          <section className="health-week-strip" aria-label="Неделя тренировок" aria-busy="true">
            {Array.from({ length: 7 }).map((_, index) => (
              <span
                key={index}
                className="health-week-day health-week-skeleton"
                aria-hidden="true"
              />
            ))}
          </section>
        ) : catalog ? (
          <section
            className="health-week-strip"
            aria-label="Неделя тренировок"
            aria-busy={loading || undefined}
          >
            {days.map((cell) => (
              <button
                key={cell.date}
                type="button"
                className={cn(
                  'health-week-day',
                  `state-${cell.state}`,
                  cell.date === date && 'selected',
                  cell.date === today && 'today',
                )}
                aria-pressed={cell.date === date}
                aria-label={`${fmtDayMonth(cell.date)}: ${cell.focusLabel}, ${
                  cell.status === 'done'
                    ? 'выполнено'
                    : cell.status === 'skipped'
                      ? 'пропущено'
                      : cell.isRest && !cell.preset
                        ? 'отдых'
                        : 'план'
                }`}
                onClick={() => setDate(cell.date)}
              >
                <span className="health-week-weekday">
                  {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'][(dow(cell.date) + 6) % 7]}
                </span>
                <span className="health-week-num">{Number(cell.date.slice(8, 10))}</span>
                <span className="health-week-dot">
                  {cell.status === 'done' ? <HealthIcon name="check" className="h-3 w-3" /> : null}
                </span>
                <span className="health-week-focus">{cell.focusLabel}</span>
              </button>
            ))}
          </section>
        ) : null}
        {renderContent()}
      </div>
    </HealthSectionFrame>
  );
}
