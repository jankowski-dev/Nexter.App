export type FileKey = 'source' | 'orders' | 'transactions';

export const FILE_LABELS: Record<FileKey, string> = {
  source: 'Source.json',
  orders: 'Orders.json',
  transactions: 'Transactions.json',
};

export const FILE_HINTS: Record<FileKey, string> = {
  source: 'Активы, цены и CoinGecko ID',
  orders: 'Покупки и продажи',
  transactions: 'Пополнения и выводы USDT',
};

export const STATUS_LABELS: Record<string, string> = {
  preview: 'Предпросмотр',
  committed: 'Импортирован',
  rolled_back: 'Откатан',
  failed: 'Ошибка',
};

export const STATUS_STYLES: Record<string, string> = {
  preview: 'border-amber-200 bg-amber-50 text-amber-700',
  committed: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  rolled_back: 'border-zinc-300 bg-zinc-100 text-zinc-700',
  failed: 'border-red-200 bg-red-50 text-red-700',
};

const usdFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const countFormatter = new Intl.NumberFormat('ru-RU');

export function formatUsd(value: string): string {
  const number = Number(value);
  return Number.isFinite(number) ? usdFormatter.format(number) : '—';
}

export function formatSignedUsd(value: string): string {
  const number = Number(value);

  if (!Number.isFinite(number)) return '—';
  if (number === 0) return formatUsd('0');

  return `${number > 0 ? '+' : ''}${formatUsd(value)}`;
}

export function formatSignedCount(value: number): string {
  if (value === 0) return '0';
  return `${value > 0 ? '+' : ''}${countFormatter.format(value)}`;
}

export function formatDate(value: string | null): string {
  if (!value) return '—';

  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function valueTone(value: string | number): string {
  const number = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(number) || number === 0) return 'text-zinc-600';
  return number > 0 ? 'text-emerald-700' : 'text-red-700';
}

export async function readJsonArrayText(file: File | null): Promise<string> {
  if (!file) throw new Error('Выберите все три файла');

  const text = (await file.text()).replace(/^\uFEFF/, '').trim();

  if (!text.startsWith('[') || !text.endsWith(']')) {
    throw new Error(`Файл ${file.name} должен содержать JSON-массив`);
  }

  return text;
}
