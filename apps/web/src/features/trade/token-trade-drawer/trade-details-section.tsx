import { Button } from '@/components/ui/button';
import { formatTokenAmountCompact, formatUsdTight } from '@/lib/format';
import type { Decimal } from 'decimal.js';
import type { TradeGroupDetail } from '@nexter/contracts';
import type { Mode } from './helpers';
import { MultiTradeSummary } from './multi-trade-summary';
import { ProtectionEditor } from './protection-editor';
import { TradeSummary } from './trade-summary';

export function TradeDetailsSection({
  trade,
  trades,
  isMultiClose,
  mode,
  dustDone,
  canWriteOffDust,
  writingOffDust,
  remainingValue,
  assetSymbol,
  effectiveMarketPrice,
  writeOffDust,
  replaceTrade,
}: {
  trade: TradeGroupDetail | null;
  trades: TradeGroupDetail[];
  isMultiClose: boolean;
  mode: Mode;
  dustDone: boolean;
  canWriteOffDust: boolean;
  writingOffDust: boolean;
  remainingValue: Decimal | null;
  assetSymbol: string;
  effectiveMarketPrice: string | null;
  writeOffDust: () => Promise<void>;
  replaceTrade: (detail: TradeGroupDetail) => void;
}) {
  return (
    <>
      {trade ? (
        <>
          {isMultiClose ? (
            <MultiTradeSummary trades={trades} currentPrice={effectiveMarketPrice} />
          ) : (
            <TradeSummary trade={trade} currentPrice={effectiveMarketPrice} />
          )}
          {isMultiClose ? null : dustDone ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              Остаток списан, сделка закрыта.
            </div>
          ) : canWriteOffDust ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <div className="font-medium">Остаток — пыль</div>
              <p className="mt-1 text-xs text-amber-800">
                {formatTokenAmountCompact(trade.group.remainingAmount, 8)} {assetSymbol} ≈{' '}
                {formatUsdTight(remainingValue?.toFixed(2))}. Продать его через KyberSwap нельзя;
                можно списать и закрыть сделку.
              </p>
              <Button
                variant="secondary"
                className="mt-2 h-8 px-3 text-xs"
                onClick={() => void writeOffDust()}
                disabled={writingOffDust}
              >
                {writingOffDust ? 'Списываю…' : 'Списать остаток'}
              </Button>
            </div>
          ) : null}
          {isMultiClose ? null : (
            <ProtectionEditor
              trade={trade}
              currentPrice={effectiveMarketPrice}
              onUpdated={replaceTrade}
            />
          )}
        </>
      ) : mode === 'sell' ? (
        <div className="h-24 animate-pulse rounded-xl bg-zinc-100" />
      ) : null}
    </>
  );
}
