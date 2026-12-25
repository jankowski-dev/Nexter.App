const MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];
const MONTHS_GEN = [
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
export const MONTHS_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'мая',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];
export const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export const pad2 = (n: number): string => String(n).padStart(2, '0');

export function todayKey(): string {
  const d = new Date();
  return isoFromParts(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function isoFromParts(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function partsOf(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = String(iso || '')
    .slice(0, 10)
    .split('-')
    .map(Number);
  return { y: y || 2026, m: m || 12, d: d || 20 };
}

export function dateFromIso(iso: string): Date {
  const p = partsOf(iso);
  return new Date(p.y, p.m - 1, p.d);
}

export function addDays(iso: string, delta: number): string {
  const dt = dateFromIso(iso);
  dt.setDate(dt.getDate() + delta);
  return isoFromParts(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

export function monthLabel(month: string): string {
  const [y, m] = String(month || '2026-12')
    .split('-')
    .map(Number);
  return `${MONTHS[(m || 1) - 1]} ${y}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = String(month || '2026-12')
    .split('-')
    .map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`;
}

export function fmtDayMonth(iso: string): string {
  const p = partsOf(iso);
  return `${p.d} ${MONTHS_GEN[p.m - 1]}`;
}

export function fmtDayShort(iso: string): string {
  const p = partsOf(iso);
  return `${p.d} ${MONTHS_SHORT[p.m - 1]}`;
}

export function fmtDateDots(iso: string): string {
  if (!iso) return '';
  const p = partsOf(iso);
  return `${pad2(p.d)}.${pad2(p.m)}.${p.y}`;
}

export function fmtIsoDateTime(value: string): string {
  if (!value) return '—';
  const s = String(value);
  const datePart = s.slice(0, 10);
  const timePart = s.slice(11, 16);
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return '—';
  return `${d} ${MONTHS_SHORT[m - 1]}${y !== new Date().getFullYear() ? ` ${y}` : ''}${timePart ? `, ${timePart}` : ''}`;
}

export function relativeDay(iso: string): string {
  const t = todayKey();
  if (!iso) return 'Без срока';
  if (iso === t) return 'Сегодня';
  if (iso === addDays(t, 1)) return 'Завтра';
  if (iso === addDays(t, -1)) return 'Вчера';
  return fmtDayShort(iso);
}

export function stampLabel(iso: string): string {
  const s = String(iso || '');
  const datePart = s.slice(0, 10);
  const timePart = s.slice(11, 16);
  if (!datePart) return '—';
  const rel = relativeDay(datePart);
  return rel === 'Сегодня' || rel === 'Вчера'
    ? `${rel}, ${timePart || '00:00'}`
    : fmtIsoDateTime(s);
}

export interface MonthCell {
  iso: string;
  day: number;
  out: boolean;
  monthKey: string;
}

export function monthCells(month: string): MonthCell[] {
  const [y, m] = String(month || '2026-12')
    .split('-')
    .map(Number);
  const first = new Date(y, m - 1, 1);
  const startDow = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(y, m, 0).getDate();
  const total = Math.ceil((startDow + daysInMonth) / 7) * 7;
  const cells: MonthCell[] = [];
  for (let i = 0; i < total; i += 1) {
    const dt = new Date(y, m - 1, 1 - startDow + i);
    cells.push({
      iso: isoFromParts(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()),
      day: dt.getDate(),
      out: dt.getMonth() !== m - 1,
      monthKey: `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`,
    });
  }
  return cells;
}

export function fmtBytes(n: number): string {
  const v = Number(n) || 0;
  if (v >= 1048576) return `${String(Math.round((v / 1048576) * 10) / 10).replace('.', ',')} МБ`;
  if (v >= 1024) return `${Math.round(v / 1024)} КБ`;
  return `${v} Б`;
}

export function extOf(name: string): string {
  const s = String(name || '');
  const i = s.lastIndexOf('.');
  return i > 0 ? s.slice(i + 1).toLowerCase() : '';
}

export function truncateFileName(name: string, maxLength = 20): string {
  const max = maxLength || 20;
  const s = String(name || '');
  if (s.length <= max) return s;
  const dot = s.lastIndexOf('.');
  const extension = dot > 0 && s.length - dot <= 6 ? s.slice(dot) : '';
  const headLength = Math.max(1, max - extension.length - 1);
  return `${s.slice(0, headLength).trimEnd()}…${extension}`;
}

export function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = Math.abs(n) % 10;
  const mod100 = Math.abs(n) % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

export function pluralize(n: number, one: string, few: string, many: string): string {
  return `${n} ${plural(n, one, few, many)}`;
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function triggerDownload(
  filename: string,
  hrefOrBlob: string | Blob,
  fallbackText?: string,
): void {
  const link = document.createElement('a');
  if (hrefOrBlob instanceof Blob) {
    link.href = URL.createObjectURL(hrefOrBlob);
    setTimeout(() => {
      try {
        URL.revokeObjectURL(link.href);
      } catch {
        /* noop */
      }
    }, 4000);
  } else if (hrefOrBlob && hrefOrBlob !== '#') {
    link.href = hrefOrBlob;
  } else {
    link.href = `data:text/plain;charset=utf-8,${encodeURIComponent(fallbackText ?? `Файл Nexter: ${filename}`)}`;
  }
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function holdMs(started: number, minimum: number): Promise<void> {
  const remain = minimum - (Date.now() - started);
  if (remain > 0) await new Promise((resolve) => window.setTimeout(resolve, remain));
}

export function hostOf(url: string): string {
  const s = String(url || '').trim();
  if (!s) return '';
  try {
    return new URL(s.startsWith('http') ? s : `https://${s}`).hostname;
  } catch {
    return s.replace(/^https?:\/\//, '').split('/')[0];
  }
}
