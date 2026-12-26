import { ConflictException } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import {
  assets,
  botEquitySnapshots,
  botEvents,
  botPositions,
  botTrades,
  tradingBots,
  type Database,
} from '@nexter/db';
import type { BotDetailResponse } from '@nexter/contracts';
import type { Pool } from 'pg';
import type { AuditService } from '../../shared/audit/audit.service';
import { Decimal, decimal, usdString } from '../../shared/money/decimal';
import type { MarketQuoteService } from '../market-data/market-quote.service';
import type { TradingNotificationsService } from '../notifications/trading-notifications.service';
import { sellSlippageUsd } from './bot-math';
import { getBot } from './trading-bots.bots';
import { loadTradeStats } from './trading-bots.stats';
import { requireBot, withRunnerLock, type BotMeta } from './trading-bots.shared';

export async function closePositions(
  db: Database,
  pool: Pool,
  audit: AuditService,
  quotes: MarketQuoteService,
  tradingNotifications: TradingNotificationsService,
  userId: string,
  id: string,
  meta: BotMeta,
): Promise<BotDetailResponse> {
  return withRunnerLock(pool, async () => {
    const bot = await requireBot(db, userId, id);
    if (bot.archivedAt) {
      throw new ConflictException({ code: 'CONFLICT', message: 'Bot is archived' });
    }

    const positions = await db.select().from(botPositions).where(eq(botPositions.botId, id));
    if (positions.length === 0) return getBot(db, quotes, userId, id);

    const assetRows = await db
      .select({ id: assets.id, symbol: assets.symbol })
      .from(assets)
      .where(
        inArray(
          assets.id,
          positions.map((position) => position.assetId),
        ),
      );
    const symbolById = new Map(assetRows.map((asset) => [asset.id, asset.symbol]));
    const quoteMap = await quotes.getQuotes(positions.map((position) => position.assetId));
    const missing = positions.filter((position) => {
      const quote = quoteMap.get(position.assetId);
      return !quote || decimal(quote.priceUsd).lte(0);
    });
    if (missing.length > 0) {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'No current quote for one or more positions',
        details: {
          symbols: missing.map((position) => symbolById.get(position.assetId) ?? position.assetId),
        },
      });
    }

    const now = new Date();
    let cash = decimal(bot.cashUsd);
    let realizedTotal = new Decimal(0);
    let closedCost = new Decimal(0);

    await db.transaction(async (tx) => {
      for (const position of positions) {
        const quote = quoteMap.get(position.assetId);
        if (!quote) continue;
        const amount = decimal(position.amount);
        const rawPrice = decimal(quote.priceUsd);
        const fillPrice = rawPrice.mul(
          new Decimal(1).minus(decimal(String(bot.slippageBps)).div(10_000)),
        );
        const gross = amount.mul(fillPrice);
        const slippage = sellSlippageUsd(amount, rawPrice, gross);
        const fee = gross.mul(decimal(String(bot.feeBps))).div(10_000);
        const net = gross.minus(fee);
        const realized = net.minus(decimal(position.costBasisUsd));
        cash = cash.plus(net);
        realizedTotal = realizedTotal.plus(realized);
        closedCost = closedCost.plus(decimal(position.costBasisUsd));

        await tx.delete(botPositions).where(eq(botPositions.id, position.id));
        await tx.insert(botTrades).values({
          botId: id,
          assetId: position.assetId,
          side: 'sell',
          amount: position.amount,
          priceUsd: fillPrice.toFixed(18),
          usdValue: usdString(gross),
          feeUsd: usdString(fee),
          slippageUsd: usdString(slippage),
          realizedPnlUsd: usdString(realized),
          reason: 'принудительное закрытие',
          signal: { strategy: bot.strategyKey, price: quote.priceUsd, forced: true },
          executedAt: now,
        });
        await tx.insert(botEvents).values({
          botId: id,
          type: 'sell',
          message: `${symbolById.get(position.assetId) ?? position.assetId}: принудительное закрытие`,
          payload: {
            assetId: position.assetId,
            amount: position.amount,
            realizedPnlUsd: usdString(realized),
          },
        });
      }

      const peak = Decimal.max(decimal(bot.peakEquityUsd), cash);
      const drawdown = peak.gt(0) ? peak.minus(cash).div(peak).mul(100) : new Decimal(0);
      const maxDrawdown = Decimal.max(decimal(bot.maxDrawdownPct), drawdown);

      await tx
        .update(tradingBots)
        .set({
          cashUsd: usdString(cash),
          status: 'stopped',
          stoppedAt: now,
          lastTickAt: now,
          peakEquityUsd: usdString(peak),
          maxDrawdownPct: maxDrawdown.toFixed(2),
          updatedAt: now,
        })
        .where(eq(tradingBots.id, id));

      await tx.insert(botEvents).values({
        botId: id,
        type: 'closed_all',
        message: `Закрыто позиций: ${positions.length}`,
        payload: { positions: positions.length, realizedPnlUsd: usdString(realizedTotal) },
      });

      await audit.log(
        {
          userId,
          action: 'bot.positions_closed',
          entityType: 'trading_bot',
          entityId: id,
          before: { positions: positions.length, cashUsd: bot.cashUsd, status: bot.status },
          after: {
            positions: 0,
            cashUsd: usdString(cash),
            realizedPnlUsd: usdString(realizedTotal),
            status: 'stopped',
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
    });

    const tradeStats = await loadTradeStats(db, id);
    await db.insert(botEquitySnapshots).values({
      botId: id,
      capturedAt: now,
      cashUsd: usdString(cash),
      positionsValueUsd: '0.00000000',
      equityUsd: usdString(cash),
      realizedPnlUsd: usdString(tradeStats.realizedPnl),
      unrealizedPnlUsd: '0.00000000',
    });

    await tradingNotifications
      .botPositionsClosed(userId, {
        botId: id,
        botName: bot.name,
        positions: positions.length,
        realizedPnlUsd: usdString(realizedTotal),
        costBasisUsd: usdString(closedCost),
      })
      .catch(() => undefined);
    return getBot(db, quotes, userId, id);
  });
}
