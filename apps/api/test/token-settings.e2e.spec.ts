import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { sql } from 'drizzle-orm';
import { generateSync } from 'otplib';
import request from 'supertest';
import { createDb, type Database } from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/shared/errors/all-exceptions.filter';
import { TokenSettingsService } from '../src/modules/settings/token-settings.service';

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

describe.runIf(canRun)('Token settings API', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof createDb>['pool'];
  let ownerSequence = 0;

  async function setupOwner(agent: ReturnType<typeof request.agent>) {
    ownerSequence += 1;
    const email = `token-settings-e2e-${Date.now()}-${ownerSequence}@example.com`;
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
    await db.execute(sql`truncate table users restart identity cascade`);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('returns nulls before the owner configures groups', async () => {
    const agent = request.agent(app.getHttpServer());
    await setupOwner(agent);

    const settings = await agent.get('/api/v1/settings/tokens').expect(200);
    expect(settings.body).toEqual({ buyGroupId: null, robotGroupId: null });
  });

  it('saves owner-scoped groups and rejects foreign groups', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const groups = await agent.get('/api/v1/watchlist/groups').expect(200);
    expect(groups.body.groups.some((group: { isDefault: boolean }) => group.isDefault)).toBe(true);
    const custom = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);

    const saved = await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ buyGroupId: custom.body.id, robotGroupId: custom.body.id })
      .expect(200);
    expect(saved.body).toEqual({ buyGroupId: custom.body.id, robotGroupId: custom.body.id });

    const audit = await agent
      .get('/api/v1/audit-log?action=settings.token_groups_updated')
      .expect(200);
    expect(audit.body.data).toHaveLength(1);
    expect(audit.body.data[0]).toMatchObject({
      action: 'settings.token_groups_updated',
      entityType: 'token_settings',
      entityId: owner.userId,
      before: { buyGroupId: null, robotGroupId: null },
      after: { buyGroupId: custom.body.id, robotGroupId: custom.body.id },
    });

    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ buyGroupId: '00000000-0000-4000-8000-000000000000' })
      .expect(404);

    const unchanged = await agent.get('/api/v1/settings/tokens').expect(200);
    expect(unchanged.body).toEqual({ buyGroupId: custom.body.id, robotGroupId: custom.body.id });

    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({})
      .expect(400);
  });

  it('falls back to null after the configured group is deleted', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const custom = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);
    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ robotGroupId: custom.body.id })
      .expect(200);
    await agent
      .delete(`/api/v1/watchlist/groups/${custom.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(204);

    const after = await agent.get('/api/v1/settings/tokens').expect(200);
    expect(after.body.robotGroupId).toBeNull();
  });

  it('resolves the effective group with the default fallback', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const tokenSettings = app.get(TokenSettingsService);
    const groups = await agent.get('/api/v1/watchlist/groups').expect(200);
    const defaultGroup = groups.body.groups.find(
      (group: { isDefault: boolean }) => group.isDefault,
    );
    expect(defaultGroup).toBeDefined();
    if (!defaultGroup) throw new Error('default group is missing');

    expect(await tokenSettings.effectiveBuyGroup(owner.userId)).toEqual({
      id: defaultGroup.id,
      name: defaultGroup.name,
    });
    expect(await tokenSettings.effectiveRobotGroup(owner.userId)).toEqual({
      id: defaultGroup.id,
      name: defaultGroup.name,
    });

    const custom = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);
    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ buyGroupId: custom.body.id })
      .expect(200);

    expect(await tokenSettings.effectiveBuyGroup(owner.userId)).toEqual({
      id: custom.body.id,
      name: 'Роботы',
    });
    expect(await tokenSettings.effectiveRobotGroup(owner.userId)).toEqual({
      id: defaultGroup.id,
      name: defaultGroup.name,
    });

    await agent
      .delete(`/api/v1/watchlist/groups/${custom.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(204);

    expect(await tokenSettings.effectiveBuyGroup(owner.userId)).toEqual({
      id: defaultGroup.id,
      name: defaultGroup.name,
    });
  });

  async function getAssets(agent: ReturnType<typeof request.agent>) {
    const response = await agent.get('/api/v1/assets').expect(200);
    return response.body.assets as Array<{ id: string; chainCode: string; symbol: string }>;
  }

  async function getAccounts(agent: ReturnType<typeof request.agent>) {
    const response = await agent.get('/api/v1/accounts').expect(200);
    return response.body.accounts as Array<{ id: string; name: string }>;
  }

  async function setupBuyContext(agent: ReturnType<typeof request.agent>, csrf: string) {
    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');
    expect(usdc).toBeDefined();
    expect(link).toBeDefined();
    expect(wallet).toBeDefined();

    await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', csrf)
      .send({
        type: 'deposit',
        accountId: wallet?.id,
        assetId: usdc?.id,
        amount: '1000',
        usdValue: '1000',
      })
      .expect(201);

    return { usdc: usdc!, link: link!, wallet: wallet! };
  }

  it('allows a buy when the asset is in the configured buy group', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const { usdc, link, wallet } = await setupBuyContext(agent, owner.csrf);

    const buyGroup = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Покупки' })
      .expect(201);

    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link.id, groupIds: [buyGroup.body.id] })
      .expect(201);

    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ buyGroupId: buyGroup.body.id })
      .expect(200);

    const buy = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: wallet.id,
        assetId: link.id,
        amount: '10',
        quoteAssetId: usdc.id,
        quoteAmount: '150',
      })
      .expect(201);

    expect(buy.body.transaction.tradeGroupId).toBeTruthy();
  });

  it('rejects a buy when the asset is only in another group', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const { usdc, link, wallet } = await setupBuyContext(agent, owner.csrf);

    const buyGroup = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Покупки' })
      .expect(201);
    const otherGroup = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Наблюдение' })
      .expect(201);

    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link.id, groupIds: [otherGroup.body.id] })
      .expect(201);

    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ buyGroupId: buyGroup.body.id })
      .expect(200);

    const blocked = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: wallet.id,
        assetId: link.id,
        amount: '10',
        quoteAssetId: usdc.id,
        quoteAmount: '150',
      })
      .expect(403);

    expect(blocked.body.error.code).toBe('TRADE_ASSET_NOT_ALLOWED');
    expect(blocked.body.error.details).toMatchObject({
      groupId: buyGroup.body.id,
      groupName: 'Покупки',
    });
  });

  it('still allows a default-group buy when buyGroupId is null', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const { usdc, link, wallet } = await setupBuyContext(agent, owner.csrf);

    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link.id })
      .expect(201);

    const buy = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: wallet.id,
        assetId: link.id,
        amount: '10',
        quoteAssetId: usdc.id,
        quoteAmount: '150',
      })
      .expect(201);

    expect(buy.body.transaction.tradeGroupId).toBeTruthy();
  });

  it('falls back to the default group after the configured buy group is deleted', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const { usdc, link, wallet } = await setupBuyContext(agent, owner.csrf);

    const buyGroup = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Покупки' })
      .expect(201);

    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link.id, groupIds: [buyGroup.body.id] })
      .expect(201);

    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ buyGroupId: buyGroup.body.id })
      .expect(200);

    await agent
      .delete(`/api/v1/watchlist/groups/${buyGroup.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(204);

    const settings = await agent.get('/api/v1/settings/tokens').expect(200);
    expect(settings.body.buyGroupId).toBeNull();

    const buy = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: wallet.id,
        assetId: link.id,
        amount: '10',
        quoteAssetId: usdc.id,
        quoteAmount: '150',
      })
      .expect(201);

    expect(buy.body.transaction.tradeGroupId).toBeTruthy();
  });

  function botCreateBody(assetIds: string[], name = 'Robot policy bot') {
    return {
      name,
      strategyKey: 'momentum_breakout',
      tokenAssetIds: assetIds,
      budgetUsd: '1000',
      maxPositions: 5,
      positionSizePct: 20,
      feeBps: 25,
      slippageBps: 10,
      maxDailyLossPct: 10,
      cooldownMinutes: 15,
    };
  }

  it('allows a bot with a token in the configured robot group', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const asset = assets[0];
    if (!asset) throw new Error('No seeded asset available');

    const robotGroup = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);
    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: asset.id, groupIds: [robotGroup.body.id] })
      .expect(201);
    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ robotGroupId: robotGroup.body.id })
      .expect(200);

    const created = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send(botCreateBody([asset.id]))
      .expect(201);
    expect(created.body.bot.id).toBeTruthy();
  });

  it('rejects a bot with a token only in the default group', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const asset = assets[0];
    if (!asset) throw new Error('No seeded asset available');

    const robotGroup = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);
    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: asset.id })
      .expect(201);
    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ robotGroupId: robotGroup.body.id })
      .expect(200);

    const blocked = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send(botCreateBody([asset.id], 'Default-only bot'))
      .expect(400);
    expect(blocked.body.error.code).toBe('VALIDATION_ERROR');
    expect(blocked.body.error.details).toMatchObject({
      missing: [asset.id],
      groupId: robotGroup.body.id,
      groupName: 'Роботы',
    });
  });

  it('keeps an existing bot token valid after narrowing the robot group', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const asset = assets[0];
    if (!asset) throw new Error('No seeded asset available');

    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: asset.id })
      .expect(201);

    const created = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send(botCreateBody([asset.id], 'Before narrowing'))
      .expect(201);
    const botId = created.body.bot.id as string;

    const robotGroup = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);
    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ robotGroupId: robotGroup.body.id })
      .expect(200);

    const updated = await agent
      .patch(`/api/v1/trading-bots/bots/${botId}`)
      .set('x-csrf-token', owner.csrf)
      .send({ tokenAssetIds: [asset.id] })
      .expect(200);
    expect(updated.body.tokens.map((token: { assetId: string }) => token.assetId)).toEqual([
      asset.id,
    ]);
  });

  it('duplicates a bot with a token outside the robot group via duplicateOfBotId', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const asset = assets[0];
    if (!asset) throw new Error('No seeded asset available');

    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: asset.id })
      .expect(201);
    const source = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send(botCreateBody([asset.id], 'Source bot'))
      .expect(201);
    const sourceId = source.body.bot.id as string;

    const robotGroup = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);
    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ robotGroupId: robotGroup.body.id })
      .expect(200);

    const blocked = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send(botCreateBody([asset.id], 'Copy without duplicate'))
      .expect(400);
    expect(blocked.body.error.code).toBe('VALIDATION_ERROR');

    const copy = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send({ ...botCreateBody([asset.id], 'Copy bot'), duplicateOfBotId: sourceId })
      .expect(201);
    expect(copy.body.bot.id).toBeTruthy();
  });

  it('falls back to the default group after the robot group is deleted', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const asset = assets[0];
    if (!asset) throw new Error('No seeded asset available');

    const robotGroup = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);
    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: asset.id, groupIds: [robotGroup.body.id] })
      .expect(201);
    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ robotGroupId: robotGroup.body.id })
      .expect(200);

    await agent
      .delete(`/api/v1/watchlist/groups/${robotGroup.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(204);

    const settings = await agent.get('/api/v1/settings/tokens').expect(200);
    expect(settings.body.robotGroupId).toBeNull();

    const created = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send(botCreateBody([asset.id], 'After fallback'))
      .expect(201);
    expect(created.body.bot.id).toBeTruthy();
  });

  it('clears a configured group back to null', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const group = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Покупки' })
      .expect(201);

    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ buyGroupId: group.body.id })
      .expect(200);

    const cleared = await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ buyGroupId: null })
      .expect(200);
    expect(cleared.body).toEqual({ buyGroupId: null, robotGroupId: null });

    const settings = await agent.get('/api/v1/settings/tokens').expect(200);
    expect(settings.body).toEqual({ buyGroupId: null, robotGroupId: null });
  });

  it('rejects duplication from an archived source bot', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const asset = assets[0];
    if (!asset) throw new Error('No seeded asset available');

    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: asset.id })
      .expect(201);
    const source = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send(botCreateBody([asset.id], 'Source bot'))
      .expect(201);
    const sourceId = source.body.bot.id as string;

    const robotGroup = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);
    await agent
      .patch('/api/v1/settings/tokens')
      .set('x-csrf-token', owner.csrf)
      .send({ robotGroupId: robotGroup.body.id })
      .expect(200);

    await agent
      .delete(`/api/v1/trading-bots/bots/${sourceId}`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);

    const blocked = await agent
      .post('/api/v1/trading-bots/bots')
      .set('x-csrf-token', owner.csrf)
      .send({ ...botCreateBody([asset.id], 'Copy bot'), duplicateOfBotId: sourceId })
      .expect(400);
    expect(blocked.body.error.code).toBe('VALIDATION_ERROR');
    expect(blocked.body.error.message).toBe('Source bot for duplication was not found');
  });
});
