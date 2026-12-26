import type { SwapChainCode, SwapToken } from '@nexter/contracts';
import { decimal } from '../../../shared/money/decimal';
import type { AssetsService } from '../../accounting/assets.service';
import type { PricingService } from '../../accounting/pricing.service';
import { isCashEquivalentSymbol } from '../token-registry';
import { quoteImpactBps } from './shared';

export class SwapMarketImpact {
  constructor(
    private readonly assets: AssetsService,
    private readonly pricing: PricingService,
  ) {}

  async marketPriceImpactBps(
    chain: SwapChainCode,
    tokenIn: SwapToken,
    tokenOut: SwapToken,
    amountIn: string,
    amountOut: string,
    amountInUsd: string,
    amountOutUsd: string | null,
  ): Promise<number | null> {
    const [inAsset, outAsset] = await Promise.all([
      this.assets.findForSwapToken(chain, tokenIn),
      this.assets.findForSwapToken(chain, tokenOut),
    ]);
    const assetIds = [inAsset?.id, outAsset?.id].filter((id): id is string => Boolean(id));
    const prices = await this.pricing.latestForAssets(assetIds);
    const inputUsd = decimal(amountInUsd);

    if (!isCashEquivalentSymbol(tokenOut.symbol) && outAsset) {
      const price = prices.get(outAsset.id)?.priceUsd;
      if (price) {
        return quoteImpactBps(inputUsd, decimal(amountOut).mul(price));
      }
    }

    if (!isCashEquivalentSymbol(tokenIn.symbol) && inAsset) {
      const price = prices.get(inAsset.id)?.priceUsd;
      const outputUsd = isCashEquivalentSymbol(tokenOut.symbol)
        ? decimal(amountOut)
        : amountOutUsd
          ? decimal(amountOutUsd)
          : null;
      if (price && outputUsd) {
        return quoteImpactBps(decimal(amountIn).mul(price), outputUsd);
      }
    }

    return null;
  }
}
