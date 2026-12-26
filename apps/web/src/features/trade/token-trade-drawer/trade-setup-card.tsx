import { InfoHint } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatPct, formatPrice, pnlTone } from '@/lib/format';
import type { Decimal } from 'decimal.js';
import { ProtectionInputCard } from './protection-input-card';

export function TradeSetupCard({
  delayed,
  setDelayed,
  takeProfitPct,
  setTakeProfitPct,
  stopLossPct,
  setStopLossPct,
  setError,
  buyTargetHint,
  protectionError,
  delayedAmountUsd,
  delayedTriggerPrice,
  delayedQuantity,
  changeDelayedAmount,
  changeDelayedPrice,
  changeDelayedQuantity,
  effectiveMarketPrice,
  delayedDiff,
  assetSymbol,
}: {
  delayed: boolean;
  setDelayed: (value: boolean) => void;
  takeProfitPct: string;
  setTakeProfitPct: (value: string) => void;
  stopLossPct: string;
  setStopLossPct: (value: string) => void;
  setError: (value: string | null) => void;
  buyTargetHint: (pct: string, direction: 1 | -1) => string | undefined;
  protectionError: string | null;
  delayedAmountUsd: string;
  delayedTriggerPrice: string;
  delayedQuantity: string;
  changeDelayedAmount: (value: string) => void;
  changeDelayedPrice: (value: string) => void;
  changeDelayedQuantity: (value: string) => void;
  effectiveMarketPrice: string | null;
  delayedDiff: Decimal | null;
  assetSymbol: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-zinc-500">
            Защита и отложенная покупка
            <InfoHint text="Только для этого ордера. 0 или пусто отключают защиту." />
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-zinc-700">
          <input
            type="checkbox"
            checked={delayed}
            onChange={(event) => setDelayed(event.target.checked)}
          />
          Отложенная покупка
        </label>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <ProtectionInputCard
          tone="sky"
          title="Тейк-профит"
          value={takeProfitPct}
          onChange={(value) => {
            setTakeProfitPct(value);
            setError(null);
          }}
          onBlur={() => {
            if (takeProfitPct.trim() && Number(takeProfitPct) <= 0) setTakeProfitPct('');
          }}
          direction={1}
          hint={buyTargetHint(takeProfitPct, 1)}
        />
        <ProtectionInputCard
          tone="rose"
          title="Стоп-лосс"
          value={stopLossPct}
          onChange={(value) => {
            setStopLossPct(value);
            setError(null);
          }}
          onBlur={() => {
            if (stopLossPct.trim() && Number(stopLossPct) <= 0) setStopLossPct('');
          }}
          direction={-1}
          hint={buyTargetHint(stopLossPct, -1)}
        />
      </div>
      {protectionError ? <p className="mt-1 text-[11px] text-red-700">{protectionError}</p> : null}
      {delayed ? (
        <div className="mt-2 space-y-2 rounded-lg border border-zinc-200 bg-white/70 p-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-[11px] text-zinc-600">
              Сумма, USD
              <Input
                className="mt-1 h-8 text-xs"
                inputMode="decimal"
                value={delayedAmountUsd}
                onChange={(event) => changeDelayedAmount(event.target.value)}
              />
            </label>
            <label className="text-[11px] text-zinc-600">
              Цена покупки
              <Input
                className="mt-1 h-8 text-xs"
                inputMode="decimal"
                value={delayedTriggerPrice}
                onChange={(event) => changeDelayedPrice(event.target.value)}
              />
            </label>
            <label className="text-[11px] text-zinc-600">
              Количество {assetSymbol}
              <Input
                className="mt-1 h-8 text-xs"
                inputMode="decimal"
                value={delayedQuantity}
                onChange={(event) => changeDelayedQuantity(event.target.value)}
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
            <span>Текущий курс: {formatPrice(effectiveMarketPrice)}</span>
            {delayedDiff !== null ? (
              <span className={pnlTone(delayedDiff.toString())}>
                К рынку: {formatPct(delayedDiff.toFixed(2))}
              </span>
            ) : null}
            {delayedQuantity ? (
              <span>
                Получите ~{delayedQuantity} {assetSymbol}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
