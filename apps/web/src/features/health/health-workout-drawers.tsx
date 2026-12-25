import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { InlineStatus } from '@/components/ui/inline-status';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useMemo, useState } from 'react';
import type { HealthCatalog, HealthWorkoutPreset } from '@nexter/contracts';
import { formatNumber, plural } from './health-format';
import {
  HealthEmptyInline,
  WORKOUT_FOCUS_ICON,
  WORKOUT_FOCUS_LABEL,
  WORKOUT_FOCUS_TONE,
} from './health-ui';
import { HealthIcon } from './health-icons';
import { cn } from '@/lib/utils';

export function workoutItemDetail(item: HealthWorkoutPreset['items'][number]): string {
  const unit = item.unit === 'reps' ? 'повт.' : item.unit === 'sec' ? 'сек' : 'мин';
  if (item.unit === 'reps') return `${item.sets} × ${item.reps} ${unit}`;
  if (Number(item.sets) > 1) return `${item.sets} × ${item.reps} ${unit}`;
  return `${item.reps} ${unit}`;
}

export function WorkoutLibraryDrawer({
  open,
  catalog,
  onClose,
  onOpenPreset,
}: {
  open: boolean;
  catalog: HealthCatalog | null;
  onClose: () => void;
  onOpenPreset: (presetId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState<string>('all');

  const presets = catalog?.workoutPresets ?? [];
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return presets.filter((preset) => {
      if (focus !== 'all' && preset.focus !== focus) return false;
      if (!needle) return true;
      return `${preset.title} ${preset.description} ${preset.equipment.join(' ')} ${preset.focusLabel}`
        .toLowerCase()
        .includes(needle);
    });
  }, [presets, query, focus]);

  const focusOptions = [
    { value: 'all', label: 'Все' },
    ...(Object.keys(WORKOUT_FOCUS_LABEL) as Array<keyof typeof WORKOUT_FOCUS_LABEL>).map((key) => ({
      value: key,
      label: WORKOUT_FOCUS_LABEL[key],
    })),
  ];

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Все тренировки"
      description="Библиотека тренировок"
      size="md"
      panelClassName="health-drawer"
      bodyClassName="health-drawer-body"
      footer={
        <span className="health-drawer-count">
          {filtered.length} {plural(filtered.length, 'тренировка', 'тренировки', 'тренировок')}
        </span>
      }
    >
      <div className="health-drawer-tools">
        <div className="health-search-wrap">
          <HealthIcon name="search" className="health-search-icon" />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Поиск по тренировкам"
            aria-label="Поиск по тренировкам"
            className="ui2-icon-input"
          />
        </div>
        <FilterTabs
          value={focus}
          options={focusOptions}
          onChange={setFocus}
          ariaLabel="Фокус тренировки"
        />
      </div>

      {filtered.length === 0 ? (
        <HealthEmptyInline
          icon="search"
          title="Тренировки не найдены"
          description="Измените запрос или фокус."
        />
      ) : (
        <div className="health-lib-list">
          {filtered.map((preset) => (
            <Card
              key={preset.id}
              className={cn(
                'health-lib-row health-workout-lib-card',
                `health-tone-${WORKOUT_FOCUS_TONE[preset.focus]}`,
              )}
              data-preset-id={preset.id}
            >
              <button
                type="button"
                className="health-workout-lib-main"
                aria-label={`Открыть тренировку ${preset.title}`}
                onClick={() => onOpenPreset(preset.id)}
              >
                <span className="health-tile health-tile--lg">
                  <HealthIcon
                    name={WORKOUT_FOCUS_ICON[preset.focus] ?? 'dumbbell'}
                    className="h-5 w-5"
                  />
                </span>
                <span className="health-workout-lib-text">
                  <span className="health-lib-title-row">
                    <span className="health-lib-title">{preset.title}</span>
                    <Badge tone="info">{preset.focusLabel}</Badge>
                  </span>
                  <span className="health-lib-meta">
                    {formatNumber(preset.durationMin, 0)} мин · {formatNumber(preset.kcal, 0)} ккал
                    · {preset.levelLabel} · {preset.equipment.join(' · ') || 'без снаряжения'}
                  </span>
                  <span className="health-muted">{preset.description}</span>
                </span>
              </button>
            </Card>
          ))}
        </div>
      )}
    </Drawer>
  );
}

