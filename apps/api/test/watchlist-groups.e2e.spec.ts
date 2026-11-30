import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { eq, sql } from 'drizzle-orm';
import { generateSync } from 'otplib';
import request from 'supertest';
import {
  assets,
  chains,
  createDb,
  watchlist,
  watchlistGroupItems,
  type Database,
} from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/shared/errors/all-exceptions.filter';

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

describe.runIf(canRun)('Watchlist groups API', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof createDb>['pool'];
  let firstAssetId: string;
  let secondAssetId: string;

  async function setupOwner(agent: ReturnType<typeof request.agent>) {
    const email = `watchlist-groups-e2e-${Date.now()}@example.com`;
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

    const rows = await db
      .select({ id: assets.id, symbol: assets.symbol })
      .from(assets)
      .innerJoin(chains, eq(assets.chainId, chains.id))
      .where(eq(chains.code, 'bsc'));
    const based = rows.find((row) => row.symbol === 'BASED');
    const link = rows.find((row) => row.symbol === 'LINK');
    if (!based || !link) throw new Error('Seeded BSC assets are missing');

    firstAssetId = based.id;
    secondAssetId = link.id;
  }, 30_000);

  beforeEach(async () => {
    await db.execute(sql`truncate table users restart identity cascade`);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('creates a token in two groups and keeps the default as primary', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const groups = await agent.get('/api/v1/watchlist/groups').expect(200);
    const defaultGroup = groups.body.groups.find((g: { isDefault: boolean }) => g.isDefault);
    if (!defaultGroup) throw new Error('default group is missing');
    const robots = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);

    const created = await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: firstAssetId, groupIds: [defaultGroup.id, robots.body.id] })
      .expect(201);

    expect(created.body.groupId).toBe(defaultGroup.id);
    expect(created.body.groupIds).toEqual(
      expect.arrayContaining([defaultGroup.id, robots.body.id]),
    );

    const rows = await db
      .select()
      .from(watchlistGroupItems)
      .where(eq(watchlistGroupItems.watchlistId, created.body.id));
    expect(rows).toHaveLength(2);
  });

  it('accepts a single legacy groupId on create', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const robots = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы 2' })
      .expect(201);

    const created = await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: secondAssetId, groupId: robots.body.id })
      .expect(201);

    expect(created.body.groupId).toBe(robots.body.id);
    expect(created.body.groupIds).toEqual([robots.body.id]);
  });

  it('rejects duplicate and foreign groups', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const groups = await agent.get('/api/v1/watchlist/groups').expect(200);
    const defaultGroup = groups.body.groups[0];

    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: firstAssetId, groupIds: [defaultGroup.id, defaultGroup.id] })
      .expect(400);

    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: firstAssetId, groupIds: ['00000000-0000-4000-8000-000000000000'] })
      .expect(404);
  });

  it('sets the primary to the default group when groupIds lists it last', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const groups = await agent.get('/api/v1/watchlist/groups').expect(200);
    const defaultGroup = groups.body.groups.find((g: { isDefault: boolean }) => g.isDefault);
    if (!defaultGroup) throw new Error('default group is missing');
    const robots = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы 3' })
      .expect(201);

    const created = await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: firstAssetId, groupIds: [robots.body.id, defaultGroup.id] })
      .expect(201);

    expect(created.body.groupId).toBe(defaultGroup.id);
    expect(created.body.groupIds).toEqual([defaultGroup.id, robots.body.id]);
  });

  it('defaults a create without group fields to the default group', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const groups = await agent.get('/api/v1/watchlist/groups').expect(200);
    const defaultGroup = groups.body.groups.find((g: { isDefault: boolean }) => g.isDefault);
    if (!defaultGroup) throw new Error('default group is missing');

    const created = await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: firstAssetId })
      .expect(201);

    expect(created.body.groupId).toBe(defaultGroup.id);
    expect(created.body.groupIds).toEqual([defaultGroup.id]);
  });

  it('lists a multi-group token in each group and counts it once per group', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const groups = await agent.get('/api/v1/watchlist/groups').expect(200);
    const defaultGroup = groups.body.groups.find((g: { isDefault: boolean }) => g.isDefault);
    if (!defaultGroup) throw new Error('default group is missing');
    const robots = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);

    const created = await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: firstAssetId, groupIds: [defaultGroup.id, robots.body.id] })
      .expect(201);

    const defaultList = await agent.get(`/api/v1/watchlist?groupId=${defaultGroup.id}`).expect(200);
    const robotsList = await agent.get(`/api/v1/watchlist?groupId=${robots.body.id}`).expect(200);
    expect(defaultList.body.data).toHaveLength(1);
    expect(robotsList.body.data).toHaveLength(1);
    expect(defaultList.body.data[0].id).toBe(created.body.id);
    expect(robotsList.body.data[0].id).toBe(created.body.id);
    expect(defaultList.body.data[0].groupIds).toEqual(
      expect.arrayContaining([defaultGroup.id, robots.body.id]),
    );
    expect(robotsList.body.data[0].groupIds).toEqual(
      expect.arrayContaining([defaultGroup.id, robots.body.id]),
    );

    const counts = await agent.get('/api/v1/watchlist/groups').expect(200);
    const defaultCount = counts.body.groups.find(
      (g: { id: string }) => g.id === defaultGroup.id,
    ).entryCount;
    const robotsCount = counts.body.groups.find(
      (g: { id: string }) => g.id === robots.body.id,
    ).entryCount;
    expect(defaultCount).toBe(1);
    expect(robotsCount).toBe(1);
  });

  it('keeps an unassigned legacy row visible in the default group', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const groups = await agent.get('/api/v1/watchlist/groups').expect(200);
    const defaultGroup = groups.body.groups.find((g: { isDefault: boolean }) => g.isDefault);
    if (!defaultGroup) throw new Error('default group is missing');

    await db.insert(watchlist).values({
      userId: owner.userId,
      assetId: firstAssetId,
      groupId: null,
    });

    const list = await agent.get(`/api/v1/watchlist?groupId=${defaultGroup.id}`).expect(200);
    expect(
      list.body.data.some((entry: { asset: { id: string } }) => entry.asset.id === firstAssetId),
    ).toBe(true);
  });
});
