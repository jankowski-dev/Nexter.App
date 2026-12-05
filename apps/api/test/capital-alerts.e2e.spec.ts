import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { eq, sql } from 'drizzle-orm';
import { generateSync } from 'otplib';
import request from 'supertest';
import { createDb, marketQuotes, settings, viberNotifications, type Database } from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { CapitalAlertService } from '../src/modules/accounting/capital-alert.service';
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

describe.runIf(canRun)('Capital alerts', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof createDb>['pool'];
  let alerts: CapitalAlertService;

  async function setupOwner(agent: ReturnType<typeof request.agent>) {
    const email = `capital-e2e-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
    const setup = await agent
      .post('/api/v1/auth/setup')
      .send({ setupToken: process.env.SETUP_TOKEN, email, password })
      .expect(201);
    const totpSetup = await agent
      .post('/api/v1/auth/2fa/setup')
      .set('x-csrf-token', csrfFrom(setup))
      .expect(200);
    const enabled = await agent
      .post('/api/v1/auth/2fa/enable')
      .set('x-csrf-token', csrfFrom(setup))
      .send({ code: generateSync({ secret: totpSetup.body.secret as string }) })
      .expect(200);
    return { csrf: csrfFrom(enabled), userId: setup.body.user.id as string };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.register(cookie as any);
    app.setGlobalPrefix('api/v1', { exclude: ['health', 'ready'] });
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    alerts = app.get(CapitalAlertService);

    const created = createDb(process.env.DATABASE_URL ?? '');
    db = created.db;
    pool = created.pool;
  }, 30_000);

  beforeEach(async () => {
    await db.execute(sql`truncate table market_quotes, users restart identity cascade`);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('seeds a baseline, sends +5% alerts and does not repeat a flat window', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = (await agent.get('/api/v1/assets').expect(200)).body.assets as Array<{
      id: string;
      symbol: string;
      chainCode: string;
    }>;
    const accounts = (await agent.get('/api/v1/accounts').expect(200)).body.accounts as Array<{
      id: string;
      name: string;
    }>;
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = accounts.find((account) => account.name === 'Tangem BSC');
    expect(usdc).toBeDefined();
    expect(link).toBeDefined();
    expect(wallet).toBeDefined();

    await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'deposit',
        accountId: wallet?.id,
        assetId: usdc?.id,
        amount: '1000',
        usdValue: '1000',
      })
      .expect(201);
    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link?.id })
      .expect(201);
    await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: wallet?.id,
        assetId: link?.id,
        amount: '1000',
        quoteAssetId: usdc?.id,
        quoteAmount: '1000',
      })
      .expect(201);

    const now = new Date();
    await db.insert(marketQuotes).values({
      assetId: link?.id as string,
      priceUsd: '1.00000000',
      change24hPct: null,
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
      .patch('/api/v1/settings')
      .set('x-csrf-token', owner.csrf)
      .send({ viberNotificationsEnabled: true, viberCapitalChangeEnabled: true })
      .expect(200);

    const t0 = new Date('2026-12-04T18:00:00.000Z');
    await alerts.runOnce(t0);
    let [stateRow] = await db
      .select({ state: settings.capitalAlertState })
      .from(settings)
      .where(eq(settings.userId, owner.userId));
    expect(stateRow?.state).toMatchObject({
      version: 2,
      equityUsd: '1000.00000000',
      lastStep: 0,
    });

    await db
      .update(marketQuotes)
      .set({ priceUsd: '1.07000000', fetchedAt: new Date(), changedAt: new Date() })
      .where(eq(marketQuotes.assetId, link?.id as string));
    await alerts.runOnce(new Date(t0.getTime() + 301_000));

    const rows = await db
      .select()
      .from(viberNotifications)
      .where(eq(viberNotifications.type, 'capital_change'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: 'Увеличение капитала',
      body: '1070 USD (+70 USD) LINK (+7%)',
      status: 'pending',
    });

    await alerts.runOnce(new Date(t0.getTime() + 602_000));
    const afterFlat = await db
      .select()
      .from(viberNotifications)
      .where(eq(viberNotifications.type, 'capital_change'));
    expect(afterFlat).toHaveLength(1);

    await db
      .update(marketQuotes)
      .set({ priceUsd: '1.14490000', fetchedAt: new Date(), changedAt: new Date() })
      .where(eq(marketQuotes.assetId, link?.id as string));
    await alerts.runOnce(new Date(t0.getTime() + 903_000));
    const afterSecond = await db
      .select()
      .from(viberNotifications)
      .where(eq(viberNotifications.type, 'capital_change'));
    expect(afterSecond).toHaveLength(2);
    expect(afterSecond[1]?.body).toBe('1145 USD (+145 USD) LINK (+14%)');

    await agent
      .patch('/api/v1/settings')
      .set('x-csrf-token', owner.csrf)
      .send({ viberCapitalChangeEnabled: false })
      .expect(200);
    await alerts.runOnce(new Date(t0.getTime() + 1_204_000));
    [stateRow] = await db
      .select({ state: settings.capitalAlertState })
      .from(settings)
      .where(eq(settings.userId, owner.userId));
    expect(stateRow?.state).toMatchObject({ version: 2, day: '2026-12-04' });
    const afterDisable = await db
      .select()
      .from(viberNotifications)
      .where(eq(viberNotifications.type, 'capital_change'));
    expect(afterDisable).toHaveLength(2);
  }, 60_000);
});
