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

  it('preserves memberships on a partial metadata update', async () => {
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

    const updated = await agent
      .patch(`/api/v1/watchlist/${created.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ swapEnabled: true })
      .expect(200);

    expect(updated.body.groupIds).toEqual(
      expect.arrayContaining([defaultGroup.id, robots.body.id]),
    );
    expect(updated.body.groupId).toBe(defaultGroup.id);
  });

  it('replaces memberships with groupIds and keeps default primary', async () => {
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
      .send({ assetId: firstAssetId, groupIds: [robots.body.id] })
      .expect(201);

    const updated = await agent
      .patch(`/api/v1/watchlist/${created.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ groupIds: [defaultGroup.id, robots.body.id] })
      .expect(200);

    expect(updated.body.groupId).toBe(defaultGroup.id);
    expect(updated.body.groupIds).toEqual(
      expect.arrayContaining([defaultGroup.id, robots.body.id]),
    );
  });

  it('moves a token to the default group with groupId null', async () => {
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
      .send({ assetId: firstAssetId, groupIds: [robots.body.id] })
      .expect(201);

    const updated = await agent
      .patch(`/api/v1/watchlist/${created.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ groupId: null })
      .expect(200);

    expect(updated.body.groupId).toBe(defaultGroup.id);
    expect(updated.body.groupIds).toEqual([defaultGroup.id]);
  });

  it('adds a legacy groupId without dropping the other membership', async () => {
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
      .send({ assetId: firstAssetId, groupIds: [defaultGroup.id] })
      .expect(201);

    const updated = await agent
      .patch(`/api/v1/watchlist/${created.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ groupId: robots.body.id })
      .expect(200);

    expect(updated.body.groupIds).toEqual(
      expect.arrayContaining([defaultGroup.id, robots.body.id]),
    );
    expect(updated.body.groupId).toBe(defaultGroup.id);
  });

  it('keeps an unmirrored legacy primary when a legacy groupId is added', async () => {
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

    // Legacy row written before the join table existed: primary set, no membership row.
    const [legacy] = await db
      .insert(watchlist)
      .values({
        userId: owner.userId,
        assetId: firstAssetId,
        groupId: defaultGroup.id,
      })
      .returning({ id: watchlist.id });
    if (!legacy) throw new Error('legacy watchlist row was not created');
    const before = await db
      .select()
      .from(watchlistGroupItems)
      .where(eq(watchlistGroupItems.watchlistId, legacy.id));
    expect(before).toHaveLength(0);

    const updated = await agent
      .patch(`/api/v1/watchlist/${legacy.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ groupId: robots.body.id })
      .expect(200);

    const memberships = await db
      .select()
      .from(watchlistGroupItems)
      .where(eq(watchlistGroupItems.watchlistId, legacy.id));
    expect(memberships.map((row) => row.groupId).sort()).toEqual(
      [defaultGroup.id, robots.body.id].sort(),
    );
    expect(updated.body.groupIds).toEqual(
      expect.arrayContaining([defaultGroup.id, robots.body.id]),
    );
    expect(updated.body.groupId).toBe(defaultGroup.id);
  });

  it('keeps a custom unmirrored primary when another legacy groupId is added', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const observation = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Наблюдение' })
      .expect(201);
    const robots = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);

    // Unmirrored row with a custom primary; neither target group is the default.
    const [legacy] = await db
      .insert(watchlist)
      .values({
        userId: owner.userId,
        assetId: secondAssetId,
        groupId: observation.body.id,
      })
      .returning({ id: watchlist.id });
    if (!legacy) throw new Error('legacy watchlist row was not created');

    const updated = await agent
      .patch(`/api/v1/watchlist/${legacy.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ groupId: robots.body.id })
      .expect(200);

    const memberships = await db
      .select()
      .from(watchlistGroupItems)
      .where(eq(watchlistGroupItems.watchlistId, legacy.id));
    expect(memberships.map((row) => row.groupId).sort()).toEqual(
      [observation.body.id, robots.body.id].sort(),
    );
    expect(updated.body.groupIds).toEqual(
      expect.arrayContaining([observation.body.id, robots.body.id]),
    );
    expect(updated.body.groupId).toBe(robots.body.id);
  });

  it('keeps a non-default primary when groupIds still includes it', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const robots = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);
    const observation = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Наблюдение' })
      .expect(201);

    const created = await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: firstAssetId, groupIds: [robots.body.id] })
      .expect(201);
    expect(created.body.groupId).toBe(robots.body.id);

    const updated = await agent
      .patch(`/api/v1/watchlist/${created.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ groupIds: [observation.body.id, robots.body.id] })
      .expect(200);

    expect(updated.body.groupId).toBe(robots.body.id);
    expect(updated.body.groupIds).toEqual(
      expect.arrayContaining([observation.body.id, robots.body.id]),
    );
  });

  it('drops memberships omitted from groupIds', async () => {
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

    const updated = await agent
      .patch(`/api/v1/watchlist/${created.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ groupIds: [robots.body.id] })
      .expect(200);

    expect(updated.body.groupIds).toEqual([robots.body.id]);
    expect(updated.body.groupId).toBe(robots.body.id);
  });

  it('deletes a shared group without removing the token from the other group', async () => {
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

    await agent
      .delete(`/api/v1/watchlist/groups/${robots.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(204);

    const after = await agent.get('/api/v1/watchlist').expect(200);
    const row = after.body.data.find((entry: { id: string }) => entry.id === created.body.id);
    expect(row.groupIds).toEqual([defaultGroup.id]);
    expect(row.groupId).toBe(defaultGroup.id);
  });

  it('reassigns the primary to the first remaining group when the default is not a member', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const robots = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Роботы' })
      .expect(201);
    const observation = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Наблюдение' })
      .expect(201);

    const created = await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: firstAssetId, groupIds: [robots.body.id, observation.body.id] })
      .expect(201);
    expect(created.body.groupId).toBe(robots.body.id);

    await agent
      .delete(`/api/v1/watchlist/groups/${robots.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(204);

    const rows = await db
      .select()
      .from(watchlistGroupItems)
      .where(eq(watchlistGroupItems.watchlistId, created.body.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.groupId).toBe(observation.body.id);

    const after = await agent.get('/api/v1/watchlist').expect(200);
    const row = after.body.data.find((entry: { id: string }) => entry.id === created.body.id);
    expect(row.groupIds).toEqual([observation.body.id]);
    expect(row.groupId).toBe(observation.body.id);
  });

  it('moves an orphaned token to the default group when its only group is deleted', async () => {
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
      .send({ assetId: firstAssetId, groupIds: [robots.body.id] })
      .expect(201);

    await agent
      .delete(`/api/v1/watchlist/groups/${robots.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(204);

    const rows = await db
      .select()
      .from(watchlistGroupItems)
      .where(eq(watchlistGroupItems.watchlistId, created.body.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.groupId).toBe(defaultGroup.id);

    const after = await agent.get('/api/v1/watchlist').expect(200);
    const row = after.body.data.find((entry: { id: string }) => entry.id === created.body.id);
    expect(row.groupIds).toEqual([defaultGroup.id]);
    expect(row.groupId).toBe(defaultGroup.id);

    const filtered = await agent.get(`/api/v1/watchlist?groupId=${defaultGroup.id}`).expect(200);
    expect(filtered.body.data.some((entry: { id: string }) => entry.id === created.body.id)).toBe(
      true,
    );

    const groupsAfter = await agent.get('/api/v1/watchlist/groups').expect(200);
    const defaultCount = groupsAfter.body.groups.find(
      (group: { id: string }) => group.id === defaultGroup.id,
    ).entryCount;
    expect(defaultCount).toBe(1);
  });

  it('rejects deleting the default group', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const groups = await agent.get('/api/v1/watchlist/groups').expect(200);
    const defaultGroup = groups.body.groups.find((g: { isDefault: boolean }) => g.isDefault);
    if (!defaultGroup) throw new Error('default group is missing');

    await agent
      .delete(`/api/v1/watchlist/groups/${defaultGroup.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(400);

    const after = await agent.get('/api/v1/watchlist/groups').expect(200);
    expect(after.body.groups.some((group: { id: string }) => group.id === defaultGroup.id)).toBe(
      true,
    );
  });
});
