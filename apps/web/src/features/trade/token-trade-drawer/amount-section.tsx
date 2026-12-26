import { BnbIcon, EthIcon } from '@/components/chain-toggle';
import { Input } from '@/components/ui/input';
import { formatTokenAmountForPrice, roundTokenAmount } from '@/lib/token-amount';
import type { Decimal } from 'decimal.js';
import type { Asset, SwapConfigResponse, SwapToken, TradeGroupDetail } from '@nexter/contracts';
import { StablecoinSelect } from '../stablecoin-select';
import { isPositiveDecimal, tokenAmountDigits } from './helpers';

export function AmountSection({
  isBuy,
  quoteDisplay,
  assetSymbol,
  amount,
  setAmount,
  effectiveMarketPrice,
  executing,
  isMultiClose,
  sellExceedsRemaining,
  trade,
  remainingForSell,
  token,
  quoteOptions,
  setQuoteSymbol,
  chain,
  chainCode,
  balanceBySymbol,
}: {
  isBuy: boolean;
  quoteDisplay: string;
  assetSymbol: string;
  amount: string;
  setAmount: (value: string) => void;
  effectiveMarketPrice: string | null;
  executing: boolean;
  isMultiClose: boolean;
  sellExceedsRemaining: boolean;
  trade: TradeGroupDetail | null;
  remainingForSell: Decimal | null;
  token: Asset;
  quoteOptions: SwapToken[];
  setQuoteSymbol: (value: string) => void;
  chain: SwapConfigResponse['chains'][number] | null;
  chainCode: 'bsc' | 'ethereum' | null;
  balanceBySymbol: Map<string, string | null>;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
      <label className="block text-sm text-zinc-600">
        {isBuy ? `Сколько ${quoteDisplay} потратить` : `Сколько ${assetSymbol} продать`}
        <Input
          className="mt-1 font-mono"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          onBlur={() => {
            if (!isBuy && isPositiveDecimal(amount)) {
              setAmount(roundTokenAmount(amount, effectiveMarketPrice));
            }
          }}
          placeholder="0.00"
          disabled={executing || isMultiClose}
          aria-invalid={sellExceedsRemaining}
          title={
            isMultiClose
              ? 'При массовом закрытии продаётся весь остаток выбранных ордеров'
              : undefined
          }
        />
        {!isBuy && remainingForSell && !isMultiClose ? (
          <div className="mt-1 flex flex-wrap gap-1">
            {[10, 25, 50, 100].map((pct) => (
              <button
                key={pct}
                type="button"
                className="rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] text-zinc-600 hover:border-emerald-300 hover:text-emerald-700"
                onClick={() =>
                  setAmount(
                    roundTokenAmount(
                      remainingForSell.mul(pct).div(100).toFixed(tokenAmountDigits(token)),
                      effectiveMarketPrice,
                    ),
                  )
                }
                disabled={executing}
              >
                {pct}%
              </button>
            ))}
          </div>
        ) : null}
        {sellExceedsRemaining && trade ? (
          <p className="mt-1 text-xs text-red-700">
            Нельзя продать больше остатка:{' '}
            {formatTokenAmountForPrice(remainingForSell?.toString() ?? '0', effectiveMarketPrice)}{' '}
            {assetSymbol}.
          </p>
        ) : null}
      </label>
      <div className="block text-sm text-zinc-600">
        {isBuy ? 'Плачу' : 'Получаю'}
        <StablecoinSelect
          options={quoteOptions}
          value={quoteDisplay}
          onChange={setQuoteSymbol}
          balances={balanceBySymbol}
          disabled={executing}
        />
      </div>
      <div className="block text-sm text-zinc-600">
        Сеть
        <div
          className="mt-1 flex h-10 w-10 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50"
          title={chain?.name ?? 'Сеть'}
          role="img"
          aria-label={chain?.name ?? 'Сеть'}
        >
          {chainCode === 'bsc' ? (
            <BnbIcon />
          ) : chainCode === 'ethereum' ? (
            <EthIcon />
          ) : (
            <span className="text-[10px] text-zinc-400">—</span>
          )}
        </div>
      </div>
    </div>
  );
}
