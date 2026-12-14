import { describe, expect, it } from 'vitest';
import { swapPhaseAction } from './trade-action';

describe('swapPhaseAction', () => {
  it('maps active execution phases to short loading labels', () => {
    const active = [
      ['quoting', 'Котировка…'],
      ['building', 'Сборка…'],
      ['approval', 'Подтверждение…'],
      ['signing', 'Подпись…'],
      ['waiting_network', 'Ожидание сети…'],
      ['submitting', 'Отправка…'],
      ['confirming', 'Подтверждение…'],
      ['accounting', 'Учёт…'],
    ] as const;
    for (const [phase, label] of active) {
      const state = swapPhaseAction(phase, 'Купить BASED');
      expect(state).toMatchObject({ label, loading: true, disabled: true, kind: 'wait' });
      expect(state.label.split(' ').length).toBeLessThanOrEqual(3);
    }
  });

  it('keeps idle, retry, success and recovery states actionable or disabled appropriately', () => {
    expect(swapPhaseAction('idle', 'Купить BASED')).toEqual({
      label: 'Купить BASED',
      loading: false,
      disabled: false,
      kind: 'submit',
    });
    expect(swapPhaseAction('submit_failed', 'Купить BASED')).toMatchObject({
      label: 'Повторить отправку',
      loading: false,
      disabled: false,
      kind: 'retry',
    });
    expect(swapPhaseAction('success', 'Купить BASED')).toMatchObject({
      label: 'Готово',
      loading: false,
      disabled: false,
      kind: 'close',
    });
    expect(swapPhaseAction('not_found', 'Купить BASED')).toMatchObject({
      label: 'Не найдено',
      loading: false,
      disabled: true,
      kind: 'wait',
    });
    expect(swapPhaseAction('action_required', 'Купить BASED')).toMatchObject({
      label: 'Проверка…',
      loading: true,
      disabled: true,
      kind: 'wait',
    });
  });
});
