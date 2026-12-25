import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { toRussianError } from '@/lib/error-messages';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type {
  HealthCircumferenceStat,
  HealthMeasurement,
  HealthPeriod,
  HealthStatistics,
} from '@nexter/contracts';
import {
  fetchHealthMeasurements,
  fetchHealthProfile,
  fetchHealthStatistics,
  updateHealthMeasurement,
  updateHealthProfile,
  upsertHealthMeasurement,
} from './health-api';
import { buildSleepChart, buildWeightChart } from './health-charts';
import { daysBetween, fmtDateDots, fmtDayShort, todayIso } from './health-dates';
import { formatNumber, formatSigned, percent, plural } from './health-format';
import { HealthIcon } from './health-icons';
import {
  GoalsDrawer,
  MeasurementDrawer,
  type MeasurementSubmit,
} from './health-measurement-drawers';
import { healthKeys } from './health-queries';
import { HealthProgress, HealthNotice, useHealthNotice } from './health-ui';
import { HealthSectionFrame } from './health-frame';
import { cn } from '@/lib/utils';

const PERIODS: ReadonlyArray<{ value: HealthPeriod; label: string }> = [
  { value: '7d', label: '7д' },
  { value: '30d', label: '30д' },
  { value: '90d', label: '90д' },
  { value: 'year', label: 'Год' },
  { value: 'all', label: 'Всё время' },
];

type StatisticsDrawer =
  | { type: 'measurement'; existing: HealthMeasurement | null; initialDate: string; keyId: string }
  | { type: 'goals' }
  | null;

function deltaClass(delta: number | null, positiveWhenDown = false): string {
  if (delta === null || Math.abs(delta) < 1e-9) return 'health-delta health-delta--muted';
  const positive = positiveWhenDown ? delta < 0 : delta > 0;
  return cn('health-delta', positive ? 'is-positive' : 'is-negative');
}

function rangeDayCount(range: HealthStatistics['range']): number {
  return Math.max(1, daysBetween(range.start, range.end) + 1);
}

function WeightChart({ stats }: { stats: HealthStatistics }) {
  const geometry = useMemo(
    () => buildWeightChart(stats.weight.series, stats.weight.goal, 640, 206),
    [stats.weight.series, stats.weight.goal],
  );
  if (!geometry) {
    return (
      <div className="health-chart-empty">
        <HealthIcon name="scale" className="h-6 w-6" />
        <b>Нет данных о весе</b>
        <span>Добавьте замер за выбранный период, чтобы увидеть динамику.</span>
      </div>
    );
  }

  const last = geometry.points[geometry.points.length - 1]!;
  return (
    <svg
      className="health-chart-svg"
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      role="img"
      aria-label={`График веса: ${formatNumber(last.value, 1)} кг к ${geometry.lastLabel}, цель ${formatNumber(stats.weight.goal, 1)} кг`}
    >
      <line
        className="health-chart-grid"
        x1={geometry.padLeft}
        y1={geometry.padTop}
        x2={geometry.width - geometry.padRight}
        y2={geometry.padTop}
      />
      <line
        className="health-chart-grid"
        x1={geometry.padLeft}
        y1={geometry.padTop + (geometry.height - geometry.padTop - geometry.padBottom) / 2}
        x2={geometry.width - geometry.padRight}
        y2={geometry.padTop + (geometry.height - geometry.padTop - geometry.padBottom) / 2}
      />
      <line
        className="health-chart-grid"
        x1={geometry.padLeft}
        y1={geometry.height - geometry.padBottom}
        x2={geometry.width - geometry.padRight}
        y2={geometry.height - geometry.padBottom}
      />
      {geometry.yTicks.map((tick) => (
        <text
          key={`y-${tick.value.toFixed(2)}`}
          x={geometry.padLeft - 8}
          y={tick.y}
          textAnchor="end"
          className="health-chart-tick"
        >
          {formatNumber(tick.value, 1)}
        </text>
      ))}
      {geometry.xTicks.map((tick, index) => (
        <text
          key={`x-${tick.label}-${index}`}
          x={tick.x}
          y={geometry.height - 8}
          textAnchor={tick.anchor}
          className="health-chart-tick health-chart-tick--month"
        >
          {tick.label}
        </text>
      ))}
      <path className="health-chart-area" d={geometry.areaPath} />
      <path className="health-chart-line" d={geometry.linePath} />
      <line
        className="health-chart-goal-line"
        x1={geometry.padLeft}
        y1={geometry.goalY}
        x2={geometry.width - geometry.padRight}
        y2={geometry.goalY}
      />
      <rect
        className="health-chart-goal-bg"
        x={geometry.width - geometry.padRight - 92}
        y={geometry.goalY - 17}
        width={90}
        height={14}
        rx={4}
      />
      <text
        className="health-chart-goal"
        x={geometry.width - geometry.padRight - 4}
        y={geometry.goalY - 6}
        textAnchor="end"
      >
        {geometry.goalLabel}
      </text>
      {geometry.dots.map((dot) => (
        <circle
          key={dot.date}
          className={dot.last ? 'health-chart-dot health-chart-dot--last' : 'health-chart-dot'}
          cx={dot.x}
          cy={dot.y}
          r={dot.r}
        />
      ))}
    </svg>
  );
}

