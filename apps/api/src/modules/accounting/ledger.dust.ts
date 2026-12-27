import { and, eq, inArray, sql } from 'drizzle-orm';
import { assets, lotConsumptions, lots, postings, tradeGroups, type Database } from '@nexter/db';
import type { ManualTransactionResponse, WriteoffTransactionRequest } from '@nexter/contracts';
import { decimal, usdString } from '../../shared/money/decimal';
import { dustStatus } from './dust-policy';
import type { PricingService } from './pricing.service';
import type { LedgerMeta, LedgerSourceOverride } from './ledger.types';

export interface DustCleanupDeps {
  db: Database;
  pricing: PricingService;
  logger: { warn(message: string): void };
  createManual: (
    userId: string,
    input: WriteoffTransactionRequest,
    meta: LedgerMeta,
    idempotencyKey?: string,
    sourceOverride?: LedgerSourceOverride,
  ) => Promise<ManualTransactionResponse>;
}

export async function autoWriteOffDustAfterSale(
  deps: DustCleanupDeps,
  userId: string,
  transactionId: string,
  meta: LedgerMeta,
): Promise<void> {
  try {
    const groups = await deps.db
      .selectDistinct({ id: tradeGroups.id, assetId: tradeGroups.assetId })
      .from(lotConsumptions)
      .innerJoin(lots, eq(lotConsumptions.lotId, lots.id))
      .innerJoin(tradeGroups, eq(lots.tradeGroupId, tradeGroups.id))
      .where(
        and(
          eq(lotConsumptions.disposalTransactionId, transactionId),
          eq(tradeGroups.userId, userId),
          inArray(tradeGroups.status, ['open', 'partial']),
        ),
      );
    if (groups.length === 0) return;

    let priceByAsset = new Map<string, { priceUsd: string }>();
    try {
      priceByAsset = await deps.pricing.latestForAssets([
        ...new Set(groups.map((group) => group.assetId)),
      ]);
    } catch (error) {
      deps.logger.warn(
        `Automatic dust pricing failed before cleanup: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }

    for (const group of groups) {
      try {
        const [totals] = await deps.db
          .select({
            total: sql<string>`coalesce(sum(${lots.amount}), 0)::text`,
            remaining: sql<string>`coalesce(sum(${lots.remainingAmount}), 0)::text`,
            remainingCost: sql<string>`coalesce(sum(${lots.remainingCostBasisUsd}), 0)::text`,
          })
          .from(lots)
          .where(eq(lots.tradeGroupId, group.id));
        const total = decimal(totals?.total ?? '0');
        const remaining = decimal(totals?.remaining ?? '0');
        const remainingCost = decimal(totals?.remainingCost ?? '0');
        const quote = priceByAsset.get(group.assetId);
        const marketValue = quote ? remaining.mul(decimal(quote.priceUsd)) : remainingCost;
        if (
          !dustStatus({
            remainingAmount: remaining,
            totalAmount: total,
            remainingCostUsd: remainingCost,
            marketValueUsd: marketValue,
          }).isDust
        ) {
          continue;
        }

        const [firstLot] = await deps.db
          .select({ acquisitionTransactionId: lots.acquisitionTransactionId })
          .from(lots)
          .where(eq(lots.tradeGroupId, group.id))
          .limit(1);
        const [posting] = firstLot
          ? await deps.db
              .select({ accountId: postings.accountId })
              .from(postings)
              .where(
                and(
                  eq(postings.transactionId, firstLot.acquisitionTransactionId),
                  eq(postings.assetId, group.assetId),
                  sql`${postings.amount} > 0`,
                ),
              )
              .limit(1)
          : [];
        if (!posting) continue;

        const [asset] = await deps.db
          .select({ symbol: assets.symbol })
          .from(assets)
          .where(eq(assets.id, group.assetId))
          .limit(1);

        await deps.createManual(
          userId,
          {
            type: 'writeoff',
            accountId: posting.accountId,
            assetId: group.assetId,
            tradeGroupId: group.id,
            reason: `Автоматическое списание пыли: ${remaining.toFixed(18)} ${asset?.symbol ?? ''} (${usdString(marketValue)})`,
          },
          meta,
          `auto-dust:${group.id}`,
          { source: 'system', sourceId: `dust:${group.id}` },
        );
      } catch (error) {
        deps.logger.warn(
          `Automatic dust write-off failed for group ${group.id}: ${
            error instanceof Error ? error.message : 'unknown error'
          }`,
        );
      }
    }
  } catch (error) {
    deps.logger.warn(
      `Automatic dust cleanup failed after transaction ${transactionId}: ${
        error instanceof Error ? error.message : 'unknown error'
      }`,
    );
  }
}
