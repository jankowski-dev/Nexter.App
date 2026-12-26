import { BadRequestException, ConflictException } from '@nestjs/common';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import {
  botEquitySnapshots,
  botEvents,
  botPositions,
  botSignals,
  botTokens,
  botTrades,
  tradingBots,
  type Database,
} from '@nexter/db';
import type {
  BotDetailResponse,
  BotStatsPeriod,
  BotStrategiesResponse,
  BotStrategyTemplate,
  TradingBotsResponse,
} from '@nexter/contracts';
import { strategyByKey, strategyTemplates } from '@nexter/strategies';
import type { Pool } from 'pg';
import type { AuditService } from '../../shared/audit/audit.service';
import type { MarketQuoteService } from '../market-data/market-quote.service';
import type { TradingNotificationsService } from '../notifications/trading-notifications.service';
import { resolveStatsWindow, toSummary } from './trading-bots.stats';
import {
  loadPositions,
  loadTokens,
  parseStrategyParams,
  requireBot,
  template,
  withRunnerLock,
  type BotMeta,
} from './trading-bots.shared';

export function templates(): BotStrategyTemplate[] {
  return strategyTemplates() as BotStrategyTemplate[];
}

export async function listStrategies(): Promise<BotStrategiesResponse> {
  return { data: templates() };
}

export async function listBots(
  db: Database,
  quotes: MarketQuoteService,
  userId: string,
  includeArchived = false,
  period: BotStatsPeriod | undefined,
  resolveTimeZone: (value: string | null | undefined) => string,
): Promise<TradingBotsResponse> {
  const where = includeArchived
    ? eq(tradingBots.userId, userId)
    : and(eq(tradingBots.userId, userId), isNull(tradingBots.archivedAt));

  const rows = await db
    .select()
    .from(tradingBots)
    .where(where)
    .orderBy(desc(tradingBots.createdAt));
  const window = period ? await resolveStatsWindow(db, userId, period, resolveTimeZone) : null;
  const data = await Promise.all(
    rows.map((row) => toSummary(db, quotes, row, window ?? undefined)),
  );

  return { data };
}

export async function getBot(
  db: Database,
  quotes: MarketQuoteService,
  userId: string,
  id: string,
): Promise<BotDetailResponse> {
  const bot = await requireBot(db, userId, id);

  const [tokens, positions, summary] = await Promise.all([
    loadTokens(db, id),
    loadPositions(db, quotes, id),
    toSummary(db, quotes, bot),
  ]);

  return {
    bot: summary,
    strategy: template(bot.strategyKey),
    strategyParams: bot.strategyParams,
    tokens,
    positions,
  };
}

export async function startBot(
  db: Database,
  audit: AuditService,
  quotes: MarketQuoteService,
  userId: string,
  id: string,
  meta: BotMeta,
): Promise<BotDetailResponse> {
  const bot = await requireBot(db, userId, id);
  if (bot.archivedAt) {
    throw new ConflictException({ code: 'CONFLICT', message: 'Bot is archived' });
  }
  if (bot.status === 'running') {
    return getBot(db, quotes, userId, id);
  }
  const tokens = await loadTokens(db, id);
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

  await db.transaction(async (tx) => {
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
    await audit.log(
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

  return getBot(db, quotes, userId, id);
}

export async function stopBot(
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
    if (bot.status === 'stopped') {
      return getBot(db, quotes, userId, id);
    }
    await db.transaction(async (tx) => {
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
      await audit.log(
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
    await tradingNotifications
      .botStopped(userId, {
        botId: id,
        botName: bot.name,
        reason: 'остановлен владельцем',
      })
      .catch(() => undefined);
    return getBot(db, quotes, userId, id);
  });
}

export async function resetBot(
  db: Database,
  pool: Pool,
  audit: AuditService,
  quotes: MarketQuoteService,
  userId: string,
  id: string,
  meta: BotMeta,
): Promise<BotDetailResponse> {
  return withRunnerLock(pool, async () => {
    const bot = await requireBot(db, userId, id);
    await db.transaction(async (tx) => {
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
      await audit.log(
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
    return getBot(db, quotes, userId, id);
  });
}

export async function deleteBot(
  db: Database,
  audit: AuditService,
  userId: string,
  id: string,
  meta: BotMeta,
): Promise<void> {
  const bot = await requireBot(db, userId, id);
  const [openPosition] = await db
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
  await db.transaction(async (tx) => {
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

    await audit.log(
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