function SleepChart({ stats }: { stats: HealthStatistics }) {
  const geometry = useMemo(
    () => buildSleepChart(stats.sleep.series, stats.sleep.goal, 640, 206),
    [stats.sleep.series, stats.sleep.goal],
  );
  if (!geometry) {
    return (
      <div className="health-chart-empty">
        <HealthIcon name="moon" className="h-6 w-6" />
        <b>Нет данных о сне</b>
        <span>Укажите сон в замере, чтобы увидеть график по дням.</span>
      </div>
    );
  }

  return (
    <svg
      className="health-chart-svg"
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      role="img"
      aria-label={`График сна: средний ${formatNumber(geometry.average, 1)} ч, цель ${formatNumber(stats.sleep.goal, 1)} ч`}
    >
      <line
        className="health-chart-grid"
        x1={geometry.padLeft}
        y1={geometry.padTop}
        x2={geometry.width - geometry.padRight}
        y2={geometry.padTop}
      />
      <line
        className="health-chart-grid"
        x1={geometry.padLeft}
        y1={geometry.padTop + (geometry.height - geometry.padTop - geometry.padBottom) / 2}
        x2={geometry.width - geometry.padRight}
        y2={geometry.padTop + (geometry.height - geometry.padTop - geometry.padBottom) / 2}
      />
      <line
        className="health-chart-grid"
        x1={geometry.padLeft}
        y1={geometry.height - geometry.padBottom}
        x2={geometry.width - geometry.padRight}
        y2={geometry.height - geometry.padBottom}
      />
      {geometry.yTicks.map((tick) => (
        <text
          key={`y-${tick.value.toFixed(2)}`}
          x={geometry.padLeft - 8}
          y={tick.y}
          textAnchor="end"
          className="health-chart-tick"
        >
          {formatNumber(tick.value, 1)}
        </text>
      ))}
      {geometry.xTicks.map((tick, index) => (
        <text
          key={`x-${tick.label}-${index}`}
          x={tick.x}
          y={geometry.height - 8}
          textAnchor={tick.anchor}
          className="health-chart-tick health-chart-tick--month"
        >
          {tick.label}
        </text>
      ))}
      {geometry.bars.map((bar) => (
        <rect
          key={bar.label}
          className={bar.last ? 'health-chart-bar is-last' : 'health-chart-bar'}
          x={bar.x}
          y={bar.y}
          width={bar.width}
          height={bar.height}
          rx={Math.min(3, bar.width / 2)}
        />
      ))}
      <line
        className="health-chart-goal-line"
        x1={geometry.padLeft}
        y1={geometry.goalY}
        x2={geometry.width - geometry.padRight}
        y2={geometry.goalY}
      />
      <rect
        className="health-chart-goal-bg"
        x={geometry.width - geometry.padRight - 76}
        y={geometry.goalY - 17}
        width={74}
        height={14}
        rx={4}
      />
      <text
        className="health-chart-goal"
        x={geometry.width - geometry.padRight - 4}
        y={geometry.goalY - 6}
        textAnchor="end"
      >
        {geometry.goalLabel}
      </text>
    </svg>
  );
}