export function WorkoutPresetDrawer({
  open,
  preset,
  backToLibrary,
  light,
  busy,
  error,
  onClose,
  onBackToLibrary,
  onLightChange,
  onPutOnDay,
}: {
  open: boolean;
  preset: HealthWorkoutPreset | null;
  backToLibrary: boolean;
  light: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onBackToLibrary: () => void;
  onLightChange: (next: boolean) => void;
  onPutOnDay: (preset: HealthWorkoutPreset) => void;
}) {
  const footer = preset ? (
    <div className="health-drawer-footer">
      {backToLibrary ? (
        <Button variant="ghost" onClick={onBackToLibrary}>
          <HealthIcon name="chevronLeft" />К списку
        </Button>
      ) : null}
      <span className="health-switch-row">
        <span>Лёгкая тренировка</span>
        <Switch
          checked={light}
          onChange={onLightChange}
          label="Лёгкая тренировка"
          disabled={busy}
        />
      </span>
      <span className="health-foot-spacer" />
      <Button variant="primary" disabled={busy} onClick={() => onPutOnDay(preset)}>
        <HealthIcon name="calendar" />
        {busy ? 'Сохраняю…' : 'Поставить на день'}
      </Button>
    </div>
  ) : undefined;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={preset ? preset.title : 'Тренировка не найдена'}
      description={preset ? `Тренировка · ${preset.focusLabel}` : 'Тренировка'}
      size="md"
      panelClassName="health-drawer"
      bodyClassName="health-drawer-body"
      footer={footer}
    >
      {!preset ? (
        <HealthEmptyInline
          title="Тренировка не найдена"
          description="Пресет отсутствует в каталоге."
        />
      ) : (
        <>
          {error ? <InlineStatus tone="danger">{error}</InlineStatus> : null}
          <div className="health-meta-grid health-meta-grid--4">
            <div className="health-meta-tile">
              <span>
                <HealthIcon name="clock" className="h-3.5 w-3.5" /> Время
              </span>
              <b>{formatNumber(preset.durationMin, 0)} мин</b>
            </div>
            <div className="health-meta-tile">
              <span>
                <HealthIcon name="flame" className="h-3.5 w-3.5" /> Калории
              </span>
              <b>{formatNumber(preset.kcal, 0)} ккал</b>
            </div>
            <div className="health-meta-tile">
              <span>
                <HealthIcon name="target" className="h-3.5 w-3.5" /> Уровень
              </span>
              <b>{preset.levelLabel}</b>
            </div>
            <div className="health-meta-tile">
              <span>
                <HealthIcon name="dumbbell" className="h-3.5 w-3.5" /> Фокус
              </span>
              <b>{preset.focusLabel}</b>
            </div>
          </div>
          <p className="health-workout-desc">{preset.description}</p>
          <div className="health-tag-row">
            <Badge tone="info">{preset.focusLabel}</Badge>
            {preset.equipment.length ? (
              preset.equipment.map((item) => (
                <span key={item} className="health-tag">
                  {item}
                </span>
              ))
            ) : (
              <span className="health-tag">без снаряжения</span>
            )}
          </div>
          {preset.tips.length ? (
            <div className="health-soft-note">
              <HealthIcon name="sparkles" className="h-4 w-4" />
              <span>{preset.tips.join(' ')}</span>
            </div>
          ) : null}
          <section className="health-drawer-section">
            <h3>Упражнения</h3>
            <ol className="health-step-list health-workout-items">
              {preset.items.map((item, index) => (
                <li key={item.id}>
                  <span className="health-step-num">{index + 1}</span>
                  <span className="health-workout-item-main">
                    <b>{item.title}</b>
                    {item.note ? <small>{item.note}</small> : null}
                  </span>
                  <span className="health-check-value">{workoutItemDetail(item)}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </Drawer>
  );
}
