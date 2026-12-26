import { ConflictException } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import {
  botEvents,
  botPositions,
  botSignals,
  botTokens,
  tradingBots,
  type Database,
} from '@nexter/db';
import type { BotCreateRequest, BotDetailResponse, BotUpdateRequest } from '@nexter/contracts';
import type { AuditService } from '../../shared/audit/audit.service';
import { decimal, usdString } from '../../shared/money/decimal';
import type { MarketQuoteService } from '../market-data/market-quote.service';
import type { TokenSettingsService } from '../settings/token-settings.service';
import { getBot } from './trading-bots.bots';
import {
  assertBudget,
  assertStaticLimit,
  assertTokens,
  iconForAudit,
  isUniqueViolation,
  parseStrategyParams,
  pctString,
  requireBot,
  requireDefinition,
  uniqueAssetIds,
  type BotMeta,
} from './trading-bots.shared';

export async function createBot(
  db: Database,
  audit: AuditService,
  quotes: MarketQuoteService,
  tokenSettings: TokenSettingsService,
  userId: string,
  input: BotCreateRequest,
  meta: BotMeta,
): Promise<BotDetailResponse> {
  const definition = requireDefinition(input.strategyKey);
  const strategyParams = parseStrategyParams(
    definition,
    input.strategyParams ?? definition.defaultParams,
  );
  const tokenAssetIds = uniqueAssetIds(input.tokenAssetIds);
  await assertTokens(db, tokenSettings, userId, tokenAssetIds, undefined, input.duplicateOfBotId);
  assertBudget(input.budgetUsd);
  assertStaticLimit(definition.key, strategyParams, tokenAssetIds);

  const cash = usdString(decimal(input.budgetUsd));
  let id: string;

  try {
    id = await db.transaction(async (tx) => {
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

      await audit.log(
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

  return getBot(db, quotes, userId, id);
}

export async function updateBot(
  db: Database,
  audit: AuditService,
  quotes: MarketQuoteService,
  tokenSettings: TokenSettingsService,
  userId: string,
  id: string,
  input: BotUpdateRequest,
  meta: BotMeta,
): Promise<BotDetailResponse> {
  const bot = await requireBot(db, userId, id);
  if (bot.status === 'running') {
    throw new ConflictException({
      code: 'CONFLICT',
      message: 'Stop the bot before changing its settings',
    });
  }

  let nextStrategyKey: string | undefined;
  let nextStrategyParams: Record<string, unknown> | undefined;
  if (input.strategyKey !== undefined) {
    const definition = requireDefinition(input.strategyKey);
    nextStrategyKey = definition.key;
    nextStrategyParams = parseStrategyParams(
      definition,
      input.strategyParams ?? definition.defaultParams,
    );
  } else if (input.strategyParams !== undefined) {
    const definition = requireDefinition(bot.strategyKey);
    nextStrategyParams = parseStrategyParams(definition, input.strategyParams);
  }
  const strategyChanged = input.strategyKey !== undefined || input.strategyParams !== undefined;
  const tokenAssetIds =
    input.tokenAssetIds !== undefined ? uniqueAssetIds(input.tokenAssetIds) : undefined;
  let removedWithPosition: string[] = [];
  if (tokenAssetIds !== undefined) {
    await assertTokens(db, tokenSettings, userId, tokenAssetIds, id);
    const openPositionRows = await db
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
      await db.select({ assetId: botTokens.assetId }).from(botTokens).where(eq(botTokens.botId, id))
    ).map((row) => row.assetId);
  assertStaticLimit(effectiveStrategyKey, effectiveStrategyParams, effectiveTokenAssetIds);

  try {
    await db.transaction(async (tx) => {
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
        await tx.insert(botTokens).values(tokenAssetIds.map((assetId) => ({ botId: id, assetId })));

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

      await audit.log(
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

  return getBot(db, quotes, userId, id);
}
