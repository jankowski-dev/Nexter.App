import { monthLabel } from './finance-view-model';

export type FinancePeriodPreset = 'current' | 'previous' | 'custom' | 'year' | 'all';

export const financePeriodLabels: Record<FinancePeriodPreset, string> = {
  current: 'Текущий месяц',
  previous: 'Прошлый месяц',
  custom: 'Выбрать месяц',
  year: 'За год',
  all: 'За всё время',
};

export interface FinancePeriodRange {
  from?: string;
  to?: string;
  all: boolean;
  month: string;
  label: string;
}

export function currentFinanceMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftFinanceMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

function localDateString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

export function financeMonthEnd(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, monthNumber, 0));
  return date.toISOString().slice(0, 10);
}

export function financePeriodRange(
  preset: FinancePeriodPreset,
  customMonth: string,
): FinancePeriodRange {
  const today = new Date();
  const current = currentFinanceMonth();

  if (preset === 'all') {
    return {
      from: undefined,
      to: undefined,
      all: true,
      month: current,
      label: 'Всё время',
    };
  }

  if (preset === 'year') {
    const year = today.getFullYear();
    return {
      from: `${year}-01-01`,
      to: localDateString(today),
      all: false,
      month: current,
      label: `${year} год`,
    };
  }

  const month =
    preset === 'previous'
      ? shiftFinanceMonth(current, -1)
      : preset === 'custom'
        ? customMonth
        : current;

  return {
    from: `${month}-01`,
    to: financeMonthEnd(month),
    all: false,
    month,
    label: monthLabel(month),
  };
}

export function financePeriodDays(
  preset: FinancePeriodPreset,
  range: FinancePeriodRange,
): number | null {
  if (preset === 'all') return null;

  const today = new Date();

  if (preset === 'year') {
    const start = new Date(today.getFullYear(), 0, 1);
    return Math.max(1, Math.floor((today.getTime() - start.getTime()) / 86_400_000) + 1);
  }

  const [year, month] = range.month.split('-').map(Number);

  if (!year || !month) return null;

  if (range.month === currentFinanceMonth()) {
    return Math.max(1, today.getDate());
  }

  return new Date(year, month, 0).getDate();
}
