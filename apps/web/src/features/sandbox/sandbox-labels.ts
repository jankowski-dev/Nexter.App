type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';
type SandboxIntentStatus = 'pending' | 'filled' | 'partial' | 'rejected' | 'expired';

export const sandboxIntentStatusLabels: Record<SandboxIntentStatus, string> = {
  pending: 'Ожидает',
  filled: 'Исполнен',
  partial: 'Частично',
  rejected: 'Отклонён',
  expired: 'Истёк',
};

export const sandboxIntentStatusTones: Record<SandboxIntentStatus, BadgeTone> = {
  pending: 'warning',
  filled: 'success',
  partial: 'warning',
  rejected: 'danger',
  expired: 'neutral',
};

export const sandboxIntentSideLabels: Record<'buy' | 'sell', string> = {
  buy: 'Покупка',
  sell: 'Продажа',
};

const sandboxStrategyLabels: Record<string, string> = {
  trend_pullback: 'Откат в тренде',
  range_reversion: 'Возврат к диапазону',
  recovery: 'Восстановление',
};

export function sandboxStrategyLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return sandboxStrategyLabels[value] ?? value;
}
