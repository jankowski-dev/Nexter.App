import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { createManualTransaction, fetchAccounts } from '@/lib/api';
import { ClientValidationError, toRussianError } from '@/lib/error-messages';
import { formatUsd } from '@/lib/format';
import { formatTokenAmountForPrice } from '@/lib/token-amount';
import { idempotencyForPayload } from '@/lib/idempotency';
import { localDateKey } from '@/lib/tasks';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Decimal } from 'decimal.js';
import { useEffect, useRef, useState } from 'react';
import type { Asset, ManualTransactionRequest, TradeGroupDetail } from '@nexter/contracts';

type Side = 'buy' | 'sell';

function positive(value: string): boolean {
  return /^\d+(?:\.\d+)?$/.test(value) && Number(value) > 0;
}

export function validateManualOrderInput({
  side,
  tokenAmount,
  quoteAmount,
  remainingAmount,
  symbol,
  marketPriceUsd,
  protectionError,
}: {
  side: Side;
  tokenAmount: string;
  quoteAmount: string;
  remainingAmount?: string | null;
  symbol: string;
  marketPriceUsd?: string | null;
  protectionError?: string | null;
}): string | null {
  if (protectionError) return protectionError;
  if (!positive(tokenAmount) || !positive(quoteAmount)) {
    return 'Введите положительные количества.';
  }
  if (side === 'sell' && remainingAmount && new Decimal(tokenAmount).gt(remainingAmount)) {
    return `Нельзя продать больше остатка: ${formatTokenAmountForPrice(
      remainingAmount,
      marketPriceUsd ?? null,
    )} ${symbol}.`;
  }
  return null;
}

export function ManualOrderForm({
  token,
  side,
  trade,
  marketPriceUsd,
  onSaved,
  onClose,
  onPendingChange,
  onErrorChange,
  tokenAmount,
  quoteAmount,
  quoteAssetId,
  stopLossPct,
  takeProfitPct,
  protectionError,
}: {
  token: Asset;
  side: Side;
  trade: TradeGroupDetail | null;
  marketPriceUsd: string | null;
  onSaved?: () => void;
  onClose: () => void;
  onPendingChange?: (pending: boolean) => void;
  onErrorChange?: (error: string | null) => void;
  tokenAmount: string;
  quoteAmount: string;
  quoteAssetId: string;
  stopLossPct?: number | null;
  takeProfitPct?: number | null;
  protectionError?: string | null;
}) {
  const queryClient = useQueryClient();
  const idempotencyKey = useRef<string>(crypto.randomUUID());
  const lastPayloadSignature = useRef<string | null>(null);
  const [accountId, setAccountId] = useState('');
  const [occurredAt, setOccurredAt] = useState(() => localDateKey(new Date()));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const accounts = useQuery({ queryKey: ['accounts'], queryFn: fetchAccounts });
  const walletAccounts =
    accounts.data?.accounts.filter((account) => account.type === 'wallet') ?? [];
  const chainAccounts = walletAccounts.filter((account) => account.chainCode === token.chainCode);
  const effectiveAccountId =
    accountId && chainAccounts.some((account) => account.id === accountId)
      ? accountId
      : (chainAccounts[0]?.id ?? '');

  function submitManual(request: ManualTransactionRequest) {
    const signature = JSON.stringify(request);
    const next = idempotencyForPayload(
      idempotencyKey.current,
      lastPayloadSignature.current,
      signature,
    );
    idempotencyKey.current = next.key;
    lastPayloadSignature.current = next.signature;
    return createManualTransaction(request, next.key, side === 'buy' ? 'main-list' : 'order');
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!effectiveAccountId) throw new ClientValidationError('Выберите кошелёк на этой сети.');
      if (!quoteAssetId) throw new ClientValidationError('Выберите валюту оплаты или получения.');
      const validationError = validateManualOrderInput({
        side,
        tokenAmount,
        quoteAmount,
        remainingAmount: trade?.group.remainingAmount ?? null,
        symbol: token.symbol,
        marketPriceUsd,
        protectionError,
      });
      if (validationError) throw new ClientValidationError(validationError);
      if (side === 'sell' && !trade) {
        throw new ClientValidationError('Не удалось загрузить ордер для продажи.');
      }

      const common = {
        accountId: effectiveAccountId,
        assetId: token.id,
        amount: tokenAmount,
        ...(occurredAt ? { occurredAt: new Date(`${occurredAt}T12:00:00`).toISOString() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };

      if (side === 'buy') {
        return submitManual({
          type: 'buy',
          ...common,
          quoteAssetId,
          quoteAmount,
          ...(stopLossPct != null && stopLossPct > 0 ? { stopLossPct } : {}),
          ...(takeProfitPct != null && takeProfitPct > 0 ? { takeProfitPct } : {}),
        });
      }

      return submitManual({
        type: 'sell',
        ...common,
        proceedsAssetId: quoteAssetId,
        proceedsAmount: quoteAmount,
        ...(trade ? { tradeGroupId: trade.group.id } : {}),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['positions'] });
      void queryClient.invalidateQueries({ queryKey: ['portfolio-token-summaries'] });
      void queryClient.invalidateQueries({ queryKey: ['trade-groups'] });
      void queryClient.invalidateQueries({ queryKey: ['transactions'] });
      void queryClient.invalidateQueries({ queryKey: ['operations'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['portfolio-asset'] });
      onSaved?.();
      onClose();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось сохранить сделку')),
  });

  useEffect(() => {
    onPendingChange?.(save.isPending);
  }, [save.isPending, onPendingChange]);

  useEffect(() => {
    onErrorChange?.(error);
  }, [error, onErrorChange]);

  return (
    <form
      id="manual-order-form"
      className="om-manual-form"
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        save.mutate();
      }}
    >
      <div className="om-manual-grid">
        <label className="om-manual-field">
          <span className="om-manual-label">Кошелёк</span>
          <Select
            className="om-manual-select"
            value={effectiveAccountId}
            onChange={(event) => setAccountId(event.target.value)}
            disabled={save.isPending}
          >
            {chainAccounts.length === 0 ? (
              <option value="">Нет кошелька на этой сети</option>
            ) : null}
            {chainAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </Select>
        </label>
        <div className="om-manual-field">
          <span className="om-manual-label">Дата</span>
          <div className="om-manual-date">
            <DatePicker
              label="Дата"
              value={occurredAt}
              onChange={setOccurredAt}
              disabled={save.isPending}
            />
          </div>
        </div>
        <label className="om-manual-field">
          <span className="om-manual-label">Заметка</span>
          <Input
            className="om-manual-note border-0"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Комментарий"
            disabled={save.isPending}
          />
        </label>
      </div>

      {side === 'sell' && trade ? (
        <p className="om-manual-hint">
          Себестоимость остатка: {formatUsd(trade.group.remainingCostBasisUsd)}.
        </p>
      ) : null}
    </form>
  );
}
