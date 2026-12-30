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

describe.runIf(canRun)('Files e2e', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof createDb>['pool'];

  async function setupOwner(agent: ReturnType<typeof request.agent>) {
    const email = `files-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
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
    await db.execute(
      sql`truncate table file_folders, files, prices, market_quotes, audit_log, sessions, settings, rate_limits, users restart identity cascade`,
    );
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('uploads, lists, downloads and deletes a file scoped to the owner', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const dataUrl = 'data:text/plain;base64,aGVsbG8=';

    const created = await agent
      .post('/api/v1/files')
      .set('x-csrf-token', owner.csrf)
      .send({
        name: 'hello.txt',
        mimeType: 'text/plain',
        dataUrl,
        sourceKind: 'note',
        sourceId: 'note-1',
      })
      .expect(201);

    expect(created.body).toMatchObject({
      name: 'hello.txt',
      mimeType: 'text/plain',
      sizeBytes: 5,
      sourceKind: 'note',
      sourceId: 'note-1',
    });

    const listed = await agent.get('/api/v1/files?search=hello').expect(200);
    expect(listed.body.data).toHaveLength(1);
    expect(listed.body.data[0].id).toBe(created.body.id);

    const content = await agent.get(`/api/v1/files/${created.body.id}/content`).expect(200);
    expect(content.headers['content-type']).toContain('application/octet-stream');
    expect(content.headers['content-disposition']).toContain('hello.txt');
    expect(Buffer.from(content.body).toString('utf8')).toBe('hello');

    await agent
      .delete(`/api/v1/files/${created.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);

    const empty = await agent.get('/api/v1/files').expect(200);
    expect(empty.body.data).toHaveLength(0);
  });
});
