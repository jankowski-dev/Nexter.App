import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { sql } from 'drizzle-orm';
import { generateSync } from 'otplib';
import request from 'supertest';
import { createDb, type Database } from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AllExceptionsFilter } from '../src/shared/errors/all-exceptions.filter';
import { assertDisposableTestDatabase } from './helpers/test-database';

/**
 * DB-gated feature-flag e2e: default HEALTH_ENABLED=false keeps the deploy inert,
 * keeps `/api/v1/health/status` readable and hides every data route with 404.
 */
const canRun = Boolean(
  process.env.NEXTER_TEST_DB === '1' &&
  process.env.DATABASE_URL &&
  process.env.SETUP_TOKEN &&
  process.env.AUTH_ENCRYPTION_KEY,
);

if (canRun) {
  assertDisposableTestDatabase(process.env.DATABASE_URL);
}

const previousHealthFlag = process.env.HEALTH_ENABLED;
delete process.env.HEALTH_ENABLED;

const password = 'correct horse battery staple';

function csrfFrom(response: request.Response): string {
  const setCookie = response.headers['set-cookie'];
  const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const raw = cookies.find((value) => value.startsWith('nexter_csrf='));

  return raw?.split(';')[0]?.split('=')[1] ?? '';
}

describe.runIf(canRun)('Health feature flag off (e2e)', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof createDb>['pool'];

  async function setupOwner(agent: ReturnType<typeof request.agent>): Promise<string> {
    const setup = await agent
      .post('/api/v1/auth/setup')
      .send({
        setupToken: process.env.SETUP_TOKEN,
        email: `health-disabled-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        password,
      })
      .expect(201);
    const setupCsrf = csrfFrom(setup);
    const totpSetup = await agent
      .post('/api/v1/auth/2fa/setup')
      .set('x-csrf-token', setupCsrf)
      .expect(200);
    const secret = totpSetup.body.secret as string;
    const enabled = await agent
      .post('/api/v1/auth/2fa/enable')
      .set('x-csrf-token', setupCsrf)
      .send({ code: generateSync({ secret }) })
      .expect(200);
    return csrfFrom(enabled);
  }

  beforeAll(async () => {
    const { AppModule } = await import('../src/app.module');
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
    try {
      await app.close();
      await pool.end();
    } finally {
      if (previousHealthFlag === undefined) {
        delete process.env.HEALTH_ENABLED;
      } else {
        process.env.HEALTH_ENABLED = previousHealthFlag;
      }
    }
  });

  it('keeps liveness/readiness, status and legacy habits while hiding data routes', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
    const browserHealth = await request(app.getHttpServer())
      .get('/health')
      .set('Accept', 'text/html')
      .expect(302);
    expect(browserHealth.headers.location).toBe('/health/nutrition');
    const probeHealth = await request(app.getHttpServer())
      .get('/health')
      .set('Accept', '*/*')
      .expect(200);
    expect(probeHealth.body).toMatchObject({ status: 'ok', version: expect.any(String) });
    await request(app.getHttpServer()).get('/ready').expect(200);
    await request(app.getHttpServer()).get('/api/v1/health/status').expect(401);

    const agent = request.agent(app.getHttpServer());
    const csrf = await setupOwner(agent);

    const status = await agent.get('/api/v1/health/status').expect(200);
    expect(status.body).toEqual({
      enabled: false,
      version: 'health-v1',
      today: new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Minsk',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date()),
      timezone: 'Europe/Minsk',
    });
    expect(status.headers['cache-control']).toBe('no-store');

    const catalog = await agent.get('/api/v1/health/catalog').expect(404);
    expect(catalog.body).toMatchObject({ error: { code: 'HEALTH_DISABLED' } });

    const profile = await agent.get('/api/v1/health/profile').expect(404);
    expect(profile.body).toMatchObject({ error: { code: 'HEALTH_DISABLED' } });

    const createHabit = await agent
      .post('/api/v1/health/habits')
      .set('x-csrf-token', csrf)
      .send({ name: 'Скрыто', startDate: '2026-01-05' })
      .expect(404);
    expect(createHabit.body).toMatchObject({ error: { code: 'HEALTH_DISABLED' } });

    const stats = await agent.get('/api/v1/health/statistics?period=7d').expect(404);
    expect(stats.body).toMatchObject({ error: { code: 'HEALTH_DISABLED' } });

    // Legacy habits endpoint is untouched and remains reachable.
    const legacy = await agent
      .post('/api/v1/habits')
      .set('x-csrf-token', csrf)
      .send({ name: 'Старая привычка', startedOn: '2026-01-05' })
      .expect(201);
    expect(legacy.body).toMatchObject({ name: 'Старая привычка' });
    const legacyList = await agent.get('/api/v1/habits').expect(200);
    expect(legacyList.body.data).toHaveLength(1);
  });
});
