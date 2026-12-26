import { Button } from '@/components/ui/button';
import type { SwapExecutionPhase } from '../swap-order-state';
import { isPositiveDecimal } from './helpers';

export function DrawerFooter({
  delayed,
  onClose,
  onCreatePending,
  createPending,
  delayedAmountUsd,
  delayedTriggerPrice,
  channel,
  manualPending,
  isBuy,
  pendingSubmit,
  phase,
  retrySubmit,
  closeBlocked,
  canSubmit,
  execute,
  executing,
  assetSymbol,
}: {
  delayed: boolean;
  onClose: () => void;
  onCreatePending: () => void;
  createPending: boolean;
  delayedAmountUsd: string;
  delayedTriggerPrice: string;
  channel: 'onchain' | 'manual';
  manualPending: boolean;
  isBuy: boolean;
  pendingSubmit: boolean;
  phase: SwapExecutionPhase;
  retrySubmit: () => Promise<void>;
  closeBlocked: boolean;
  canSubmit: boolean;
  execute: () => Promise<void>;
  executing: boolean;
  assetSymbol: string;
}) {
  return delayed ? (
    <div className="flex w-full flex-wrap items-center justify-end gap-2">
      <Button variant="secondary" onClick={onClose}>
        Отмена
      </Button>
      <Button
        onClick={() => onCreatePending()}
        disabled={
          createPending ||
          !isPositiveDecimal(delayedAmountUsd) ||
          !isPositiveDecimal(delayedTriggerPrice)
        }
      >
        {createPending ? 'Создаю…' : 'Создать отложенную покупку'}
      </Button>
    </div>
  ) : channel === 'manual' ? (
    <div className="flex w-full flex-wrap items-center justify-end gap-2">
      <Button variant="secondary" onClick={onClose} disabled={manualPending}>
        Отмена
      </Button>
      <Button type="submit" form="manual-order-form" disabled={manualPending}>
        {manualPending ? 'Сохраняю…' : isBuy ? 'Сохранить покупку' : 'Сохранить продажу'}
      </Button>
    </div>
  ) : (
    <div className="w-full">
      {pendingSubmit ? (
        <div className="space-y-2">
          <Button className="w-full" onClick={() => void retrySubmit()}>
            Повторить отправку подписи
          </Button>
          <p className="text-xs text-amber-700">
            Транзакция уже подписана. Повторная отправка использует тот же hash и не создаёт дубль.
          </p>
        </div>
      ) : phase === 'success' ? (
        <div className="flex w-full justify-end">
          <Button onClick={onClose}>Готово</Button>
        </div>
      ) : (
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button variant="secondary" onClick={onClose} disabled={closeBlocked}>
            Отмена
          </Button>
          <Button className="flex-1" onClick={() => void execute()} disabled={!canSubmit}>
            {executing
              ? phase === 'quoting'
                ? 'Получаю котировку…'
                : phase === 'building'
                  ? 'Проверяю сборку…'
                  : phase === 'approval'
                    ? 'Подтверждаю approval…'
                    : phase === 'signing'
                      ? 'Подписываю…'
                      : phase === 'waiting_network'
                        ? 'Проверяю сеть…'
                        : phase === 'submitting'
                          ? 'Отправляю…'
                          : 'Ожидаю подтверждение…'
              : isBuy
                ? `Купить ${assetSymbol}`
                : `Продать ${assetSymbol}`}
          </Button>
        </div>
      )}
    </div>
  );
}
