const usdFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactUsdFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const countFormatter = new Intl.NumberFormat('ru-RU');
const decimalFormatter = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const dateFormatter = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short' });
const dateTimeFormatter = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'short',
  timeStyle: 'short',
});
const bynFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'BYN',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const usdDigitsFormatters = new Map<number, Intl.NumberFormat>();
const tokenFormatters = new Map<number, Intl.NumberFormat>();
const priceFormatters = new Map<number, Intl.NumberFormat>();

function usdDigitsFormatter(digits: number): Intl.NumberFormat {
  let formatter = usdDigitsFormatters.get(digits);
  if (!formatter) {
    formatter = new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    usdDigitsFormatters.set(digits, formatter);
  }
  return formatter;
}

function tokenFormatter(maxDigits: number): Intl.NumberFormat {
  let formatter = tokenFormatters.get(maxDigits);
  if (!formatter) {
    formatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: maxDigits });
    tokenFormatters.set(maxDigits, formatter);
  }
  return formatter;
}

function priceFormatter(maxDigits: number): Intl.NumberFormat {
  let formatter = priceFormatters.get(maxDigits);
  if (!formatter) {
    formatter = new Intl.NumberFormat('ru-RU', {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxDigits,
    });
    priceFormatters.set(maxDigits, formatter);
  }
  return formatter;
}

export function formatUsd(value: string | null | undefined, digits = 2): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  if (digits === 2) return usdFormatter.format(number);

  return usdDigitsFormatter(digits).format(number);
}

const usdTightFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

const usdSmallFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** Cramped trade cards: one decimal for normal USD, two for sub-dollar values. */
export function formatUsdTight(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return (Math.abs(number) >= 1 ? usdTightFormatter : usdSmallFormatter).format(number);
}

export function formatSignedUsdTight(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  if (number === 0) return formatUsdTight('0');

  return `${number > 0 ? '+' : ''}${formatUsdTight(value)}`;
}

export function formatUsdCompact(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  return Number.isFinite(number) ? compactUsdFormatter.format(number) : '—';
}

export function formatSignedUsd(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  if (number === 0) return formatUsd('0');

  // Display sign matches the approved mock (U+2212 minus); numbers stay untouched.
  const formatted = formatUsd(value).replace(/^-/, '−');
  return `${number > 0 ? '+' : ''}${formatted}`;
}

export function formatPct(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';

  return `${number > 0 ? '+' : ''}${decimalFormatter.format(number)}%`;
}

export function formatCount(value: number): string {
  return countFormatter.format(value);
}

export function formatRatio(value: string | null | undefined): string {
  if (!value) return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return decimalFormatter.format(number);
}

export function pluralizeRu(count: number, one: string, few: string, many: string): string {
  const mod10 = Math.abs(count) % 10;
  const mod100 = Math.abs(count) % 100;

  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function formatTokenAmount(value: string, maxDigits = 6): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return value;

  return tokenFormatter(maxDigits).format(number);
}

/** Token quantities in narrow cards: 2/4/8 fraction digits by magnitude. */
export function formatTokenAmountCompact(value: string, maxDigits = 8): string {
  const number = Number(value);
  if (!Number.isFinite(number)) return value;

  const absolute = Math.abs(number);
  const digits =
    absolute >= 1000
      ? Math.min(2, maxDigits)
      : absolute >= 1
        ? Math.min(4, maxDigits)
        : Math.min(8, maxDigits);

  return tokenFormatter(digits).format(number);
}

export function normalizeDecimalInput(value: string, maxDigits = 18): string {
  const [whole, fraction = ''] = value.split('.');
  const trimmed = fraction.slice(0, maxDigits).replace(/0+$/, '');
  return trimmed ? `${whole}.${trimmed}` : whole;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  return dateFormatter.format(new Date(value));
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  return dateTimeFormatter.format(new Date(value));
}

export function formatRelativeTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 10) return 'только что';
  if (seconds < 60) return `${seconds} с назад`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} мин назад`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} ч назад`;
  return `${Math.floor(seconds / 86_400)} дн назад`;
}

export function pnlTone(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return 'text-zinc-500';
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return 'text-zinc-500';
  return number > 0 ? 'text-positive' : 'text-negative';
}

export function formatPrice(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return '—';
  if (number === 0) return '0';

  const absolute = Math.abs(number);
  const maximumFractionDigits =
    absolute >= 1
      ? 2
      : absolute >= 0.01
        ? 3
        : Math.min(12, Math.max(8, Math.ceil(-Math.log10(absolute)) + 2));

  return priceFormatter(maximumFractionDigits).format(number);
}

export function formatByn(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return '—';
  return bynFormatter.format(number);
}
