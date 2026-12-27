import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Drawer } from '@/components/ui/drawer';
import { InlineStatus } from '@/components/ui/inline-status';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Textarea } from '@/components/ui/textarea';
import {
  HEALTH_HABIT_COLORS,
  HEALTH_HABIT_ICONS,
  type HealthHabit,
  type HealthHabitColor,
  type HealthHabitIcon,
  type HealthHabitSchedule,
  type HealthWeekdayKey,
} from '@nexter/contracts';
import { useState, type FormEvent } from 'react';
import { WEEKDAY_KEYS, WEEKDAY_SHORT_RU, fmtDayShort, isValidIsoDate } from './health-dates';
import { plural } from './health-format';
import { bestStreak, currentStreak, scheduleLabel, scheduleSortKeys } from './health-habits-logic';
import { HABIT_ICON_LABELS, HabitIcon, HealthIcon } from './health-icons';
import { HABIT_COLOR_LABELS } from './health-ui';
import { cn } from '@/lib/utils';

export interface HabitDraft {
  name: string;
  icon: HealthHabitIcon;
  color: HealthHabitColor;
  scheduleType: 'daily' | 'weekdays';
  weekdays: HealthWeekdayKey[];
  startDate: string;
  note: string;
}

export function habitToDraft(habit: HealthHabit): HabitDraft {
  const weekdays = Array.isArray(habit.schedule) ? habit.schedule : [];
  return {
    name: habit.name,
    icon: habit.icon,
    color: habit.color,
    scheduleType: Array.isArray(habit.schedule) ? 'weekdays' : 'daily',
    weekdays: weekdays.length ? scheduleSortKeys(weekdays) : [...WEEKDAY_KEYS],
    startDate: habit.startDate,
    note: habit.note,
  };
}

export function emptyHabitDraft(today: string): HabitDraft {
  return {
    name: '',
    icon: 'walk',
    color: 'mint',
    scheduleType: 'daily',
    weekdays: [...WEEKDAY_KEYS],
    startDate: today,
    note: '',
  };
}

export function scheduleFromDraft(draft: HabitDraft): HealthHabitSchedule {
  if (draft.scheduleType === 'daily') return 'daily';
  return WEEKDAY_KEYS.filter((key) => draft.weekdays.includes(key));
}

/** Pure validation shared by the habit editor and unit tests. */
export function validateHabitDraft(draft: HabitDraft): string | null {
  if (!draft.name.trim()) return 'Введите название привычки.';
  if (draft.scheduleType === 'weekdays' && draft.weekdays.length === 0) {
    return 'Выберите хотя бы один день недели.';
  }
  if (!isValidIsoDate(draft.startDate)) return 'Укажите корректную дату старта.';
  return null;
}

