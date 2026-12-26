import { Select } from '@/components/ui/select';
import { formatPct, formatSignedUsdTight, formatUsd, formatUsdTight, pnlTone } from '@/lib/format';
import { formatTokenAmountForPrice } from '@/lib/token-amount';
import type { Decimal } from 'decimal.js';
import type { SwapConfigResponse, SwapPreview } from '@nexter/contracts';

export function QuoteSection({
  isBuy,
  assetSymbol,
  quoteDisplay,
  amountOut,
  minimumOut,
  outputPrice,
  difference,
  sellPnl,
  showPreview,
  sellCostBasis,
  previewData,
  config,
  slippageBps,
  setSlippageBps,
  executing,
  effectiveMarketPrice,
  remainingForSell,
}: {
  isBuy: boolean;
  assetSymbol: string;
  quoteDisplay: string;
  amountOut: string | undefined;
  minimumOut: string | undefined;
  outputPrice: string | null;
  difference: number | null;
  sellPnl: Decimal | null;
  showPreview: boolean;
  sellCostBasis: Decimal | null;
  previewData: SwapPreview | undefined;
  config: SwapConfigResponse | undefined;
  slippageBps: number | null;
  setSlippageBps: (value: number) => void;
  executing: boolean;
  effectiveMarketPrice: string | null;
  remainingForSell: Decimal | null;
}) {
  return (
    <>
      <div className={`grid gap-2 ${!isBuy ? 'sm:grid-cols-2' : ''}`}>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-medium uppercase tracking-wide text-emerald-700">
              {isBuy ? `Получите ${assetSymbol}` : `Получите ${quoteDisplay}`}
            </div>
            <div
              className={`font-mono text-xs font-semibold ${pnlTone(difference?.toString())}`}
              title="Разница к рынку"
            >
              {difference === null ? '—' : formatPct(difference.toFixed(2))}
            </div>
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold text-emerald-900">
            {amountOut ? formatTokenAmountForPrice(amountOut, outputPrice) : '—'}
          </div>
          {minimumOut ? (
            <div className="mt-1 text-xs text-emerald-700">
              Минимум: {formatTokenAmountForPrice(minimumOut, outputPrice)}
            </div>
          ) : null}
        </div>
        {!isBuy ? (
          <div
            className={`rounded-xl border p-3 ${
              sellPnl?.gt(0)
                ? 'border-emerald-200 bg-emerald-50'
                : sellPnl?.lt(0)
                  ? 'border-red-200 bg-red-50'
                  : 'border-zinc-200 bg-zinc-50'
            }`}
          >
            <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              P&L по продаже
            </div>
            <div
              className={`mt-1 font-mono text-2xl font-semibold ${
                sellPnl?.gt(0)
                  ? 'text-emerald-900'
                  : sellPnl?.lt(0)
                    ? 'text-red-900'
                    : 'text-zinc-800'
              }`}
            >
              {sellPnl ? formatSignedUsdTight(sellPnl.toFixed(2)) : '—'}
            </div>
            <div className="mt-1 text-xs text-zinc-500">
              Инвестиции:{' '}
              {showPreview && sellCostBasis ? formatUsdTight(sellCostBasis.toFixed(2)) : '—'}
            </div>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div className="rounded-lg border border-zinc-200 p-2">
          <div className="text-[10px] text-zinc-500">Газ</div>
          <div className="font-mono text-xs text-zinc-800">
            {previewData?.gasUsd ? formatUsd(previewData.gasUsd) : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 p-2">
          <div className="text-[10px] text-zinc-500">Price impact</div>
          <div className="font-mono text-xs text-zinc-800">
            {previewData?.priceImpactBps == null
              ? '—'
              : formatPct((previewData.priceImpactBps / 100).toFixed(2))}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 p-2">
          <div className="text-[10px] text-zinc-500">Проскальзывание</div>
          <Select
            className="mt-1 h-8 border-0 bg-transparent px-0 pr-6 font-mono text-xs"
            value={String(slippageBps ?? config?.defaultSlippageBps ?? 50)}
            onChange={(event) => setSlippageBps(Number(event.target.value))}
            disabled={executing}
          >
            {Array.from(new Set([config?.defaultSlippageBps ?? 50, 10, 50, 100, 200]))
              .filter((value) => value <= (config?.maxSlippageBps ?? 200))
              .sort((left, right) => left - right)
              .map((value) => (
                <option key={value} value={value}>
                  {(value / 100).toFixed(2)}%
                </option>
              ))}
          </Select>
        </div>
        <div className="rounded-lg border border-zinc-200 p-2">
          <div className="text-[10px] text-zinc-500">{isBuy ? 'Мин. выход' : 'Токены'}</div>
          <div className="font-mono text-xs text-zinc-800">
            {isBuy
              ? minimumOut
                ? `${formatTokenAmountForPrice(minimumOut, effectiveMarketPrice)} ${assetSymbol}`
                : '—'
              : remainingForSell
                ? `${formatTokenAmountForPrice(remainingForSell.toString(), effectiveMarketPrice)} ${assetSymbol}`
                : '—'}
          </div>
        </div>
      </div>
    </>
  );
}
