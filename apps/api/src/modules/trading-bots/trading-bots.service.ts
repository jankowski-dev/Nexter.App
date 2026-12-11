import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import { ZodError } from 'zod';
import {
  assets,
  botEquitySnapshots,
  botEvents,
  botPositions,
  botSignals,
  botTokens,
  botTrades,
  chains,
  settings,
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
  BotAggregateStats,
  BotCreateRequest,
  BotDetailResponse,
  BotEquityPoint,
  BotEquityResponse,
  BotEvent,
  BotEventsResponse,
  BotPosition,
  BotSignal,
  BotSignalsResponse,
  BotStatsPeriod,
  BotStrategyTemplate,
  BotStrategiesResponse,
  BotSummary,
  BotToken,
  BotTrade,
  BotTradeSummariesResponse,
  BotTradesResponse,
  TradingBotsResponse,
  BotUpdateRequest,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB, DB_POOL } from '../../shared/db/db.module';
import { Decimal, decimal, usdString } from '../../shared/money/decimal';
import { resolveTimezone } from '../accounting/report-period';
import { MarketQuoteService } from '../market-data/market-quote.service';
import { TradingNotificationsService } from '../notifications/trading-notifications.service';
import { TokenSettingsService } from '../settings/token-settings.service';
import { strategyByKey, strategyTemplates } from '@nexter/strategies';
import { sellSlippageUsd } from './bot-math';
import type { Pool } from 'pg';

const RUNNER_LOCK_KEY = 'nexter:bot-runner';

interface BotMeta {
  ip?: string;
  userAgent?: string;
}

function iconForAudit(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  return value ? 'custom' : null;
}

function toEvent(row: BotEventRecord): BotEvent {
  return {
    id: row.id,
    type: row.type,
    message: row.message,
    payload: row.payload,
    createdAt: row.createdAt.toISOString(),
  };
}

