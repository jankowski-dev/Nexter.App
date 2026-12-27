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

describe.runIf(canRun)('Tasks list API e2e', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof createDb>['pool'];

  async function setupOwner(agent: ReturnType<typeof request.agent>) {
    const email = `tasks-list-e2e-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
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

    return { csrf: csrfFrom(enabled) };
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

  it('returns all non-archived statuses and due dates when no filter is applied', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const createTask = (body: Record<string, unknown>) =>
      agent.post('/api/v1/tasks').set('x-csrf-token', owner.csrf).send(body).expect(201);
    const patchTask = (id: string, body: Record<string, unknown>) =>
      agent.patch(`/api/v1/tasks/${id}`).set('x-csrf-token', owner.csrf).send(body).expect(200);

    const oldOpen = await createTask({
      title: 'Old open 2024',
      dueAt: '2024-01-15T12:00:00.000Z',
    });
    const oldDone = await createTask({
      title: 'Old done 2023',
      dueAt: '2023-05-10T12:00:00.000Z',
    });
    await patchTask(oldDone.body.id as string, { status: 'done' });
    const oldCancelled = await createTask({
      title: 'Old cancelled 2025',
      dueAt: '2025-03-03T12:00:00.000Z',
    });
    await patchTask(oldCancelled.body.id as string, { status: 'cancelled' });
    const noDate = await createTask({ title: 'No due date' });
    const futureOpen = await createTask({
      title: 'Future open 2027',
      dueAt: '2027-01-01T12:00:00.000Z',
    });
    const archived = await createTask({
      title: 'Archived 2022',
      dueAt: '2022-02-02T12:00:00.000Z',
    });
    await patchTask(archived.body.id as string, { archived: true });

    const all = await agent.get('/api/v1/tasks?limit=500').expect(200);
    const rows = all.body.data as Array<{
      id: string;
      title: string;
      status: string;
      dueAt: string | null;
      completedAt: string | null;
      archivedAt: string | null;
    }>;
    expect(rows).toHaveLength(5);
    expect(rows.map((row) => row.id)).toEqual([
      oldOpen.body.id,
      futureOpen.body.id,
      noDate.body.id,
      oldDone.body.id,
      oldCancelled.body.id,
    ]);
    expect(rows.map((row) => row.status)).toEqual(['open', 'open', 'open', 'done', 'cancelled']);
    expect(rows.find((row) => row.id === oldDone.body.id)?.completedAt).not.toBeNull();
    expect(rows.find((row) => row.id === noDate.body.id)?.dueAt).toBeNull();
    expect(rows.find((row) => row.id === oldOpen.body.id)?.dueAt).toBe('2024-01-15T12:00:00.000Z');
    expect(rows.some((row) => row.id === archived.body.id)).toBe(false);

    const doneOnly = await agent.get('/api/v1/tasks?limit=500&status=done').expect(200);
    expect(doneOnly.body.data.map((row: { id: string }) => row.id)).toEqual([oldDone.body.id]);

    const range2024 = await agent
      .get('/api/v1/tasks?limit=500&from=2024-01-01T00:00:00.000Z&to=2024-12-31T23:59:59.999Z')
      .expect(200);
    expect(range2024.body.data.map((row: { id: string }) => row.id)).toEqual([oldOpen.body.id]);

    const wideRange = await agent
      .get('/api/v1/tasks?limit=500&from=2023-01-01T00:00:00.000Z&to=2027-12-31T23:59:59.999Z')
      .expect(200);
    expect(wideRange.body.data.map((row: { id: string }) => row.id)).toEqual([
      oldOpen.body.id,
      futureOpen.body.id,
      oldDone.body.id,
      oldCancelled.body.id,
    ]);

    const withArchived = await agent
      .get('/api/v1/tasks?limit=500&includeArchived=true')
      .expect(200);
    expect(withArchived.body.data).toHaveLength(6);
    const archivedOnly = await agent.get('/api/v1/tasks?limit=500&archivedOnly=true').expect(200);
    expect(archivedOnly.body.data.map((row: { id: string }) => row.id)).toEqual([archived.body.id]);
  }, 60_000);
});
