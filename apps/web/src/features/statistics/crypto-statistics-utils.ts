const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

function dateParts(value: string): { year: number; month: number; day: number } {
  const [year, month, day] = value.split('-').map(Number);
  return { year: year ?? 1970, month: month ?? 1, day: day ?? 1 };
}

function formatDayMonth(value: string, includeYear: boolean): string {
  const { year, month, day } = dateParts(value);
  const monthName = MONTHS_GENITIVE[month - 1] ?? '';
  return `${day} ${monthName}${includeYear ? ` ${year}` : ''}`;
}

export function formatPeriodRange(period: {
  from: string | null;
  to: string | null;
  timezone: string;
}): string {
  if (!period.from && !period.to) return 'За всё время';
  if (!period.from) return `до ${formatDayMonth(period.to ?? '', true)}`;
  if (!period.to || period.from === period.to) return formatDayMonth(period.from, true);
  const fromDate = dateParts(period.from);
  const toDate = dateParts(period.to);
  if (fromDate.year === toDate.year && fromDate.month === toDate.month) {
    return `${fromDate.day} — ${formatDayMonth(period.to, true)}`;
  }
  if (fromDate.year === toDate.year) {
    return `${formatDayMonth(period.from, false)} — ${formatDayMonth(period.to, true)}`;
  }
  return `${formatDayMonth(period.from, true)} — ${formatDayMonth(period.to, true)}`;
}
