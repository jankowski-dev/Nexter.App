import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { ZodError } from 'zod';
import {
  assets,
  botPositions,
  botTokens,
  chains,
  tradingBots,
  watchlist,
  watchlistGroupItems,
  type BotEquitySnapshotRecord,
  type BotEventRecord,
  type BotTradeRecord,
  type Database,
  type TradingBotRecord,
} from '@nexter/db';
import type {
  BotEquityPoint,
  BotEvent,
  BotPosition,
  BotStrategyTemplate,
  BotToken,
  BotTrade,
} from '@nexter/contracts';
import type { Pool } from 'pg';
import { strategyByKey, strategyTemplates } from '@nexter/strategies';
import { decimal, usdString } from '../../shared/money/decimal';
import { MarketQuoteService } from '../market-data/market-quote.service';
import { TokenSettingsService } from '../settings/token-settings.service';

const RUNNER_LOCK_KEY = 'nexter:bot-runner';

export interface BotMeta {
  ip?: string;
  userAgent?: string;
}

export function iconForAudit(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  return value ? 'custom' : null;
}

export function toEvent(row: BotEventRecord): BotEvent {
  return {
    id: row.id,
    type: row.type,
    message: row.message,
    payload: row.payload,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toTrade(row: BotTradeRecord, asset: BotTrade['asset']): BotTrade {
  return {
    id: row.id,
    asset,
    side: row.side as BotTrade['side'],
    amount: row.amount,
    priceUsd: row.priceUsd,
    usdValue: row.usdValue,
    feeUsd: row.feeUsd,
    slippageUsd: usdString(decimal(row.slippageUsd).abs()),
    realizedPnlUsd: row.realizedPnlUsd,
    reason: row.reason,
    executedAt: row.executedAt.toISOString(),
  };
}

export function toEquityPoint(row: BotEquitySnapshotRecord): BotEquityPoint {
  return {
    capturedAt: row.capturedAt.toISOString(),
    cashUsd: row.cashUsd,
    positionsValueUsd: row.positionsValueUsd,
    equityUsd: row.equityUsd,
    realizedPnlUsd: row.realizedPnlUsd,
    unrealizedPnlUsd: row.unrealizedPnlUsd,
  };
}

export function assetContract(
  row: {
    id: string;
    chainId: string;
    symbol: string;
    name: string;
    decimals: number;
    contractAddress: string | null;
    coingeckoId: string | null;
    logoUrl: string | null;
    isStablecoin: boolean;
    isCashEquivalent: boolean;
    isVerified: boolean;
  },
  chainCode: string,
) {
  return {
    id: row.id,
    chainId: row.chainId,
    chainCode,
    symbol: row.symbol,
    name: row.name,
    decimals: row.decimals,
    contractAddress: row.contractAddress,
    coingeckoId: row.coingeckoId,
    logoUrl: row.logoUrl,
    isStablecoin: row.isStablecoin,
    isCashEquivalent: row.isCashEquivalent,
    isVerified: row.isVerified,
  };
}

export function pctString(value: number): string {
  return decimal(String(value)).toFixed(2);
}

export function uniqueAssetIds(assetIds: string[]): string[] {
  return [...new Set(assetIds)];
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  );
}

export function parseStrategyParams(
  definition: { parseParams: (value: Record<string, unknown>) => Record<string, unknown> },
  params: Record<string, unknown>,
): Record<string, unknown> {
  try {
    return definition.parseParams(params);
  } catch (error) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Invalid strategy parameters',
      details: error instanceof ZodError ? error.issues : undefined,
    });
  }
}

export async function withRunnerLock<T>(pool: Pool, fn: () => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('select pg_advisory_lock(hashtext($1)::bigint)', [RUNNER_LOCK_KEY]);
    return await fn();
  } finally {
    await client
      .query('select pg_advisory_unlock(hashtext($1)::bigint)', [RUNNER_LOCK_KEY])
      .catch(() => undefined);
    client.release();
  }
}

export async function requireBot(
  db: Database,
  userId: string,
  id: string,
): Promise<TradingBotRecord> {
  const [bot] = await db
    .select()
    .from(tradingBots)
    .where(
      and(eq(tradingBots.id, id), eq(tradingBots.userId, userId), isNull(tradingBots.archivedAt)),
    )
    .limit(1);
  if (!bot) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Bot not found' });
  return bot;
}

export function requireDefinition(key: string) {
  const definition = strategyByKey.get(key);
  if (!definition) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Unknown strategy',
    });
  }
  return definition;
}

export function template(key: string): BotStrategyTemplate {
  const definition = strategyByKey.get(key);
  const templateItem = strategyTemplates().find((item) => item.key === key);
  if (!definition || !templateItem) {
    throw new ConflictException({
      code: 'CONFLICT',
      message: 'Bot strategy is not available in this deployment',
    });
  }
  return templateItem as BotStrategyTemplate;
}

export async function loadTokens(db: Database, botId: string): Promise<BotToken[]> {
  const rows = await db
    .select({ token: botTokens, asset: assets, chainCode: chains.code })
    .from(botTokens)
    .innerJoin(assets, eq(botTokens.assetId, assets.id))
    .innerJoin(chains, eq(assets.chainId, chains.id))
    .where(eq(botTokens.botId, botId))
    .orderBy(asc(assets.symbol));

  return rows.map((row) => ({
    assetId: row.asset.id,
    symbol: row.asset.symbol,
    name: row.asset.name,
    chainCode: row.chainCode,
    logoUrl: row.asset.logoUrl,
    enabled: row.token.enabled,
  }));
}

