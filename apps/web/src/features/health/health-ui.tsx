import { Button } from '@/components/ui/button';
import { InlineStatus } from '@/components/ui/inline-status';
import { useAutoDismissNotice } from '@/lib/use-auto-dismiss-notice';
import type {
  HealthHabitColor,
  HealthMealSlot,
  HealthMealStatus,
  HealthWorkoutFocus,
  HealthWorkoutStatus,
} from '@nexter/contracts';
import { useState, type ReactNode } from 'react';
import { HealthIcon, type HealthIconName } from './health-icons';
import { addDays, fmtDayMonth, weekdayFull } from './health-dates';
import { formatNumber } from './health-format';
import { cn } from '@/lib/utils';

export const MEAL_SLOT_ICON: Record<HealthMealSlot, HealthIconName> = {
  breakfast: 'sun',
  lunch: 'bowl',
  dinner: 'utensils',
  snack: 'apple',
};

export const MEAL_SLOT_TONE: Record<HealthMealSlot, string> = {
  breakfast: 'amber',
  lunch: 'sage',
  dinner: 'cobalt',
  snack: 'ice',
};

export const MEAL_STATUS_LABEL: Record<HealthMealStatus, string> = {
  planned: 'В плане',
  done: 'Съедено',
  skipped: 'Пропущено',
};

export const WORKOUT_FOCUS_LABEL: Record<HealthWorkoutFocus, string> = {
  strength: 'Сила',
  cardio: 'Кардио',
  mobility: 'Мобильность',
  core: 'Кор',
  fullbody: 'Всё тело',
  rest: 'Отдых',
};

export const WORKOUT_FOCUS_ICON: Record<HealthWorkoutFocus, HealthIconName> = {
  strength: 'dumbbell',
  cardio: 'run',
  mobility: 'stretch',
  core: 'target',
  fullbody: 'flame',
  rest: 'moon',
};

export const WORKOUT_FOCUS_TONE: Record<HealthWorkoutFocus, string> = {
  strength: 'peach',
  cardio: 'lav',
  mobility: 'sage',
  core: 'cobalt',
  fullbody: 'amber',
  rest: 'lav',
};

export const WORKOUT_STATUS_LABEL: Record<HealthWorkoutStatus, string> = {
  planned: 'В плане',
  done: 'Выполнена',
  skipped: 'Пропущена',
};

export const HABIT_COLOR_LABELS: Record<HealthHabitColor, string> = {
  mint: 'Мята',
  ice: 'Лёд',
  lavender: 'Лаванда',
  rose: 'Роза',
  amber: 'Янтарь',
  cobalt: 'Кобальт',
};

export function HealthProgress({
  value,
  tone = 'primary',
  label,
}: {
  value: number;
  tone?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className="health-progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      aria-label={label}
    >
      <span
        className={cn('health-progress-fill', `health-fill-${tone}`)}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function HealthDayNav({
  date,
  today,
  onChange,
  ariaLabel = 'Выбор дня',
}: {
  date: string;
  today: string;
  onChange: (next: string) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="health-day-nav" role="group" aria-label={ariaLabel}>
      <Button
        variant="ghost"
        className="p-0"
        aria-label="Предыдущий день"
        title="Предыдущий день"
        onClick={() => onChange(addDays(date, -1))}
      >
        <HealthIcon name="chevronLeft" className="h-4 w-4" />
      </Button>
      <div className="health-day-label">
        <b>{fmtDayMonth(date)}</b>
        <span>
          {weekdayFull(date)}
          {date === today ? ' · сегодня' : ''}
        </span>
      </div>
      <Button
        variant="ghost"
        className="p-0"
        aria-label="Следующий день"
        title="Следующий день"
        onClick={() => onChange(addDays(date, 1))}
      >
        <HealthIcon name="chevronRight" className="h-4 w-4" />
      </Button>
      <Button variant="ghost" disabled={date === today} onClick={() => onChange(today)}>
        Сегодня
      </Button>
    </div>
  );
}

export interface HealthNoticeState {
  tone: 'success' | 'danger';
  text: string;
}

export function useHealthNotice(): {
  notice: HealthNoticeState | null;
  showSuccess: (text: string) => void;
  showError: (text: string) => void;
  clear: () => void;
} {
  const [notice, setNotice] = useState<HealthNoticeState | null>(null);
  useAutoDismissNotice(
    notice?.tone === 'success' ? notice.text : null,
    () => setNotice(null),
    6000,
  );
  return {
    notice,
    showSuccess: (text) => setNotice({ tone: 'success', text }),
    showError: (text) => setNotice({ tone: 'danger', text }),
    clear: () => setNotice(null),
  };
}

export function HealthNotice({
  notice,
  onDismiss,
}: {
  notice: HealthNoticeState | null;
  onDismiss: () => void;
}) {
  if (!notice) return null;
  return (
    <InlineStatus
      tone={notice.tone}
      className="health-notice"
      actions={
        <button
          type="button"
          className="health-notice-close"
          aria-label="Закрыть сообщение"
          onClick={onDismiss}
        >
          ✕
        </button>
      }
    >
      {notice.text}
    </InlineStatus>
  );
}

export function HealthEmptyInline({
  icon,
  title,
  description,
  action,
}: {
  icon?: HealthIconName;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="health-empty-inline">
      {icon ? (
        <span className="health-empty-icon">
          <HealthIcon name={icon} className="h-5 w-5" />
        </span>
      ) : null}
      <b>{title}</b>
      {description ? <span>{description}</span> : null}
      {action}
    </div>
  );
}

export function formatWeight(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value)
    ? '—'
    : `${formatNumber(value, 1)} кг`;
}

export function formatCm(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const rounded =
    Math.abs(value - Math.round(value)) < 0.05 ? formatNumber(value, 0) : formatNumber(value, 1);
  return `${rounded} см`;
}

export function formatHours(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value)
    ? '—'
    : `${formatNumber(value, 1)} ч`;
}