function CircumferenceRows({ rows }: { rows: readonly HealthCircumferenceStat[] }) {
  return (
    <div className="health-circ-rows">
      {rows.map((row) => (
        <div className="health-circ-row" key={row.key} data-circ-key={row.key}>
          <span className="health-circ-label">{row.label}</span>
          <span className="health-circ-val">
            {row.current === null ? '—' : `${formatNumber(row.current, 0)} см`}
          </span>
          {row.delta !== null ? (
            <span className={deltaClass(row.delta, true)}>{formatSigned(row.delta, 1)}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function HealthStatisticsPage() {
  const queryClient = useQueryClient();
  const today = todayIso();
  const [period, setPeriod] = useState<HealthPeriod>('30d');
  const [drawer, setDrawer] = useState<StatisticsDrawer>(null);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const notice = useHealthNotice();

  const statsQuery = useQuery({
    queryKey: healthKeys.statistics(period),
    queryFn: () => fetchHealthStatistics(period),
  });
  const measurementsQuery = useQuery({
    queryKey: healthKeys.measurements,
    queryFn: fetchHealthMeasurements,
  });
  const profileQuery = useQuery({
    queryKey: healthKeys.profile,
    queryFn: fetchHealthProfile,
    staleTime: 30_000,
  });

  const measurements = measurementsQuery.data?.data ?? [];
  const byDate = useMemo(
    () => new Map(measurements.map((item) => [item.date, item])),
    [measurements],
  );

  const measurementMutation = useMutation({
    mutationFn: async (submit: MeasurementSubmit) => {
      if (submit.mode === 'put') {
        return upsertHealthMeasurement(submit.date, submit.body);
      }
      return updateHealthMeasurement(submit.originalDate, submit.body);
    },
    onSuccess: (saved, variables) => {
      void queryClient.invalidateQueries({ queryKey: healthKeys.measurements });
      void queryClient.invalidateQueries({ queryKey: healthKeys.allStatistics });
      setDrawerError(null);
      setDrawer(null);
      notice.showSuccess(
        variables.mode === 'patch'
          ? `Замер перенесён на ${fmtDayShort(saved.date)} и сохранён`
          : `Замер за ${fmtDayShort(saved.date)} сохранён`,
      );
    },
    onError: (error) => {
      setDrawerError(toRussianError(error, 'Не удалось сохранить замер'));
    },
  });

  const profileMutation = useMutation({
    mutationFn: updateHealthProfile,
    onSuccess: (saved) => {
      queryClient.setQueryData(healthKeys.profile, saved);
      void queryClient.invalidateQueries({ queryKey: healthKeys.allStatistics });
      setDrawerError(null);
      setDrawer(null);
      notice.showSuccess('Цели сохранены');
    },
    onError: (error) => {
      setDrawerError(toRussianError(error, 'Не удалось сохранить цели'));
    },
  });

  const stats = statsQuery.data ?? null;
  const profile = profileQuery.data ?? null;
  const loading = statsQuery.isPending || measurementsQuery.isPending || profileQuery.isPending;
  const loadError = statsQuery.error ?? measurementsQuery.error ?? profileQuery.error;

  function retryAll(): void {
    if (statsQuery.isError) void statsQuery.refetch();
    if (measurementsQuery.isError) void measurementsQuery.refetch();
    if (profileQuery.isError) void profileQuery.refetch();
  }

  function openMeasurement(existing: HealthMeasurement | null): void {
    setDrawerError(null);
    setDrawer({
      type: 'measurement',
      existing,
      initialDate: existing?.date ?? today,
      keyId: existing ? `edit-${existing.date}` : `new-${today}`,
    });
  }

  const actions = (
    <>
      <Button
        variant="secondary"
        disabled={!profile}
        onClick={() => {
          setDrawerError(null);
          setDrawer({ type: 'goals' });
        }}
      >
        <HealthIcon name="target" />
        Цели
      </Button>
      <Button variant="primary" onClick={() => openMeasurement(null)}>
        <HealthIcon name="plus" />
        Добавить замер
      </Button>
    </>
  );

  function renderContent() {
    if (loading) return <LoadingRows rows={7} />;
    if (loadError || !stats || !profile) {
      return (
        <ErrorState
          message={toRussianError(loadError, 'Не удалось загрузить статистику')}
          onRetry={retryAll}
        />
      );
    }

    const weight = stats.weight;
    const sleep = stats.sleep;
    const workouts = stats.workouts;
    const habits = stats.habits;
    const nutrition = stats.nutrition;

    const rangeDays = rangeDayCount(stats.range);
    const rangeLabel = `${fmtDayShort(stats.range.start)} — ${fmtDayShort(stats.range.end)}`;
    const dataNote =
      stats.range.truncated && stats.range.dataStart
        ? `данные с ${fmtDayShort(stats.range.dataStart)}`
        : null;

    const periodRecords = measurements.filter(
      (item) => item.date >= stats.range.start && item.date <= stats.range.end,
    );

    const weightDeltaText =
      weight.delta === null ? 'Δ за период —' : `Δ за период ${formatSigned(weight.delta, 1)} кг`;
    const weightGoalText =
      weight.current === null
        ? 'Нет данных о весе'
        : weight.toGoal !== null && weight.toGoal > 0.001
          ? `До цели ${formatNumber(weight.toGoal, 1)} кг`
          : 'Цель достигнута';

    const sleepDelta = sleep.avg !== null ? sleep.avg - sleep.goal : null;

    const goalsOpen = drawer?.type === 'goals';

    return (
      <>
        <div className="health-toolbar-row">
          <SegmentedControl<HealthPeriod>
            value={period}
            options={PERIODS.map((item) => ({ value: item.value, label: item.label }))}
            onChange={(next) => setPeriod(next)}
            ariaLabel="Период статистики"
          />
          <div className="health-period-meta">
            <span className="health-period-range">
              {rangeLabel} · {rangeDays} {plural(rangeDays, 'день', 'дня', 'дней')}
            </span>
            {dataNote ? (
              <span className="health-data-note" data-health-data-note="true">
                <HealthIcon name="info" className="h-3.5 w-3.5" />
                {dataNote}
              </span>
            ) : null}
          </div>
        </div>

        {statsQuery.isFetching && !statsQuery.isPending ? (
          <div className="health-refetching" role="status">
            Обновляю статистику…
          </div>
        ) : null}

        <div className="health-kpi-grid">
          <Card className="health-kpi-card" data-kpi="weight">
            <div className="health-kpi-head">
              <span className="health-tile health-tone-sage">
                <HealthIcon name="scale" className="h-[18px] w-[18px]" />
              </span>
              <span className="health-kpi-label">Вес</span>
            </div>
            <div className="health-kpi-value">
              {weight.current === null ? '—' : formatNumber(weight.current, 1)} <small>кг</small>
            </div>
            <div className="health-kpi-sub">
              <span className={deltaClass(weight.delta, true)}>{weightDeltaText}</span>
            </div>
            <HealthProgress value={weight.progress} tone="sage" label="Прогресс к цели по весу" />
            <div className="health-kpi-foot">
              <span>{weightGoalText}</span>
              <span>цель {formatNumber(weight.goal, 1)} кг</span>
            </div>
          </Card>

          <Card className="health-kpi-card" data-kpi="sleep">
            <div className="health-kpi-head">
              <span className="health-tile health-tone-lav">
                <HealthIcon name="moon" className="h-[18px] w-[18px]" />
              </span>
              <span className="health-kpi-label">Сон</span>
            </div>
            <div className="health-kpi-value">
              {sleep.avg === null ? '—' : formatNumber(sleep.avg, 1)} <small>ч</small>
            </div>
            <div className="health-kpi-sub">
              <span>цель {formatNumber(sleep.goal, 1)} ч</span>
              {sleepDelta !== null ? (
                <span className={deltaClass(sleepDelta, false)}>
                  {formatSigned(sleepDelta, 1)} ч к цели
                </span>
              ) : null}
            </div>
            <HealthProgress
              value={sleep.avg === null ? 0 : percent(sleep.avg, sleep.goal)}
              tone="lav"
              label="Средний сон к цели"
            />
            <div className="health-kpi-foot">
              <span>средний сон за период</span>
              <span>
                {sleep.series.length} {plural(sleep.series.length, 'запись', 'записи', 'записей')}
              </span>
            </div>
          </Card>

          <Card className="health-kpi-card" data-kpi="measurements">
            <div className="health-kpi-head">
              <span className="health-tile health-tone-peach">
                <HealthIcon name="target" className="h-[18px] w-[18px]" />
              </span>
              <span className="health-kpi-label">Обхваты</span>
            </div>
            <CircumferenceRows rows={stats.circumferences} />
            <div className="health-kpi-foot">
              <span>текущие и Δ за период</span>
            </div>
          </Card>

          <Card className="health-kpi-card" data-kpi="workouts">
            <div className="health-kpi-head">
              <span className="health-tile health-tone-coral">
                <HealthIcon name="dumbbell" className="h-[18px] w-[18px]" />
              </span>
              <span className="health-kpi-label">Тренировки</span>
            </div>
            <div className="health-kpi-value">
              {formatNumber(workouts.done, 0)}{' '}
              <small>{plural(workouts.done, 'тренировка', 'тренировки', 'тренировок')}</small>
            </div>
            <div className="health-kpi-sub">
              <span>{formatNumber(workouts.minutes, 0)} мин</span>
              <span>{formatNumber(workouts.kcal, 0)} ккал</span>
              <span className={workouts.pct >= 70 ? 'health-pos' : 'health-delta--muted'}>
                {workouts.pct}% по плану
              </span>
            </div>
            <HealthProgress value={workouts.pct} tone="sage" label="Выполнение плана тренировок" />
            <div className="health-kpi-foot">
              <span>
                в плане {workouts.planned} {plural(workouts.planned, 'день', 'дня', 'дней')}
              </span>
              <span>выполнено</span>
            </div>
          </Card>

          <Card className="health-kpi-card" data-kpi="habits">
            <div className="health-kpi-head">
              <span className="health-tile health-tone-mint">
                <HealthIcon name="check" className="h-[18px] w-[18px]" />
              </span>
              <span className="health-kpi-label">Привычки</span>
            </div>
            <div className="health-kpi-value">
              {habits.adherence}% <small>приверженность</small>
            </div>
            <div className="health-kpi-sub">
              <span>лучшая серия</span>
              <span className="health-pos">
                {habits.bestStreak} {plural(habits.bestStreak, 'день', 'дня', 'дней')}
              </span>
            </div>
            <HealthProgress value={habits.adherence} tone="mint" label="Приверженность привычкам" />
            <div className="health-kpi-foot">
              <span>
                {habits.count} {plural(habits.count, 'привычка', 'привычки', 'привычек')}
              </span>
              <span>средняя за период</span>
            </div>
          </Card>

          <Card className="health-kpi-card" data-kpi="nutrition">
            <div className="health-kpi-head">
              <span className="health-tile health-tone-amber">
                <HealthIcon name="apple" className="h-[18px] w-[18px]" />
              </span>
              <span className="health-kpi-label">Питание</span>
            </div>
            <div className="health-kpi-value">
              {formatNumber(nutrition.avgKcal, 0)}{' '}
              <small>/ {formatNumber(nutrition.targetKcal, 0)} ккал</small>
            </div>
            <div className="health-kpi-sub">
              <span>
                белок {formatNumber(nutrition.avgProtein, 0)} /{' '}
                {formatNumber(nutrition.targetProtein, 0)} г
              </span>
              <span>
                съедено {nutrition.consumedDays}{' '}
                {plural(nutrition.consumedDays, 'день', 'дня', 'дней')}
              </span>
            </div>
            <HealthProgress
              value={percent(nutrition.avgKcal, nutrition.targetKcal)}
              tone="amber"
              label="Средние калории к цели"
            />
            <div className="health-kpi-foot">
              <span>средние за период</span>
              <span>
                план {nutrition.planDays} {plural(nutrition.planDays, 'день', 'дня', 'дней')}
              </span>
            </div>
          </Card>
        </div>

        <div className="health-charts-grid">
          <Card className="health-chart-card">
            <div className="health-chart-head">
              <div>
                <h3 className="health-card-title">Вес по датам</h3>
                <span className="health-muted">
                  {weight.current !== null
                    ? `Текущий ${formatNumber(weight.current, 1)} кг · `
                    : ''}
                  {weightDeltaText}
                </span>
              </div>
              <Badge tone="success">Цель {formatNumber(weight.goal, 1)} кг</Badge>
            </div>
            <WeightChart stats={stats} />
          </Card>

          <Card className="health-chart-card">
            <div className="health-chart-head">
              <div>
                <h3 className="health-card-title">Сон по дням</h3>
                <span className="health-muted">
                  {sleep.avg !== null ? `Средний ${formatNumber(sleep.avg, 1)} ч · ` : ''}
                  цель {formatNumber(sleep.goal, 1)} ч
                </span>
              </div>
              <Badge tone="info">Цель {formatNumber(sleep.goal, 1)} ч</Badge>
            </div>
            <SleepChart stats={stats} />
          </Card>
        </div>

        <Card className="health-measure-card">
          <div className="health-measure-head">
            <div>
              <h3 className="health-card-title">Замеры за период</h3>
              <span className="health-muted">
                {rangeLabel} · {periodRecords.length}{' '}
                {plural(periodRecords.length, 'запись', 'записи', 'записей')}
              </span>
            </div>
            <Button variant="secondary" onClick={() => openMeasurement(null)}>
              <HealthIcon name="plus" />
              Добавить замер
            </Button>
          </div>

          {periodRecords.length === 0 ? (
            <div className="health-empty-inline">
              <span className="health-empty-icon">
                <HealthIcon name="scale" className="h-5 w-5" />
              </span>
              <b>За этот период замеров нет</b>
              <span>Добавьте замер, чтобы увидеть динамику веса, сна и обхватов.</span>
              <Button variant="primary" onClick={() => openMeasurement(null)}>
                <HealthIcon name="plus" />
                Добавить замер
              </Button>
            </div>
          ) : (
            <>
              <div
                className="health-table-scroll"
                tabIndex={0}
                role="region"
                aria-label="Таблица замеров за период, прокрутка"
              >
                <table className="health-table health-measure-table">
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th className="num">Вес</th>
                      <th className="num">Талия</th>
                      <th className="num">Грудь</th>
                      <th className="num">Бёдра</th>
                      <th className="num">Плечо</th>
                      <th className="num">Сон</th>
                      <th aria-label="Действия" />
                    </tr>
                  </thead>
                  <tbody>
                    {periodRecords.map((record) => (
                      <tr key={record.date} data-measure-date={record.date}>
                        <td className="health-td-date">
                          {fmtDateDots(record.date)}
                          {record.note ? (
                            <span className="health-measure-note" title={record.note}>
                              <HealthIcon name="note" className="h-3.5 w-3.5" />
                              <span className="sr-only">Заметка: {record.note}</span>
                            </span>
                          ) : null}
                        </td>
                        <td className="num">{formatNumber(record.weightKg, 1)} кг</td>
                        <td className="num">
                          {record.waistCm === null ? '—' : `${formatNumber(record.waistCm, 0)} см`}
                        </td>
                        <td className="num">
                          {record.chestCm === null ? '—' : `${formatNumber(record.chestCm, 0)} см`}
                        </td>
                        <td className="num">
                          {record.hipsCm === null ? '—' : `${formatNumber(record.hipsCm, 0)} см`}
                        </td>
                        <td className="num">
                          {record.armCm === null ? '—' : `${formatNumber(record.armCm, 0)} см`}
                        </td>
                        <td className="num">
                          {record.sleepHours === null
                            ? '—'
                            : `${formatNumber(record.sleepHours, 1)} ч`}
                        </td>
                        <td className="health-table-action">
                          <Button
                            variant="ghost"
                            className="h-8 w-8 p-0"
                            aria-label={`Изменить замер ${fmtDateDots(record.date)}`}
                            title="Изменить замер"
                            onClick={() => openMeasurement(record)}
                          >
                            <HealthIcon name="pencil" className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="health-table-foot">
                <span className="health-muted">
                  Показаны все {periodRecords.length}{' '}
                  {plural(periodRecords.length, 'запись', 'записи', 'записей')} за период ·
                  прокрутка внутри таблицы
                </span>
              </div>
            </>
          )}
        </Card>

        <div className="health-soft-note">
          <HealthIcon name="info" className="h-4 w-4" />
          <span>
            Расчёты основаны на ваших замерах и записях. Данные носят справочный характер и не
            являются медицинскими рекомендациями.
          </span>
        </div>

        {drawer?.type === 'measurement' ? (
          <MeasurementDrawer
            open
            keyId={drawer.keyId}
            today={today}
            initialDate={drawer.initialDate}
            existing={drawer.existing}
            lookupByDate={(date) => byDate.get(date) ?? null}
            busy={measurementMutation.isPending}
            serverError={drawerError}
            onClose={() => {
              setDrawerError(null);
              setDrawer(null);
            }}
            onSubmit={(submit) => {
              setDrawerError(null);
              measurementMutation.mutate(submit);
            }}
          />
        ) : null}

        {goalsOpen ? (
          <GoalsDrawer
            open
            profile={profile}
            busy={profileMutation.isPending}
            serverError={drawerError}
            onClose={() => {
              setDrawerError(null);
              setDrawer(null);
            }}
            onSubmit={(body) => {
              setDrawerError(null);
              profileMutation.mutate(body);
            }}
          />
        ) : null}
      </>
    );
  }

  return (
    <HealthSectionFrame activeTab="statistics" actions={actions}>
      <div className="health-stack">
        <HealthNotice notice={notice.notice} onDismiss={notice.clear} />
        {renderContent()}
      </div>
    </HealthSectionFrame>
  );
}