export async function loadPositions(
  db: Database,
  quotes: MarketQuoteService,
  botId: string,
): Promise<BotPosition[]> {
  const rows = await db
    .select({ position: botPositions, asset: assets, chainCode: chains.code })
    .from(botPositions)
    .innerJoin(assets, eq(botPositions.assetId, assets.id))
    .innerJoin(chains, eq(assets.chainId, chains.id))
    .where(eq(botPositions.botId, botId))
    .orderBy(asc(assets.symbol));
  const quoteMap = await quotes.getQuotes(rows.map((row) => row.asset.id));

  return rows.map((row) => {
    const quote = quoteMap.get(row.asset.id);
    const amount = decimal(row.position.amount);
    const currentPrice = quote ? decimal(quote.priceUsd) : null;
    const value = currentPrice ? amount.mul(currentPrice) : null;
    const unrealized = value ? value.minus(decimal(row.position.costBasisUsd)) : null;
    return {
      asset: assetContract(row.asset, row.chainCode),
      amount: row.position.amount,
      avgCostUsd: row.position.avgCostUsd,
      costBasisUsd: row.position.costBasisUsd,
      currentPriceUsd: quote?.priceUsd ?? null,
      valueUsd: value ? usdString(value) : null,
      unrealizedPnlUsd: unrealized ? usdString(unrealized) : null,
      openedAt: row.position.openedAt.toISOString(),
    };
  });
}

export async function assertTokens(
  db: Database,
  tokenSettings: TokenSettingsService,
  userId: string,
  assetIds: string[],
  existingBotId?: string,
  duplicateOfBotId?: string,
): Promise<void> {
  const group = await tokenSettings.effectiveRobotGroup(userId);
  if (!group) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'No robot group is available',
      details: { missing: assetIds, groupId: null, groupName: null },
    });
  }

  const rows = await db
    .select({ assetId: watchlist.assetId })
    .from(watchlist)
    .innerJoin(watchlistGroupItems, eq(watchlistGroupItems.watchlistId, watchlist.id))
    .where(
      and(
        eq(watchlist.userId, userId),
        isNull(watchlist.archivedAt),
        eq(watchlistGroupItems.groupId, group.id),
        eq(watchlistGroupItems.userId, userId),
        inArray(watchlist.assetId, assetIds),
      ),
    );
  const found = new Set(rows.map((row) => row.assetId));

  if (existingBotId) {
    await addBotTokenAssetIds(db, existingBotId, assetIds, found);
  }

  if (duplicateOfBotId) {
    const [source] = await db
      .select({ id: tradingBots.id })
      .from(tradingBots)
      .where(
        and(
          eq(tradingBots.id, duplicateOfBotId),
          eq(tradingBots.userId, userId),
          isNull(tradingBots.archivedAt),
        ),
      )
      .limit(1);
    if (!source) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Source bot for duplication was not found',
        details: { duplicateOfBotId, groupId: group.id, groupName: group.name },
      });
    }
    await addBotTokenAssetIds(db, duplicateOfBotId, assetIds, found);
  }

  const missing = assetIds.filter((id) => !found.has(id));
  if (missing.length > 0) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'All bot tokens must be in the configured robot group',
      details: { missing, groupId: group.id, groupName: group.name },
    });
  }
}

async function addBotTokenAssetIds(
  db: Database,
  botId: string,
  assetIds: string[],
  found: Set<string>,
): Promise<void> {
  const rows = await db
    .select({ assetId: botTokens.assetId })
    .from(botTokens)
    .where(eq(botTokens.botId, botId));
  for (const row of rows) {
    if (assetIds.includes(row.assetId)) found.add(row.assetId);
  }
}

export function assertStaticLimit(
  strategyKey: string,
  params: Record<string, unknown>,
  assetIds: string[],
): void {
  if (strategyKey !== 'static_limit') return;

  if (assetIds.length !== 1) {
    throw new BadRequestException({
      code: 'BOT_STATIC_LIMIT_SINGLE_TOKEN',
      message: 'Static limit strategy requires exactly one token',
    });
  }

  const buy = Number(params.buyPriceUsd);
  const stop = Number(params.stopPriceUsd);
  const take = Number(params.takeProfitPriceUsd);
  if (
    !Number.isFinite(buy) ||
    !Number.isFinite(stop) ||
    !Number.isFinite(take) ||
    buy <= 0 ||
    stop <= 0 ||
    take <= 0 ||
    !(stop < buy && buy < take)
  ) {
    throw new BadRequestException({
      code: 'BOT_STATIC_LIMIT_PRICES',
      message: 'Static limit requires positive stop < buy < take prices',
    });
  }
}

export function assertBudget(value: string): void {
  const budget = decimal(value);
  if (budget.lt(100)) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Budget must be at least 100 USD',
    });
  }
  if (!budget.mod(100).isZero()) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Budget must be a multiple of 100 USD',
    });
  }
}