export function HabitEditorDrawer({
  open,
  mode,
  habit,
  today,
  busy,
  restoring,
  error,
  onClose,
  onSave,
  onArchive,
  onRestore,
}: {
  open: boolean;
  mode: 'new' | 'edit';
  habit: HealthHabit | null;
  today: string;
  busy: boolean;
  restoring: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (draft: HabitDraft) => void;
  onArchive: () => void;
  onRestore: () => void;
}) {
  const [draft, setDraft] = useState<HabitDraft>(() =>
    habit ? habitToDraft(habit) : emptyHabitDraft(today),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const isEdit = mode === 'edit';
  const archived = habit?.archivedAt !== null && habit?.archivedAt !== undefined;

  function patch(next: Partial<HabitDraft>): void {
    setDraft((current) => ({ ...current, ...next }));
    setValidationError(null);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    const error = validateHabitDraft(draft);
    if (error) {
      setValidationError(error);
      return;
    }
    onSave({ ...draft, name: draft.name.trim(), note: draft.note.trim() });
  }

  const previewSchedule = scheduleLabel(scheduleFromDraft(draft));
  const cur = habit ? currentStreak(habit, today) : 0;
  const best = habit ? bestStreak(habit, today) : 0;
  const shownError = validationError ?? error;

  const footer = (
    <div className="health-drawer-footer">
      {isEdit && habit ? (
        archived ? (
          <Button
            variant="secondary"
            disabled={restoring || busy}
            onClick={onRestore}
            className="mr-auto"
          >
            <HealthIcon name="refresh" />
            {restoring ? 'Восстанавливаю…' : 'Восстановить'}
          </Button>
        ) : (
          <Button
            variant="danger"
            disabled={restoring || busy}
            onClick={onArchive}
            className="mr-auto"
          >
            <HealthIcon name="trash" />
            {restoring ? 'Архивирую…' : 'Архивировать'}
          </Button>
        )
      ) : null}
      <span className="health-foot-spacer" />
      <Button variant="ghost" disabled={busy} onClick={onClose}>
        Отмена
      </Button>
      <Button variant="primary" type="submit" form="health-habit-form" disabled={busy}>
        {busy ? 'Сохраняю…' : isEdit ? 'Сохранить' : 'Создать привычку'}
      </Button>
    </div>
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={isEdit ? 'Изменить привычку' : 'Новая привычка'}
      description="Здоровье · привычки"
      size="md"
      panelClassName="health-drawer"
      bodyClassName="health-drawer-body"
      footer={footer}
    >
      <form id="health-habit-form" className="health-form" onSubmit={submit} noValidate>
        <label className="health-field">
          <span>Название</span>
          <Input
            value={draft.name}
            onChange={(event) => patch({ name: event.target.value })}
            placeholder="Например, Вода 2 литра"
            maxLength={80}
            aria-label="Название привычки"
            autoFocus
          />
        </label>

        <div className="health-field">
          <span>Иконка</span>
          <div className="health-icon-grid" role="group" aria-label="Иконка привычки">
            {HEALTH_HABIT_ICONS.map((icon) => (
              <Button
                key={icon}
                variant={draft.icon === icon ? 'info' : 'secondary'}
                className="p-0"
                aria-label={HABIT_ICON_LABELS[icon]}
                title={HABIT_ICON_LABELS[icon]}
                aria-pressed={draft.icon === icon}
                onClick={() => patch({ icon })}
              >
                <HabitIcon icon={icon} className="h-[18px] w-[18px]" />
              </Button>
            ))}
          </div>
        </div>

        <div className="health-field">
          <span>Цвет</span>
          <div className="health-color-row" role="group" aria-label="Цвет привычки">
            {HEALTH_HABIT_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={cn(
                  'health-color-choice',
                  `health-tone-${color}`,
                  draft.color === color && 'is-active',
                )}
                aria-label={`Цвет: ${HABIT_COLOR_LABELS[color]}`}
                title={HABIT_COLOR_LABELS[color]}
                aria-pressed={draft.color === color}
                onClick={() => patch({ color })}
              >
                <i />
              </button>
            ))}
          </div>
        </div>

        <div className="health-field">
          <span>Расписание</span>
          <SegmentedControl
            value={draft.scheduleType}
            options={[
              { value: 'daily', label: 'Ежедневно' },
              { value: 'weekdays', label: 'По дням недели' },
            ]}
            onChange={(value) => patch({ scheduleType: value })}
            ariaLabel="Расписание"
          />
          {draft.scheduleType === 'weekdays' ? (
            <div className="health-weekday-picker" role="group" aria-label="Дни недели">
              {WEEKDAY_KEYS.map((key) => {
                const on = draft.weekdays.includes(key);
                return (
                  <Button
                    key={key}
                    variant={on ? 'info' : 'secondary'}
                    aria-pressed={on}
                    onClick={() =>
                      patch({
                        weekdays: on
                          ? draft.weekdays.filter((day) => day !== key)
                          : [...draft.weekdays, key],
                      })
                    }
                  >
                    {WEEKDAY_SHORT_RU[key]}
                  </Button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="health-field">
          <span>Дата старта</span>
          <DatePicker
            value={draft.startDate}
            onChange={(value) => patch({ startDate: value || today })}
            label="Дата старта"
            max="2099-12-31"
          />
        </div>

        <label className="health-field">
          <span>Заметка</span>
          <Textarea
            rows={2}
            value={draft.note}
            onChange={(event) => patch({ note: event.target.value })}
            placeholder="Необязательно: зачем и как часто"
            aria-label="Заметка к привычке"
          />
        </label>

        {shownError ? (
          <div role="alert">
            <InlineStatus tone="danger">{shownError}</InlineStatus>
          </div>
        ) : null}

        <div className="health-preview-label">Предпросмотр</div>
        <Card
          className={cn('health-habit-preview', `health-tone-${draft.color}`)}
          data-habit-preview="true"
        >
          <span className="health-tile health-tile--lg">
            <HabitIcon icon={draft.icon} className="h-5 w-5" />
          </span>
          <div className="health-habit-preview-main">
            <b>{draft.name.trim() || 'Название привычки'}</b>
            <span>
              {previewSchedule} · с {fmtDayShort(draft.startDate || today)}
            </span>
            <span className="health-habit-streaks">
              <span className="health-streak">
                <b>{cur}</b> {plural(cur, 'день', 'дня', 'дней')} подряд
              </span>
              <span className="health-streak health-muted">Лучшая: {best}</span>
            </span>
          </div>
          <span className="health-preview-check">
            <HealthIcon name="check" className="h-4 w-4" />
          </span>
        </Card>
      </form>
    </Drawer>
  );
}