function toTrade(row: BotTradeRecord, asset: BotTrade['asset']): BotTrade {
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

function toEquityPoint(row: BotEquitySnapshotRecord): BotEquityPoint {
  return {
    capturedAt: row.capturedAt.toISOString(),
    cashUsd: row.cashUsd,
    positionsValueUsd: row.positionsValueUsd,
    equityUsd: row.equityUsd,
    realizedPnlUsd: row.realizedPnlUsd,
    unrealizedPnlUsd: row.unrealizedPnlUsd,
  };
}

function assetContract(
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

function pctString(value: number): string {
  return decimal(String(value)).toFixed(2);
}

function uniqueAssetIds(assetIds: string[]): string[] {
  return [...new Set(assetIds)];
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  );
}

function parseStrategyParams(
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

@Injectable()
export class TradingBotsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(DB_POOL) private readonly pool: Pool,
    private readonly audit: AuditService,
    private readonly quotes: MarketQuoteService,
    private readonly tradingNotifications: TradingNotificationsService,
    private readonly tokenSettings: TokenSettingsService,
  ) {}

  private async withRunnerLock<T>(fn: () => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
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

  templates(): BotStrategyTemplate[] {
    return strategyTemplates() as BotStrategyTemplate[];
  }

  async listStrategies(): Promise<BotStrategiesResponse> {
    return { data: this.templates() };
  }

  async listBots(
    userId: string,
    includeArchived = false,
    period?: BotStatsPeriod,
  ): Promise<TradingBotsResponse> {
    const where = includeArchived
      ? eq(tradingBots.userId, userId)
      : and(eq(tradingBots.userId, userId), isNull(tradingBots.archivedAt));

    const rows = await this.db
      .select()
      .from(tradingBots)
      .where(where)
      .orderBy(desc(tradingBots.createdAt));
    const window = period ? await this.resolveStatsWindow(userId, period) : null;
    const data = await Promise.all(rows.map((row) => this.toSummary(row, window ?? undefined)));

    return { data };
  }

  async aggregateStats(userId: string, period: BotStatsPeriod): Promise<BotAggregateStats> {
    const window = await this.resolveStatsWindow(userId, period);
    const tradeWhere = and(
      eq(tradingBots.userId, userId),
      isNull(tradingBots.archivedAt),
      eq(botTrades.side, 'sell'),
      gte(botTrades.executedAt, window.from),
      lt(botTrades.executedAt, window.to),
    );

    const [totalsRows, budgetRows] = await Promise.all([
      this.db
        .select({
          grossProfit: sql<string>`coalesce(sum(case when ${botTrades.realizedPnlUsd} > 0 then ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
          grossLoss: sql<string>`coalesce(sum(case when ${botTrades.realizedPnlUsd} < 0 then -1 * ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
          closedTrades: sql<number>`count(*)::int`,
          activeBots: sql<number>`count(distinct ${botTrades.botId})::int`,
        })
        .from(botTrades)
        .innerJoin(tradingBots, eq(botTrades.botId, tradingBots.id))
        .where(tradeWhere),
      this.db
        .select({
          budget: sql<string>`coalesce(sum(${tradingBots.budgetUsd}), 0)::text`,
          botsCount: sql<number>`count(*)::int`,
        })
        .from(tradingBots)
        .where(and(eq(tradingBots.userId, userId), isNull(tradingBots.archivedAt))),
    ]);

    const totals = totalsRows[0];
    const budgetRow = budgetRows[0];
    if (!totals || !budgetRow) throw new Error('Failed to aggregate robot stats');

    const grossProfit = decimal(totals.grossProfit);
    const grossLoss = decimal(totals.grossLoss);
    const pl = grossProfit.minus(grossLoss);
    const budget = decimal(budgetRow.budget);

    return {
      period,
      from: window.from.toISOString(),
      to: window.to.toISOString(),
      plUsd: usdString(pl),
      grossProfitUsd: usdString(grossProfit),
      grossLossUsd: usdString(grossLoss),
      profitFactor: grossLoss.gt(0) ? grossProfit.div(grossLoss).toFixed(2) : null,
      budgetUsd: usdString(budget),
      plPct: budget.gt(0) ? pl.div(budget).mul(100).toFixed(2) : null,
      botsCount: Number(budgetRow.botsCount),
      activeBotsCount: Number(totals.activeBots),
      closedTradesCount: Number(totals.closedTrades),
    };
  }

  private async resolveStatsWindow(
    userId: string,
    period: BotStatsPeriod,
  ): Promise<{ from: Date; to: Date }> {
    const [settingsRow] = await this.db
      .select({ timezone: settings.timezone })
      .from(settings)
      .where(eq(settings.userId, userId))
      .limit(1);
    const timezone = resolveTimezone(settingsRow?.timezone);
    const timezoneLiteral = sql.raw(`'${timezone.replaceAll("'", "''")}'`);
    const start =
      period === '24h'
        ? sql`now() - interval '24 hours'`
        : period === 'today'
          ? sql`date_trunc('day', now() at time zone ${timezoneLiteral}) at time zone ${timezoneLiteral}`
          : period === '7d'
            ? sql`(date_trunc('day', now() at time zone ${timezoneLiteral}) - interval '6 days') at time zone ${timezoneLiteral}`
            : sql`date_trunc('month', now() at time zone ${timezoneLiteral}) at time zone ${timezoneLiteral}`;
    const boundaries = await this.db.execute(sql`select ${start} as from_ts, now() as to_ts`);
    const boundary = boundaries.rows[0] as
      { from_ts: Date | string; to_ts: Date | string } | undefined;
    if (!boundary) throw new Error('Failed to resolve robot stats period');

    return { from: new Date(boundary.from_ts), to: new Date(boundary.to_ts) };
  }

  async getBot(userId: string, id: string): Promise<BotDetailResponse> {
    const bot = await this.requireBot(userId, id);

    const [tokens, positions, summary] = await Promise.all([
      this.loadTokens(id),
      this.loadPositions(id),
      this.toSummary(bot),
    ]);

    return {
      bot: summary,
      strategy: this.template(bot.strategyKey),
      strategyParams: bot.strategyParams,
      tokens,
      positions,
    };
  }

  async createBot(
    userId: string,
    input: BotCreateRequest,
    meta: BotMeta,
  ): Promise<BotDetailResponse> {
    const definition = this.requireDefinition(input.strategyKey);
    const strategyParams = parseStrategyParams(
      definition,
      input.strategyParams ?? definition.defaultParams,
    );
    const tokenAssetIds = uniqueAssetIds(input.tokenAssetIds);
    await this.assertTokens(userId, tokenAssetIds, undefined, input.duplicateOfBotId);
    this.assertBudget(input.budgetUsd);
    this.assertStaticLimit(definition.key, strategyParams, tokenAssetIds);

    const cash = usdString(decimal(input.budgetUsd));
    let id: string;

    try {
      id = await this.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(tradingBots)
          .values({
            userId,
            strategyKey: definition.key,
            strategyParams,
            name: input.name,
            description: input.description ?? '',
            icon: input.icon ?? null,
            origin: 'manual',
            aiProfileId: null,
            aiCandidateId: null,
            evaluationTimeframe: null,
            strategySource: 'manual',
            status: 'draft',
            budgetUsd: cash,
            cashUsd: cash,
            maxPositions: input.maxPositions,
            positionSizePct: pctString(input.positionSizePct),
            feeBps: input.feeBps,
            slippageBps: input.slippageBps,
            maxDailyLossPct: pctString(input.maxDailyLossPct),
            cooldownMinutes: input.cooldownMinutes,
            peakEquityUsd: cash,
            maxDrawdownPct: '0.00',
          })
          .returning({ id: tradingBots.id });

        if (!created) throw new Error('Failed to create bot');

        await tx.insert(botTokens).values(
          tokenAssetIds.map((assetId) => ({
            botId: created.id,
            assetId,
          })),
        );

        await tx.insert(botEvents).values({
          botId: created.id,
          type: 'created',
          message: 'Бот создан',
          payload: {
            strategyKey: definition.key,
          },
        });

        await this.audit.log(
          {
            userId,
            action: 'bot.created',
            entityType: 'trading_bot',
            entityId: created.id,
            after: {
              name: input.name,
              strategyKey: definition.key,
              strategyParams,
              budgetUsd: cash,
              tokenAssetIds,
              icon: iconForAudit(input.icon),
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );

        return created.id;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'A bot with this name already exists',
        });
      }
      throw error;
    }

    return this.getBot(userId, id);
  }

  async updateBot(
    userId: string,
    id: string,
    input: BotUpdateRequest,
    meta: BotMeta,
  ): Promise<BotDetailResponse> {
    const bot = await this.requireBot(userId, id);
    if (bot.status === 'running') {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'Stop the bot before changing its settings',
      });
    }

    let nextStrategyKey: string | undefined;
    let nextStrategyParams: Record<string, unknown> | undefined;
    if (input.strategyKey !== undefined) {
      const definition = this.requireDefinition(input.strategyKey);
      nextStrategyKey = definition.key;
      nextStrategyParams = parseStrategyParams(
        definition,
        input.strategyParams ?? definition.defaultParams,
      );
    } else if (input.strategyParams !== undefined) {
      const definition = this.requireDefinition(bot.strategyKey);
      nextStrategyParams = parseStrategyParams(definition, input.strategyParams);
    }
    const strategyChanged = input.strategyKey !== undefined || input.strategyParams !== undefined;
    const tokenAssetIds =
      input.tokenAssetIds !== undefined ? uniqueAssetIds(input.tokenAssetIds) : undefined;
    let removedWithPosition: string[] = [];
    if (tokenAssetIds !== undefined) {
      await this.assertTokens(userId, tokenAssetIds, id);
      const openPositionRows = await this.db
        .select({ assetId: botPositions.assetId })
        .from(botPositions)
        .where(eq(botPositions.botId, id));
      const nextTokens = new Set(tokenAssetIds);
      // Positions stay open after their token is removed. The runner keeps managing
      // exits for them but will not open new positions in that asset.
      removedWithPosition = openPositionRows
        .map((row) => row.assetId)
        .filter((assetId) => !nextTokens.has(assetId));
    }

    const effectiveStrategyKey = nextStrategyKey ?? bot.strategyKey;
    const effectiveStrategyParams =
      nextStrategyParams ?? (bot.strategyParams as Record<string, unknown>);
    const effectiveTokenAssetIds =
      tokenAssetIds ??
      (
        await this.db
          .select({ assetId: botTokens.assetId })
          .from(botTokens)
          .where(eq(botTokens.botId, id))
      ).map((row) => row.assetId);
    this.assertStaticLimit(effectiveStrategyKey, effectiveStrategyParams, effectiveTokenAssetIds);

    try {
      await this.db.transaction(async (tx) => {
        await tx
          .update(tradingBots)
          .set({
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.icon !== undefined ? { icon: input.icon } : {}),
            ...(nextStrategyKey !== undefined ? { strategyKey: nextStrategyKey } : {}),
            ...(nextStrategyParams !== undefined ? { strategyParams: nextStrategyParams } : {}),
            ...(input.maxPositions !== undefined ? { maxPositions: input.maxPositions } : {}),
            ...(input.positionSizePct !== undefined
              ? { positionSizePct: pctString(input.positionSizePct) }
              : {}),
            ...(input.feeBps !== undefined ? { feeBps: input.feeBps } : {}),
            ...(input.slippageBps !== undefined ? { slippageBps: input.slippageBps } : {}),
            ...(input.maxDailyLossPct !== undefined
              ? { maxDailyLossPct: pctString(input.maxDailyLossPct) }
              : {}),
            ...(input.cooldownMinutes !== undefined
              ? { cooldownMinutes: input.cooldownMinutes }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(tradingBots.id, id));

        if (tokenAssetIds !== undefined) {
          await tx.delete(botTokens).where(eq(botTokens.botId, id));
          await tx
            .insert(botTokens)
            .values(tokenAssetIds.map((assetId) => ({ botId: id, assetId })));

          if (removedWithPosition.length > 0) {
            await tx.insert(botEvents).values({
              botId: id,
              type: 'token_removed',
              message:
                'Токен удалён из робота. Открытая позиция остаётся и будет закрыта по сигналу стратегии.',
              payload: { assetIds: removedWithPosition },
            });
          }
        }

        if (strategyChanged) {
          // bot_signals is diagnostic state and the application role has no DELETE
          // grant. Reset it in place so strategy/token edits remain possible.
          await tx
            .update(botSignals)
            .set({
              priceUsd: null,
              change24hPct: null,
              action: 'hold',
              reason: 'Ожидает первого тика',
              hasPosition: false,
              strategyState: {},
              updatedAt: new Date(),
            })
            .where(eq(botSignals.botId, id));
        } else if (tokenAssetIds !== undefined) {
          // Removed tokens keep their strategy state so an orphaned position can
          // still be closed by the same exit logic.
          await tx
            .update(botSignals)
            .set({
              priceUsd: null,
              change24hPct: null,
              action: 'hold',
              reason: 'Ожидает первого тика',
              hasPosition: false,
              strategyState: {},
              updatedAt: new Date(),
            })
            .where(and(eq(botSignals.botId, id), inArray(botSignals.assetId, tokenAssetIds)));
        }

        await this.audit.log(
          {
            userId,
            action: 'bot.updated',
            entityType: 'trading_bot',
            entityId: id,
            before: { name: bot.name, status: bot.status },
            after: {
              ...input,
              ...(input.icon !== undefined ? { icon: iconForAudit(input.icon) } : {}),
            },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'A bot with this name already exists',
        });
      }
      throw error;
    }

    return this.getBot(userId, id);
  }

  async startBot(userId: string, id: string, meta: BotMeta): Promise<BotDetailResponse> {
    const bot = await this.requireBot(userId, id);
    if (bot.archivedAt) {
      throw new ConflictException({ code: 'CONFLICT', message: 'Bot is archived' });
    }
    if (bot.status === 'running') {
      return this.getBot(userId, id);
    }
    const tokens = await this.loadTokens(id);
    if (tokens.length === 0) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Bot has no tokens' });
    }

    const definition = strategyByKey.get(bot.strategyKey);
    if (!definition) {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'Bot strategy is not available in this deployment',
      });
    }
    parseStrategyParams(definition, bot.strategyParams);

    await this.db.transaction(async (tx) => {
      await tx
        .update(tradingBots)
        .set({
          status: 'running',
          startedAt: new Date(),
          stoppedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(tradingBots.id, id));
      await tx.insert(botEvents).values({
        botId: id,
        type: 'started',
        message: 'Бот запущен',
        payload: {},
      });
      await this.audit.log(
        {
          userId,
          action: 'bot.started',
          entityType: 'trading_bot',
          entityId: id,
          before: { status: bot.status },
          after: { status: 'running' },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
    });

    return this.getBot(userId, id);
  }

  async stopBot(userId: string, id: string, meta: BotMeta): Promise<BotDetailResponse> {
    return this.withRunnerLock(async () => {
      const bot = await this.requireBot(userId, id);
      if (bot.status === 'stopped') {
        return this.getBot(userId, id);
      }
      await this.db.transaction(async (tx) => {
        await tx
          .update(tradingBots)
          .set({ status: 'stopped', stoppedAt: new Date(), updatedAt: new Date() })
          .where(eq(tradingBots.id, id));
        await tx.insert(botEvents).values({
          botId: id,
          type: 'stopped',
          message: 'Бот остановлен',
          payload: {},
        });
        await this.audit.log(
          {
            userId,
            action: 'bot.stopped',
            entityType: 'trading_bot',
            entityId: id,
            before: { status: bot.status },
            after: { status: 'stopped' },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
      });
      await this.tradingNotifications
        .botStopped(userId, {
          botId: id,
          botName: bot.name,
          reason: 'остановлен владельцем',
        })
        .catch(() => undefined);
      return this.getBot(userId, id);
    });
  }

  async resetBot(userId: string, id: string, meta: BotMeta): Promise<BotDetailResponse> {
    return this.withRunnerLock(async () => {
      const bot = await this.requireBot(userId, id);
      await this.db.transaction(async (tx) => {
        await tx.delete(botPositions).where(eq(botPositions.botId, id));
        await tx.delete(botTrades).where(eq(botTrades.botId, id));
        await tx.delete(botEquitySnapshots).where(eq(botEquitySnapshots.botId, id));
        await tx
          .update(botSignals)
          .set({
            priceUsd: null,
            change24hPct: null,
            action: 'hold',
            reason: 'Ожидает первого тика',
            hasPosition: false,
            strategyState: {},
            updatedAt: new Date(),
          })
          .where(eq(botSignals.botId, id));
        await tx
          .update(tradingBots)
          .set({
            status: 'stopped',
            cashUsd: bot.budgetUsd,
            peakEquityUsd: bot.budgetUsd,
            maxDrawdownPct: '0.00',
            startedAt: null,
            stoppedAt: null,
            lastTickAt: null,
            updatedAt: new Date(),
          })
          .where(eq(tradingBots.id, id));
        await tx.insert(botEvents).values({
          botId: id,
          type: 'reset',
          message: 'Бумажное состояние сброшено',
          payload: { budgetUsd: bot.budgetUsd },
        });
        await this.audit.log(
          {
            userId,
            action: 'bot.reset',
            entityType: 'trading_bot',
            entityId: id,
            before: { cashUsd: bot.cashUsd, status: bot.status },
            after: { cashUsd: bot.budgetUsd, status: 'stopped' },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
      });
      return this.getBot(userId, id);
    });
  }

  async closePositions(userId: string, id: string, meta: BotMeta): Promise<BotDetailResponse> {
    return this.withRunnerLock(async () => {
      const bot = await this.requireBot(userId, id);
      if (bot.archivedAt) {
        throw new ConflictException({ code: 'CONFLICT', message: 'Bot is archived' });
      }

      const positions = await this.db.select().from(botPositions).where(eq(botPositions.botId, id));
      if (positions.length === 0) return this.getBot(userId, id);

      const assetRows = await this.db
        .select({ id: assets.id, symbol: assets.symbol })
        .from(assets)
        .where(
          inArray(
            assets.id,
            positions.map((position) => position.assetId),
          ),
        );
      const symbolById = new Map(assetRows.map((asset) => [asset.id, asset.symbol]));
      const quoteMap = await this.quotes.getQuotes(positions.map((position) => position.assetId));
      const missing = positions.filter((position) => {
        const quote = quoteMap.get(position.assetId);
        return !quote || decimal(quote.priceUsd).lte(0);
      });
      if (missing.length > 0) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'No current quote for one or more positions',
          details: {
            symbols: missing.map(
              (position) => symbolById.get(position.assetId) ?? position.assetId,
            ),
          },
        });
      }

      const now = new Date();
      let cash = decimal(bot.cashUsd);
      let realizedTotal = new Decimal(0);
      let closedCost = new Decimal(0);

      await this.db.transaction(async (tx) => {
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

        await this.audit.log(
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

      const tradeStats = await this.loadTradeStats(id);
      await this.db.insert(botEquitySnapshots).values({
        botId: id,
        capturedAt: now,
        cashUsd: usdString(cash),
        positionsValueUsd: '0.00000000',
        equityUsd: usdString(cash),
        realizedPnlUsd: usdString(tradeStats.realizedPnl),
        unrealizedPnlUsd: '0.00000000',
      });

      await this.tradingNotifications
        .botPositionsClosed(userId, {
          botId: id,
          botName: bot.name,
          positions: positions.length,
          realizedPnlUsd: usdString(realizedTotal),
          costBasisUsd: usdString(closedCost),
        })
        .catch(() => undefined);
      return this.getBot(userId, id);
    });
  }

  async deleteBot(userId: string, id: string, meta: BotMeta): Promise<void> {
    const bot = await this.requireBot(userId, id);
    const [openPosition] = await this.db
      .select({ id: botPositions.id })
      .from(botPositions)
      .where(eq(botPositions.botId, id))
      .limit(1);
    if (openPosition) {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'Close all positions before deleting the bot',
      });
    }
    await this.db.transaction(async (tx) => {
      // Wait for a running tick to finish, then re-check positions inside the lock.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'nexter:bot-runner'})::bigint)`);
      const [stillOpen] = await tx
        .select({ id: botPositions.id })
        .from(botPositions)
        .where(eq(botPositions.botId, id))
        .limit(1);
      if (stillOpen) {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'Close all positions before deleting the bot',
        });
      }

      // The API role intentionally has no DELETE on trading_bots, so purge the
      // telemetry child rows and keep an archived parent row. Signals have no
      // DELETE grant either, so they are reset to a tombstone in place.
      await tx.delete(botTokens).where(eq(botTokens.botId, id));
      await tx.delete(botTrades).where(eq(botTrades.botId, id));
      await tx.delete(botEquitySnapshots).where(eq(botEquitySnapshots.botId, id));
      await tx.delete(botEvents).where(eq(botEvents.botId, id));
      await tx
        .update(botSignals)
        .set({
          priceUsd: null,
          change24hPct: null,
          action: 'hold',
          reason: 'Бот удалён',
          hasPosition: false,
          strategyState: {},
          updatedAt: new Date(),
        })
        .where(eq(botSignals.botId, id));

      const now = new Date();
      await tx
        .update(tradingBots)
        .set({ status: 'stopped', stoppedAt: now, archivedAt: now, updatedAt: now })
        .where(eq(tradingBots.id, id));

      await this.audit.log(
        {
          userId,
          action: 'bot.deleted',
          entityType: 'trading_bot',
          entityId: id,
          before: {
            name: bot.name,
            status: bot.status,
            strategyKey: bot.strategyKey,
            strategyParams: bot.strategyParams,
            budgetUsd: bot.budgetUsd,
            startedAt: bot.startedAt?.toISOString() ?? null,
            archivedAt: bot.archivedAt?.toISOString() ?? null,
          },
          after: { deleted: true, telemetryPurged: true, archiveRetained: true },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
    });
  }

  async trades(userId: string, id: string, limit: number, offset = 0): Promise<BotTradesResponse> {
    await this.requireBot(userId, id);
    const rows = await this.db
      .select({ trade: botTrades, asset: assets, chainCode: chains.code })
      .from(botTrades)
      .innerJoin(assets, eq(botTrades.assetId, assets.id))
      .innerJoin(chains, eq(assets.chainId, chains.id))
      .where(eq(botTrades.botId, id))
      .orderBy(desc(botTrades.executedAt))
      .limit(limit)
      .offset(offset);

    return {
      data: rows.map((row) => toTrade(row.trade, assetContract(row.asset, row.chainCode))),
    };
  }

  async tradeSummaries(userId: string, id: string): Promise<BotTradeSummariesResponse> {
    await this.requireBot(userId, id);
    const rows = await this.db
      .select({
        asset: assets,
        chainCode: chains.code,
        realizedPnl: sql<string>`coalesce(sum(case when ${botTrades.side} = 'sell' then ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
        grossProfit: sql<string>`coalesce(sum(case when ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} > 0 then ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
        grossLoss: sql<string>`coalesce(sum(case when ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} < 0 then -1 * ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
        tradesCount: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell'))::int`,
        wins: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} > 0))::int`,
        losses: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} < 0))::int`,
      })
      .from(botTrades)
      .innerJoin(assets, eq(botTrades.assetId, assets.id))
      .innerJoin(chains, eq(assets.chainId, chains.id))
      .where(eq(botTrades.botId, id))
      .groupBy(assets.id, chains.code)
      .orderBy(desc(sql`count(*)`));

    return {
      data: rows.map((row) => ({
        asset: assetContract(row.asset, row.chainCode),
        realizedPnlUsd: row.realizedPnl,
        grossProfitUsd: row.grossProfit,
        grossLossUsd: row.grossLoss,
        tradesCount: Number(row.tradesCount),
        wins: Number(row.wins),
        losses: Number(row.losses),
      })),
    };
  }

  async events(userId: string, id: string, limit: number, offset = 0): Promise<BotEventsResponse> {
    await this.requireBot(userId, id);
    const rows = await this.db
      .select()
      .from(botEvents)
      .where(eq(botEvents.botId, id))
      .orderBy(desc(botEvents.createdAt))
      .limit(limit)
      .offset(offset);
    return { data: rows.map(toEvent) };
  }

  async equity(
    userId: string,
    id: string,
    limit: number,
    offset = 0,
    days?: number,
  ): Promise<BotEquityResponse> {
    await this.requireBot(userId, id);
    const since = days ? new Date(Date.now() - days * 86_400_000) : null;

    if (days && days > 2) {
      const bucket =
        days <= 45
          ? sql`date_trunc('hour', ${botEquitySnapshots.capturedAt})`
          : sql`date_trunc('day', ${botEquitySnapshots.capturedAt})`;
      const rows = await this.db
        .select({
          capturedAt: sql<string>`max(${botEquitySnapshots.capturedAt})::text`,
          cashUsd: sql<string>`(array_agg(${botEquitySnapshots.cashUsd} order by ${botEquitySnapshots.capturedAt} desc))[1]::text`,
          positionsValueUsd: sql<string>`(array_agg(${botEquitySnapshots.positionsValueUsd} order by ${botEquitySnapshots.capturedAt} desc))[1]::text`,
          equityUsd: sql<string>`(array_agg(${botEquitySnapshots.equityUsd} order by ${botEquitySnapshots.capturedAt} desc))[1]::text`,
          realizedPnlUsd: sql<string>`(array_agg(${botEquitySnapshots.realizedPnlUsd} order by ${botEquitySnapshots.capturedAt} desc))[1]::text`,
          unrealizedPnlUsd: sql<string>`(array_agg(${botEquitySnapshots.unrealizedPnlUsd} order by ${botEquitySnapshots.capturedAt} desc))[1]::text`,
        })
        .from(botEquitySnapshots)
        .where(
          and(
            eq(botEquitySnapshots.botId, id),
            since ? gte(botEquitySnapshots.capturedAt, since) : undefined,
          ),
        )
        .groupBy(bucket)
        .orderBy(bucket);

      return {
        data: rows.map((row) => ({
          capturedAt: new Date(row.capturedAt).toISOString(),
          cashUsd: row.cashUsd,
          positionsValueUsd: row.positionsValueUsd,
          equityUsd: row.equityUsd,
          realizedPnlUsd: row.realizedPnlUsd,
          unrealizedPnlUsd: row.unrealizedPnlUsd,
        })),
      };
    }

    const rows = await this.db
      .select()
      .from(botEquitySnapshots)
      .where(
        and(
          eq(botEquitySnapshots.botId, id),
          since ? gte(botEquitySnapshots.capturedAt, since) : undefined,
        ),
      )
      .orderBy(asc(botEquitySnapshots.capturedAt))
      .limit(limit)
      .offset(offset);
    return { data: rows.map(toEquityPoint) };
  }

  async signals(userId: string, id: string): Promise<BotSignalsResponse> {
    await this.requireBot(userId, id);
    const [tokens, rows] = await Promise.all([
      this.loadTokens(id),
      this.db.select().from(botSignals).where(eq(botSignals.botId, id)),
    ]);
    const byAsset = new Map(rows.map((row) => [row.assetId, row]));

    return {
      data: tokens.map((token) => {
        const signal = byAsset.get(token.assetId);
        return {
          assetId: token.assetId,
          symbol: token.symbol,
          name: token.name,
          chainCode: token.chainCode,
          logoUrl: token.logoUrl,
          priceUsd: signal?.priceUsd ?? null,
          change24hPct: signal?.change24hPct ?? null,
          action: (signal?.action ?? 'hold') as BotSignal['action'],
          reason: signal?.reason ?? 'Ожидает первого тика',
          hasPosition: signal?.hasPosition ?? false,
          updatedAt: signal?.updatedAt.toISOString() ?? null,
        };
      }),
    };
  }

  private async toSummary(
    bot: TradingBotRecord,
    window?: { from: Date; to: Date },
  ): Promise<BotSummary> {
    const [positions, tradeStats, periodTradeStats] = await Promise.all([
      this.loadPositions(bot.id),
      this.loadTradeStats(bot.id),
      window ? this.loadTradeStats(bot.id, window) : Promise.resolve(null),
    ]);

    const positionsValue = positions.reduce(
      (total, position) => total.plus(decimal(position.valueUsd ?? position.costBasisUsd)),
      new Decimal(0),
    );
    const unrealized = positions.reduce(
      (total, position) => total.plus(decimal(position.unrealizedPnlUsd ?? '0')),
      new Decimal(0),
    );
    const realized = tradeStats.realizedPnl;
    const wins = tradeStats.wins;
    const losses = tradeStats.losses;
    const grossProfit = tradeStats.grossProfit;
    const grossLoss = tradeStats.grossLoss;
    const equity = decimal(bot.cashUsd).plus(positionsValue);

    return {
      id: bot.id,
      name: bot.name,
      description: bot.description,
      icon: bot.icon,
      status: bot.status as BotSummary['status'],
      strategy: {
        key: bot.strategyKey as BotSummary['strategy']['key'],
        name: strategyByKey.get(bot.strategyKey)?.name ?? bot.strategyKey,
        icon: strategyByKey.get(bot.strategyKey)?.icon ?? 'beaker',
        kind: strategyByKey.get(bot.strategyKey)?.kind ?? 'system',
      },
      budgetUsd: bot.budgetUsd,
      cashUsd: bot.cashUsd,
      maxPositions: bot.maxPositions,
      positionSizePct: Number(bot.positionSizePct),
      feeBps: bot.feeBps,
      slippageBps: bot.slippageBps,
      maxDailyLossPct: Number(bot.maxDailyLossPct),
      cooldownMinutes: bot.cooldownMinutes,
      origin: bot.origin === 'ai' ? 'ai' : 'manual',
      aiCandidateId: bot.aiCandidateId ?? null,
      evaluationTimeframe: bot.evaluationTimeframe ?? null,
      startedAt: bot.startedAt?.toISOString() ?? null,
      stoppedAt: bot.stoppedAt?.toISOString() ?? null,
      lastTickAt: bot.lastTickAt?.toISOString() ?? null,
      archivedAt: bot.archivedAt?.toISOString() ?? null,
      createdAt: bot.createdAt.toISOString(),
      updatedAt: bot.updatedAt.toISOString(),
      stats: {
        budgetUsd: bot.budgetUsd,
        cashUsd: bot.cashUsd,
        positionsValueUsd: usdString(positionsValue),
        equityUsd: usdString(equity),
        realizedPnlUsd: usdString(realized),
        unrealizedPnlUsd: usdString(unrealized),
        totalPnlUsd: usdString(equity.minus(decimal(bot.budgetUsd))),
        grossProfitUsd: usdString(grossProfit),
        grossLossUsd: usdString(grossLoss),
        profitFactor: grossLoss.gt(0) ? grossProfit.div(grossLoss).toFixed(2) : null,
        winRate: wins + losses > 0 ? ((wins / (wins + losses)) * 100).toFixed(2) : null,
        tradesCount: tradeStats.tradesCount,
        buysCount: tradeStats.buysCount,
        wins,
        losses,
        openPositions: positions.length,
        maxDrawdownPct: decimal(bot.maxDrawdownPct).toFixed(2),
      },
      periodStats:
        window && periodTradeStats
          ? {
              from: window.from.toISOString(),
              to: window.to.toISOString(),
              realizedPnlUsd: usdString(periodTradeStats.realizedPnl),
              grossProfitUsd: usdString(periodTradeStats.grossProfit),
              grossLossUsd: usdString(periodTradeStats.grossLoss),
              profitFactor: periodTradeStats.grossLoss.gt(0)
                ? periodTradeStats.grossProfit.div(periodTradeStats.grossLoss).toFixed(2)
                : null,
              winRate:
                periodTradeStats.wins + periodTradeStats.losses > 0
                  ? (
                      (periodTradeStats.wins / (periodTradeStats.wins + periodTradeStats.losses)) *
                      100
                    ).toFixed(2)
                  : null,
              realizedPct: decimal(bot.budgetUsd).gt(0)
                ? periodTradeStats.realizedPnl.div(bot.budgetUsd).mul(100).toFixed(2)
                : null,
              closedTradesCount: periodTradeStats.tradesCount,
              buysCount: periodTradeStats.buysCount,
              wins: periodTradeStats.wins,
              losses: periodTradeStats.losses,
            }
          : null,
    };
  }

  private async loadTradeStats(
    botId: string,
    window?: { from: Date; to: Date },
  ): Promise<{
    tradesCount: number;
    buysCount: number;
    realizedPnl: Decimal;
    wins: number;
    losses: number;
    grossProfit: Decimal;
    grossLoss: Decimal;
  }> {
    const where = window
      ? and(
          eq(botTrades.botId, botId),
          gte(botTrades.executedAt, window.from),
          lt(botTrades.executedAt, window.to),
        )
      : eq(botTrades.botId, botId);
    const [row] = await this.db
      .select({
        tradesCount: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell'))::int`,
        buysCount: sql<number>`(count(*) filter (where ${botTrades.side} = 'buy'))::int`,
        realizedPnl: sql<string>`coalesce(sum(${botTrades.realizedPnlUsd}) filter (where ${botTrades.side} = 'sell'), 0)::text`,
        wins: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} > 0))::int`,
        losses: sql<number>`(count(*) filter (where ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} < 0))::int`,
        grossProfit: sql<string>`coalesce(sum(case when ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} > 0 then ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
        grossLoss: sql<string>`coalesce(sum(case when ${botTrades.side} = 'sell' and ${botTrades.realizedPnlUsd} < 0 then -1 * ${botTrades.realizedPnlUsd} else 0 end), 0)::text`,
      })
      .from(botTrades)
      .where(where);

    return {
      tradesCount: Number(row?.tradesCount ?? 0),
      buysCount: Number(row?.buysCount ?? 0),
      realizedPnl: decimal(row?.realizedPnl ?? '0'),
      wins: Number(row?.wins ?? 0),
      losses: Number(row?.losses ?? 0),
      grossProfit: decimal(row?.grossProfit ?? '0'),
      grossLoss: decimal(row?.grossLoss ?? '0'),
    };
  }

  private async loadTokens(botId: string): Promise<BotToken[]> {
    const rows = await this.db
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

  private async loadPositions(botId: string): Promise<BotPosition[]> {
    const rows = await this.db
      .select({ position: botPositions, asset: assets, chainCode: chains.code })
      .from(botPositions)
      .innerJoin(assets, eq(botPositions.assetId, assets.id))
      .innerJoin(chains, eq(assets.chainId, chains.id))
      .where(eq(botPositions.botId, botId))
      .orderBy(asc(assets.symbol));
    const quoteMap = await this.quotes.getQuotes(rows.map((row) => row.asset.id));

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

  private async requireBot(userId: string, id: string): Promise<TradingBotRecord> {
    const [bot] = await this.db
      .select()
      .from(tradingBots)
      .where(
        and(eq(tradingBots.id, id), eq(tradingBots.userId, userId), isNull(tradingBots.archivedAt)),
      )
      .limit(1);
    if (!bot) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Bot not found' });
    return bot;
  }

  private requireDefinition(key: string) {
    const definition = strategyByKey.get(key);
    if (!definition) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Unknown strategy',
      });
    }
    return definition;
  }

  private template(key: string): BotStrategyTemplate {
    const definition = strategyByKey.get(key);
    const template = strategyTemplates().find((item) => item.key === key);
    if (!definition || !template) {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'Bot strategy is not available in this deployment',
      });
    }
    return template as BotStrategyTemplate;
  }

  private async assertTokens(
    userId: string,
    assetIds: string[],
    existingBotId?: string,
    duplicateOfBotId?: string,
  ): Promise<void> {
    const group = await this.tokenSettings.effectiveRobotGroup(userId);
    if (!group) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'No robot group is available',
        details: { missing: assetIds, groupId: null, groupName: null },
      });
    }

    const rows = await this.db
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
      await this.addBotTokenAssetIds(existingBotId, assetIds, found);
    }

    if (duplicateOfBotId) {
      const [source] = await this.db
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
      await this.addBotTokenAssetIds(duplicateOfBotId, assetIds, found);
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

  private async addBotTokenAssetIds(
    botId: string,
    assetIds: string[],
    found: Set<string>,
  ): Promise<void> {
    const rows = await this.db
      .select({ assetId: botTokens.assetId })
      .from(botTokens)
      .where(eq(botTokens.botId, botId));
    for (const row of rows) {
      if (assetIds.includes(row.assetId)) found.add(row.assetId);
    }
  }

  private assertStaticLimit(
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

  private assertBudget(value: string): void {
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
}
