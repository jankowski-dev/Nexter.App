import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { eq, sql } from 'drizzle-orm';
import { generateSync } from 'otplib';
import request from 'supertest';
import {
  botEquitySnapshots,
  botEvents,
  botPositions,
  botQuoteSamples,
  botSignals,
  botTokens,
  botTrades,
  createDb,
  marketQuotes,
  tradingBots,
  type Database,
} from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/shared/errors/all-exceptions.filter';
import { BotRunnerService } from '../src/modules/trading-bots/bot-runner.service';

const canRun = Boolean(
  process.env.NEXTER_TEST_DB === '1' &&
  process.env.DATABASE_URL &&
  process.env.SETUP_TOKEN &&
  process.env.AUTH_ENCRYPTION_KEY,
);

const password = 'correct horse battery staple';

function csrfFrom(response: request.Response): string {
  const setCookie = response.headers['set-cookie'];
  const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const raw = cookies.find((value) => value.startsWith('nexter_csrf='));

  return raw?.split(';')[0]?.split('=')[1] ?? '';
}

describe.runIf(canRun)('Trading bots e2e', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof createDb>['pool'];
  let emailCounter = 0;

  async function setupOwner(agent: ReturnType<typeof request.agent>) {
    const email = `trading-bots-e2e-${Date.now()}-${emailCounter++}@example.com`;
    const setup = await agent
      .post('/api/v1/auth/setup')
      .send({ setupToken: process.env.SETUP_TOKEN, email, password })
      .expect(201);

    const totpSetup = await agent
      .post('/api/v1/auth/2fa/setup')
      .set('x-csrf-token', csrfFrom(setup))
      .expect(200);
    const secret = totpSetup.body.secret as string;
    const enabled = await agent
      .post('/api/v1/auth/2fa/enable')
      .set('x-csrf-token', csrfFrom(setup))
      .send({ code: generateSync({ secret }) })
      .expect(200);

    return {
      userId: setup.body.user.id as string,
      csrf: csrfFrom(enabled),
    };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.register(cookie as any);
    app.setGlobalPrefix('api/v1', { exclude: ['health', 'ready'] });
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const created = createDb(process.env.DATABASE_URL ?? '');
    db = created.db;
    pool = created.pool;
  }, 30_000);

  beforeEach(async () => {
    await db.execute(
      sql`truncate table bot_quote_samples, prices, market_quotes, users restart identity cascade`,
    );
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('creates a strategy and bot, runs paper trades, reports stats, resets and deletes', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const assetsResponse = await agent.get('/api/v1/assets').expect(200);
    const assets = assetsResponse.body.assets as Array<{
      id: string;
      symbol: string;
      chainCode: string;
    }>;
    const asset = assets.find((item) => item.symbol === 'BASED') ?? assets[0];
    if (!asset) throw new Error('No seeded asset available for the bot test');

    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: asset.id })
      .expect(201);

    const strategies = await agent.get('/api/v1/trading-bots/strategies').expect(200);
    const momentum = strategies.body.data.find(
      (item: { key: string }) => item.key === 'momentum_breakout',
    );
    expect(momentum).toMatchObject({ kind: 'system' });
    expect(momentum.defaultParams).toMatchObject({ fastPeriod: 5, slowPeriod: 20 });
    expect(Array.isArray(momentum.paramFields)).toBe(true);

    const dailyAverage = strategies.body.data.find(
      (item: { key: string }) => item.key === 'daily_average',
    );
    expect(dailyAverage).toMatchObject({ kind: 'system', name: 'Дневная средняя' });
    expect(dailyAverage.defaultParams).toMatchObject({ lookbackDays: 20, useMedian: false });
    expect(dailyAverage.paramFields).toEqual(
      expect.arrayContaining([expect.objectContaining({ key: 'useMedian', type: 'boolean' })]),
    );

    const created = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send({
        name: 'Momentum paper bot',
        description: 'E2E paper bot',
        icon: 'data:image/png;base64,iVBORw0KGgo=',
        strategyKey: 'momentum_breakout',
        tokenAssetIds: [asset.id],
        budgetUsd: '1000',
        maxPositions: 5,
        positionSizePct: 20,
        feeBps: 25,
        slippageBps: 10,
        maxDailyLossPct: 10,
        cooldownMinutes: 15,
      })
      .expect(201);
    const botId = created.body.bot.id as string;
    expect(created.body.bot.status).toBe('draft');
    expect(created.body.bot.icon).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(created.body.bot.stats.cashUsd).toBe('1000.00000000');

    await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send({
        name: 'Invalid budget bot',
        strategyKey: 'momentum_breakout',
        tokenAssetIds: [asset.id],
        budgetUsd: '150',
      })
      .expect(400);

    const now = new Date();
    const samples = Array.from({ length: 40 }, (_, index) => ({
      assetId: asset.id,
      priceUsd: (1 + index * 0.02).toFixed(8),
      change24hPct: '5.0000',
      capturedAt: new Date(now.getTime() - (40 - index) * 60_000),
    }));
    await db.insert(botQuoteSamples).values(samples);

    await db.insert(marketQuotes).values({
      assetId: asset.id,
      priceUsd: '1.78000000',
      change24hPct: '5.0000',
      change7dPct: null,
      change30dPct: null,
      change1yPct: null,
      marketCapUsd: null,
      source: 'test',
      liquidityUsd: '1000000.00',
      fetchedAt: now,
      changedAt: now,
    });

    await agent
      .post(`/api/v1/trading-bots/bots/${botId}/start`)
      .set('x-csrf-token', owner.csrf)
      .expect(201);

    const runner = app.get(BotRunnerService);
    await runner.runOnce();

    let detail = await agent.get(`/api/v1/trading-bots/bots/${botId}`).expect(200);
    expect(detail.body.positions).toHaveLength(1);
    expect(detail.body.bot.stats.tradesCount).toBe(0);
    expect(detail.body.bot.stats.buysCount).toBe(1);
    expect(detail.body.bot.stats.cashUsd).not.toBe('1000.00000000');
    expect(detail.body.bot.stats.totalPnlUsd).not.toBe('0.00000000');

    expect(detail.body.strategy).toMatchObject({ key: 'momentum_breakout', kind: 'system' });
    expect(detail.body.strategyParams).toMatchObject({ fastPeriod: 5, slowPeriod: 20 });

    const tradesAfterBuy = await agent.get(`/api/v1/trading-bots/bots/${botId}/trades`).expect(200);
    expect(tradesAfterBuy.body.data).toHaveLength(1);
    expect(tradesAfterBuy.body.data[0]).toMatchObject({
      side: 'buy',
      asset: { id: asset.id },
    });
    expect(Number(tradesAfterBuy.body.data[0].slippageUsd)).toBeGreaterThan(0);

    const signalsAfterBuy = await agent
      .get(`/api/v1/trading-bots/bots/${botId}/signals`)
      .expect(200);
    expect(signalsAfterBuy.body.data).toHaveLength(1);
    expect(signalsAfterBuy.body.data[0]).toMatchObject({
      assetId: asset.id,
      action: 'buy',
      hasPosition: true,
    });
    expect(signalsAfterBuy.body.data[0].reason.length).toBeGreaterThan(0);

    await db
      .update(marketQuotes)
      .set({
        priceUsd: '2.50000000',
        change24hPct: '20.0000',
        fetchedAt: new Date(),
        changedAt: new Date(),
      })
      .where(eq(marketQuotes.assetId, asset.id));

    await runner.runOnce();

    detail = await agent.get(`/api/v1/trading-bots/bots/${botId}`).expect(200);
    expect(detail.body.positions).toHaveLength(0);
    expect(detail.body.bot.stats.tradesCount).toBe(1);
    expect(detail.body.bot.stats.buysCount).toBe(1);
    expect(detail.body.bot.stats.wins).toBe(1);
    expect(detail.body.bot.stats.losses).toBe(0);
    expect(detail.body.bot.stats.winRate).toBe('100.00');
    expect(detail.body.bot.stats.realizedPnlUsd).not.toBe('0.00000000');
    expect(Number(detail.body.bot.stats.equityUsd)).toBeGreaterThan(1000);

    const sells = await agent.get(`/api/v1/trading-bots/bots/${botId}/trades`).expect(200);
    expect(sells.body.data.map((trade: { side: string }) => trade.side)).toEqual(['sell', 'buy']);
    expect(
      sells.body.data.every((trade: { slippageUsd: string }) => Number(trade.slippageUsd) > 0),
    ).toBe(true);

    const tradeNotifications = await agent.get('/api/v1/notifications').expect(200);
    const botClose = tradeNotifications.body.data.find(
      (item: { type: string }) => item.type === 'bot_trade_closed',
    );
    expect(botClose).toBeDefined();
    expect(botClose.body).toContain('P&L:');

    const olderTrade = await agent
      .get(`/api/v1/trading-bots/bots/${botId}/trades?limit=1&offset=1`)
      .expect(200);
    expect(olderTrade.body.data).toHaveLength(1);
    expect(olderTrade.body.data[0].side).toBe('buy');
    await runner.runOnce();
    const afterCooldown = await agent.get(`/api/v1/trading-bots/bots/${botId}/signals`).expect(200);
    expect(afterCooldown.body.data[0].reason).toContain('пауза после сделки');
    const tradesAfterCooldown = await agent
      .get(`/api/v1/trading-bots/bots/${botId}/trades`)
      .expect(200);
    expect(tradesAfterCooldown.body.data).toHaveLength(2);

    const events = await agent.get(`/api/v1/trading-bots/bots/${botId}/events`).expect(200);
    expect(events.body.data.map((event: { type: string }) => event.type)).toEqual(
      expect.arrayContaining(['created', 'started', 'buy', 'sell']),
    );

    const equity = await agent.get(`/api/v1/trading-bots/bots/${botId}/equity`).expect(200);
    expect(equity.body.data.length).toBeGreaterThanOrEqual(2);

    const equityWeek = await agent
      .get(`/api/v1/trading-bots/bots/${botId}/equity?days=7`)
      .expect(200);
    expect(equityWeek.body.data.length).toBeGreaterThanOrEqual(1);
    expect(equityWeek.body.data[0].capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const telemetryFrom = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const telemetryTo = new Date(Date.now() + 60_000).toISOString();
    const telemetry = await agent
      .get(`/api/v1/trading-bots/bots/${botId}/telemetry`)
      .query({ from: telemetryFrom, to: telemetryTo })
      .expect(200);
    expect(telemetry.body.schemaVersion).toBe(1);
    expect(telemetry.body.bot).toMatchObject({
      id: botId,
      strategyKey: 'momentum_breakout',
      strategy: { key: 'momentum_breakout', name: 'Импульсный пробой' },
    });
    expect(telemetry.body.summary).toMatchObject({
      trades: 2,
      buys: 1,
      sells: 1,
      takeProfits: 1,
      stopLosses: 0,
    });
    expect(telemetry.body.tokens).toHaveLength(1);
    expect(telemetry.body.trades).toHaveLength(2);
    expect(telemetry.body.equity.length).toBeGreaterThanOrEqual(2);
    expect(telemetry.body.quotes[asset.id].length).toBeGreaterThan(0);
    expect(telemetry.body.events.length).toBeGreaterThan(0);

    await agent
      .get(`/api/v1/trading-bots/bots/${botId}/telemetry`)
      .query({ from: telemetryTo, to: telemetryFrom })
      .expect(400);

    await agent
      .post(`/api/v1/trading-bots/bots/${botId}/stop`)
      .set('x-csrf-token', owner.csrf)
      .expect(201);

    const notifications = await agent.get('/api/v1/notifications').expect(200);
    expect(notifications.body.unreadCount).toBeGreaterThan(0);
    expect(
      notifications.body.data.some(
        (notification: { type: string }) => notification.type === 'bot_stopped',
      ),
    ).toBe(true);

    const unread = await agent.get('/api/v1/notifications/unread-count').expect(200);
    expect(unread.body.count).toBeGreaterThan(0);

    const readAll = await agent
      .post('/api/v1/notifications/read-all')
      .set('x-csrf-token', owner.csrf)
      .expect(201);
    expect(readAll.body.updated).toBeGreaterThan(0);

    const afterRead = await agent.get('/api/v1/notifications/unread-count').expect(200);
    expect(afterRead.body.count).toBe(0);

    const clear = await agent
      .post('/api/v1/notifications/clear')
      .set('x-csrf-token', owner.csrf)
      .expect(201);
    expect(clear.body.cleared).toBeGreaterThan(0);
    const afterClear = await agent.get('/api/v1/notifications').expect(200);
    expect(afterClear.body.data).toHaveLength(0);
    expect(afterClear.body.unreadCount).toBe(0);

    const closeBot = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send({
        name: 'Close positions bot',
        description: 'E2E forced close',
        strategyKey: 'momentum_breakout',
        tokenAssetIds: [asset.id],
        budgetUsd: '1000',
        maxPositions: 5,
        positionSizePct: 20,
        feeBps: 25,
        slippageBps: 10,
        maxDailyLossPct: 10,
        cooldownMinutes: 0,
      })
      .expect(201);
    const closeBotId = closeBot.body.bot.id as string;

    await db
      .update(marketQuotes)
      .set({
        priceUsd: '1.78000000',
        change24hPct: '5.0000',
        fetchedAt: new Date(),
        changedAt: new Date(),
      })
      .where(eq(marketQuotes.assetId, asset.id));

    await agent
      .post(`/api/v1/trading-bots/bots/${closeBotId}/start`)
      .set('x-csrf-token', owner.csrf)
      .expect(201);
    await runner.runOnce();

    const closeBotDetail = await agent.get(`/api/v1/trading-bots/bots/${closeBotId}`).expect(200);
    expect(closeBotDetail.body.positions).toHaveLength(1);

    await agent
      .delete(`/api/v1/trading-bots/bots/${closeBotId}`)
      .set('x-csrf-token', owner.csrf)
      .expect(409);

    const closed = await agent
      .post(`/api/v1/trading-bots/bots/${closeBotId}/close-positions`)
      .set('x-csrf-token', owner.csrf)
      .expect(201);
    expect(closed.body.bot.status).toBe('stopped');
    expect(closed.body.positions).toHaveLength(0);
    expect(closed.body.bot.stats.tradesCount).toBe(1);
    expect(closed.body.bot.stats.buysCount).toBe(1);
    expect(closed.body.bot.stats.cashUsd).not.toBe('1000.00000000');

    const closeEvents = await agent
      .get(`/api/v1/trading-bots/bots/${closeBotId}/events`)
      .expect(200);
    expect(closeEvents.body.data.map((event: { type: string }) => event.type)).toEqual(
      expect.arrayContaining(['buy', 'sell', 'closed_all']),
    );

    const closeNotifications = await agent.get('/api/v1/notifications').expect(200);
    const positionsClosed = closeNotifications.body.data.find(
      (item: { type: string }) => item.type === 'bot_positions_closed',
    );
    expect(positionsClosed).toBeDefined();
    expect(positionsClosed.body).toContain('Итог:');

    await agent
      .delete(`/api/v1/trading-bots/bots/${closeBotId}`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);

    const reset = await agent
      .post(`/api/v1/trading-bots/bots/${botId}/reset`)
      .set('x-csrf-token', owner.csrf)
      .expect(201);
    expect(reset.body.bot.status).toBe('stopped');
    expect(reset.body.bot.stats.cashUsd).toBe('1000.00000000');
    expect(reset.body.bot.stats.tradesCount).toBe(0);
    expect(reset.body.positions).toHaveLength(0);
    expect(reset.body.bot.stats.equityUsd).toBe('1000.00000000');

    const updated = await agent
      .patch(`/api/v1/trading-bots/bots/${botId}`)
      .set('x-csrf-token', owner.csrf)
      .send({
        strategyKey: 'mean_reversion',
        strategyParams: {
          lookback: 30,
          entryDropPct: 2,
          exitAbovePct: 0.5,
          takeProfitPct: 5,
          stopLossPct: 5,
        },
      })
      .expect(200);
    expect(updated.body.bot.strategy.key).toBe('mean_reversion');
    expect(updated.body.strategyParams).toMatchObject({ lookback: 30, entryDropPct: 2 });

    const fullUpdate = await agent
      .patch(`/api/v1/trading-bots/bots/${botId}`)
      .set('x-csrf-token', owner.csrf)
      .send({
        name: 'Momentum bot edited',
        description: 'Full edit payload',
        icon: null,
        strategyKey: 'mean_reversion',
        strategyParams: {
          lookback: 30,
          entryDropPct: 2,
          exitAbovePct: 0.5,
          takeProfitPct: 5,
          stopLossPct: 5,
        },
        tokenAssetIds: [asset.id],
        maxPositions: 4,
        positionSizePct: 25,
        feeBps: 20,
        slippageBps: 15,
        maxDailyLossPct: 12,
        cooldownMinutes: 5,
      })
      .expect(200);
    expect(fullUpdate.body.bot.name).toBe('Momentum bot edited');
    expect(fullUpdate.body.bot.icon).toBeNull();
    expect(fullUpdate.body.bot.maxPositions).toBe(4);
    const updatedSignals = await agent
      .get(`/api/v1/trading-bots/bots/${botId}/signals`)
      .expect(200);
    expect(updatedSignals.body.data[0]?.reason).toBe('Ожидает первого тика');

    await agent
      .delete(`/api/v1/trading-bots/bots/${botId}`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);

    const list = await agent.get('/api/v1/trading-bots/bots').expect(200);
    expect(list.body.data).toHaveLength(0);

    await agent.get(`/api/v1/trading-bots/bots/${botId}/telemetry`).expect(404);

    for (const table of [botTokens, botPositions, botTrades, botEquitySnapshots, botEvents]) {
      const [row] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(table)
        .where(eq(table.botId, botId));
      expect(row?.count).toBe(0);
    }
    const [signal] = await db.select().from(botSignals).where(eq(botSignals.botId, botId)).limit(1);
    expect(signal?.reason).toBe('Бот удалён');
    const [archived] = await db
      .select({ archivedAt: tradingBots.archivedAt })
      .from(tradingBots)
      .where(eq(tradingBots.id, botId))
      .limit(1);
    expect(archived?.archivedAt).not.toBeNull();
  }, 60_000);

  it('removes a token with an open position and keeps managing the exit', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const assetsResponse = await agent.get('/api/v1/assets').expect(200);
    const assets = assetsResponse.body.assets as Array<{
      id: string;
      symbol: string;
      chainCode: string;
      isCashEquivalent: boolean;
    }>;
    const candidates = assets.filter((item) => !item.isCashEquivalent).slice(0, 2);
    if (candidates.length < 2) throw new Error('Need two non-cash assets for the bot test');
    const [removedAsset, keptAsset] = candidates;

    for (const asset of candidates) {
      await agent
        .post('/api/v1/watchlist')
        .set('x-csrf-token', owner.csrf)
        .send({ assetId: asset.id })
        .expect(201);
    }

    const created = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send({
        name: 'Orphan position bot',
        description: 'Token removal with an open position',
        strategyKey: 'momentum_breakout',
        tokenAssetIds: [removedAsset.id, keptAsset.id],
        budgetUsd: '1000',
        maxPositions: 5,
        positionSizePct: 20,
        feeBps: 25,
        slippageBps: 10,
        maxDailyLossPct: 10,
        cooldownMinutes: 0,
      })
      .expect(201);
    const botId = created.body.bot.id as string;

    const now = new Date();
    for (const asset of candidates) {
      await db.insert(botQuoteSamples).values(
        Array.from({ length: 40 }, (_, index) => ({
          assetId: asset.id,
          priceUsd: (1 + index * 0.02).toFixed(8),
          change24hPct: '5.0000',
          capturedAt: new Date(now.getTime() - (40 - index) * 60_000),
        })),
      );
      await db.insert(marketQuotes).values({
        assetId: asset.id,
        priceUsd: '1.78000000',
        change24hPct: '5.0000',
        change7dPct: null,
        change30dPct: null,
        change1yPct: null,
        marketCapUsd: null,
        source: 'test',
        liquidityUsd: '1000000.00',
        fetchedAt: now,
        changedAt: now,
      });
    }

    const runner = app.get(BotRunnerService);
    await agent
      .post(`/api/v1/trading-bots/bots/${botId}/start`)
      .set('x-csrf-token', owner.csrf)
      .expect(201);
    await runner.runOnce();

    const opened = await agent.get(`/api/v1/trading-bots/bots/${botId}`).expect(200);
    expect(opened.body.positions).toHaveLength(2);

    await agent
      .post(`/api/v1/trading-bots/bots/${botId}/stop`)
      .set('x-csrf-token', owner.csrf)
      .expect(201);

    const updated = await agent
      .patch(`/api/v1/trading-bots/bots/${botId}`)
      .set('x-csrf-token', owner.csrf)
      .send({ tokenAssetIds: [keptAsset.id] })
      .expect(200);
    expect(updated.body.tokens).toHaveLength(1);
    expect(updated.body.tokens[0].assetId).toBe(keptAsset.id);
    expect(updated.body.positions).toHaveLength(2);

    const removedEvents = await agent.get(`/api/v1/trading-bots/bots/${botId}/events`).expect(200);
    expect(removedEvents.body.data.map((event: { type: string }) => event.type)).toContain(
      'token_removed',
    );

    await db
      .update(marketQuotes)
      .set({
        priceUsd: '2.50000000',
        change24hPct: '20.0000',
        fetchedAt: new Date(),
        changedAt: new Date(),
      })
      .where(eq(marketQuotes.assetId, removedAsset.id));

    await agent
      .post(`/api/v1/trading-bots/bots/${botId}/start`)
      .set('x-csrf-token', owner.csrf)
      .expect(201);
    await runner.runOnce();

    const afterExit = await agent.get(`/api/v1/trading-bots/bots/${botId}`).expect(200);
    expect(afterExit.body.positions).toHaveLength(1);
    expect(afterExit.body.positions[0].asset.id).toBe(keptAsset.id);
    const trades = await agent.get(`/api/v1/trading-bots/bots/${botId}/trades`).expect(200);
    expect(
      trades.body.data.some(
        (trade: { side: string; asset: { id: string } }) =>
          trade.side === 'sell' && trade.asset.id === removedAsset.id,
      ),
    ).toBe(true);

    await agent
      .post(`/api/v1/trading-bots/bots/${botId}/stop`)
      .set('x-csrf-token', owner.csrf)
      .expect(201);

    const readded = await agent
      .patch(`/api/v1/trading-bots/bots/${botId}`)
      .set('x-csrf-token', owner.csrf)
      .send({ tokenAssetIds: [keptAsset.id, removedAsset.id] })
      .expect(200);
    expect(readded.body.tokens).toHaveLength(2);
    expect(readded.body.tokens.map((token: { assetId: string }) => token.assetId)).toEqual(
      expect.arrayContaining([keptAsset.id, removedAsset.id]),
    );

    await agent
      .post(`/api/v1/trading-bots/bots/${botId}/start`)
      .set('x-csrf-token', owner.csrf)
      .expect(201);
    await runner.runOnce();

    const signalsAfterAdd = await agent
      .get(`/api/v1/trading-bots/bots/${botId}/signals`)
      .expect(200);
    expect(signalsAfterAdd.body.data).toHaveLength(2);
    expect(signalsAfterAdd.body.data.map((signal: { assetId: string }) => signal.assetId)).toEqual(
      expect.arrayContaining([keptAsset.id, removedAsset.id]),
    );
  }, 60_000);

  it('requires one token and valid levels for static_limit', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assetsResponse = await agent.get('/api/v1/assets').expect(200);
    const assets = assetsResponse.body.assets as Array<{ id: string; symbol: string }>;
    const first = assets[0];
    const second = assets[1];
    if (!first || !second) throw new Error('Need two seeded assets');

    for (const asset of [first, second]) {
      await agent
        .post('/api/v1/watchlist')
        .set('x-csrf-token', owner.csrf)
        .send({ assetId: asset.id })
        .expect(201);
    }

    const base = {
      name: 'Static limit bot',
      strategyKey: 'static_limit',
      budgetUsd: '1000',
      maxPositions: 1,
      positionSizePct: 100,
      feeBps: 25,
      slippageBps: 10,
      maxDailyLossPct: 10,
      cooldownMinutes: 15,
    };

    const twoTokens = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send({
        ...base,
        tokenAssetIds: [first.id, second.id],
        strategyParams: { buyPriceUsd: 1, stopPriceUsd: 0.9, takeProfitPriceUsd: 1.2 },
      })
      .expect(400);
    expect(twoTokens.body.error.code).toBe('BOT_STATIC_LIMIT_SINGLE_TOKEN');

    const zeroPrices = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send({ ...base, tokenAssetIds: [first.id] })
      .expect(400);
    expect(zeroPrices.body.error.code).toBe('BOT_STATIC_LIMIT_PRICES');

    const created = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send({
        ...base,
        tokenAssetIds: [first.id],
        strategyParams: { buyPriceUsd: 1, stopPriceUsd: 0.9, takeProfitPriceUsd: 1.2 },
      })
      .expect(201);

    const updated = await agent
      .patch(`/api/v1/trading-bots/bots/${created.body.bot.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ tokenAssetIds: [first.id, second.id] })
      .expect(400);
    expect(updated.body.error.code).toBe('BOT_STATIC_LIMIT_SINGLE_TOKEN');
  }, 60_000);

  it('aggregates robot stats by period with owner timezone and archived exclusion', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    await agent
      .patch('/api/v1/settings')
      .set('x-csrf-token', owner.csrf)
      .send({ timezone: 'UTC' })
      .expect(200);

    const assetsResponse = await agent.get('/api/v1/assets').expect(200);
    const asset = (assetsResponse.body.assets as Array<{ id: string }>)[0];
    if (!asset) throw new Error('No seeded asset available for the bot stats test');

    const [botA] = await db
      .insert(tradingBots)
      .values({
        userId: owner.userId,
        name: 'Stats A',
        strategyKey: 'momentum_breakout',
        status: 'stopped',
        budgetUsd: '1000',
        cashUsd: '1000',
      })
      .returning();
    const [botB] = await db
      .insert(tradingBots)
      .values({
        userId: owner.userId,
        name: 'Stats B',
        strategyKey: 'momentum_breakout',
        status: 'draft',
        budgetUsd: '500',
        cashUsd: '500',
      })
      .returning();
    const [archivedBot] = await db
      .insert(tradingBots)
      .values({
        userId: owner.userId,
        name: 'Stats archived',
        strategyKey: 'momentum_breakout',
        status: 'stopped',
        budgetUsd: '700',
        cashUsd: '700',
        archivedAt: new Date(),
      })
      .returning();
    if (!botA || !botB || !archivedBot) throw new Error('Failed to create stats bots');

    const stats = (period: string) =>
      agent.get(`/api/v1/trading-bots/stats?period=${period}`).expect(200);
    const trade = (botId: string, realizedPnlUsd: string, executedAt: Date) => ({
      botId,
      assetId: asset.id,
      side: 'sell' as const,
      amount: '1',
      priceUsd: '1',
      usdValue: '1',
      feeUsd: '0',
      slippageUsd: '0',
      realizedPnlUsd,
      executedAt,
    });

    const first = await stats('today');
    const from = new Date(first.body.from as string);
    const to = new Date(first.body.to as string);

    await db.delete(botTrades);
    await db
      .insert(botTrades)
      .values([
        trade(botA.id, '40', new Date(from.getTime() + 1)),
        trade(botA.id, '-10', new Date(to.getTime() - 1)),
        trade(botB.id, '30', new Date(from.getTime() + 1)),
        trade(botB.id, '-5', new Date(to.getTime() - 1)),
        trade(archivedBot.id, '999', new Date(from.getTime() + 1)),
        trade(botA.id, '-100', new Date(from.getTime() - 1)),
        trade(botA.id, '999', new Date(to.getTime() + 86_400_000)),
      ]);

    const today = await stats('today');
    expect(today.body).toMatchObject({
      period: 'today',
      plUsd: '55.00000000',
      grossProfitUsd: '70.00000000',
      grossLossUsd: '15.00000000',
      profitFactor: '4.67',
      budgetUsd: '1500.00000000',
      plPct: '3.67',
      botsCount: 2,
      activeBotsCount: 2,
      closedTradesCount: 4,
    });
    expect(Date.parse(today.body.from as string)).toBeLessThanOrEqual(
      Date.parse(today.body.to as string),
    );

    const rows = await agent.get('/api/v1/trading-bots/bots?period=today').expect(200);
    const periodRows = rows.body.data as Array<{
      stats: { budgetUsd: string; tradesCount: number; buysCount: number };
      periodStats: {
        realizedPnlUsd: string;
        grossProfitUsd: string;
        grossLossUsd: string;
        closedTradesCount: number;
      } | null;
    }>;
    expect(periodRows).toHaveLength(2);
    const sumPeriod = (pick: (row: (typeof periodRows)[number]) => string) =>
      periodRows.reduce((total, row) => total + Number(pick(row)), 0);
    expect(sumPeriod((row) => row.periodStats?.realizedPnlUsd ?? '0')).toBeCloseTo(55, 2);
    expect(sumPeriod((row) => row.periodStats?.grossProfitUsd ?? '0')).toBeCloseTo(70, 2);
    expect(sumPeriod((row) => row.periodStats?.grossLossUsd ?? '0')).toBeCloseTo(15, 2);
    expect(
      periodRows.reduce((total, row) => total + (row.periodStats?.closedTradesCount ?? 0), 0),
    ).toBe(4);
    expect(periodRows.reduce((total, row) => total + Number(row.stats.budgetUsd), 0)).toBe(1500);

    await db.insert(botTrades).values({
      botId: botA.id,
      assetId: asset.id,
      side: 'buy',
      amount: '1',
      priceUsd: '1',
      usdValue: '1',
      feeUsd: '0',
      slippageUsd: '0',
      realizedPnlUsd: '0',
      executedAt: new Date(from.getTime() + 2),
    });
    const withBuy = await agent.get('/api/v1/trading-bots/bots?period=today').expect(200);
    const botARow = (
      withBuy.body.data as Array<{
        id: string;
        stats: { tradesCount: number; buysCount: number };
        periodStats: { closedTradesCount: number; buysCount: number } | null;
      }>
    ).find((row) => row.id === botA.id);
    expect(botARow?.periodStats?.closedTradesCount).toBe(2);
    expect(botARow?.periodStats?.buysCount).toBe(1);
    expect(botARow?.stats.tradesCount).toBe(4);
    expect(botARow?.stats.buysCount).toBe(1);
    const afterBuy = await stats('today');
    expect(afterBuy.body.closedTradesCount).toBe(4);

    for (const period of ['24h', '7d', 'month'] as const) {
      const boundary = await stats(period);
      const periodFrom = new Date(boundary.body.from as string);
      await db.delete(botTrades);
      await db
        .insert(botTrades)
        .values([
          trade(botA.id, '-100', new Date(periodFrom.getTime() - 60_000)),
          trade(botA.id, '40', new Date(periodFrom.getTime() + 60_000)),
        ]);

      const body = await stats(period);
      expect(body.body).toMatchObject({
        period,
        plUsd: '40.00000000',
        grossProfitUsd: '40.00000000',
        grossLossUsd: '0.00000000',
        profitFactor: null,
        budgetUsd: '1500.00000000',
        plPct: '2.67',
        botsCount: 2,
        activeBotsCount: 1,
        closedTradesCount: 1,
      });
    }

    await db.delete(tradingBots);
    const zero = await stats('month');
    expect(zero.body).toMatchObject({
      budgetUsd: '0.00000000',
      plUsd: '0.00000000',
      grossProfitUsd: '0.00000000',
      grossLossUsd: '0.00000000',
      profitFactor: null,
      plPct: null,
      botsCount: 0,
      activeBotsCount: 0,
      closedTradesCount: 0,
    });

    const invalid = await agent.get('/api/v1/trading-bots/stats?period=year').expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  }, 60_000);
});
