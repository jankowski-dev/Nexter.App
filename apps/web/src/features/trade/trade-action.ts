import type { SwapExecutionPhase } from './swap-order-state';

export interface SwapPhaseAction {
  label: string;
  loading: boolean;
  disabled: boolean;
  kind: 'submit' | 'retry' | 'close' | 'wait';
}

const activeLabels: Partial<Record<SwapExecutionPhase, string>> = {
  quoting: 'Котировка…',
  building: 'Сборка…',
  approval: 'Подтверждение…',
  signing: 'Подпись…',
  waiting_network: 'Ожидание сети…',
  submitting: 'Отправка…',
  confirming: 'Подтверждение…',
  accounting: 'Учёт…',
  action_required: 'Проверка…',
};

export function swapPhaseAction(phase: SwapExecutionPhase, idleLabel: string): SwapPhaseAction {
  if (phase === 'idle') {
    return { label: idleLabel, loading: false, disabled: false, kind: 'submit' };
  }
  if (phase === 'submit_failed') {
    return { label: 'Повторить отправку', loading: false, disabled: false, kind: 'retry' };
  }
  if (phase === 'success') {
    return { label: 'Готово', loading: false, disabled: false, kind: 'close' };
  }
  if (phase === 'not_found') {
    return { label: 'Не найдено', loading: false, disabled: true, kind: 'wait' };
  }
  if (phase === 'action_required') {
    return { label: 'Проверка…', loading: true, disabled: true, kind: 'wait' };
  }
  const label = activeLabels[phase];
  if (label) {
    return { label, loading: true, disabled: true, kind: 'wait' };
  }
  return { label: 'Ошибка', loading: false, disabled: true, kind: 'wait' };
}
