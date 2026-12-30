import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import { sql } from 'drizzle-orm';
import { generateSync } from 'otplib';
import request from 'supertest';
import { createDb, type Database } from '@nexter/db';
import { AppModule } from '../../src/app.module';
import { AllExceptionsFilter } from '../../src/shared/errors/all-exceptions.filter';
import { registerApiResponseHooks } from '../../src/shared/http/api-response-hooks';
import { HELMET_CSP_DIRECTIVES } from '../../src/shared/security/csp';

export const canRun = Boolean(
  process.env.NEXTER_TEST_DB === '1' &&
  process.env.DATABASE_URL &&
  process.env.SETUP_TOKEN &&
  process.env.AUTH_ENCRYPTION_KEY,
);

export const expectedQuota = Number(process.env.FILES_QUOTA_BYTES ?? 536_870_912);
export const smallQuota = expectedQuota <= 2 * 1024 * 1024;
export const FILE_MAX_BYTES = 10 * 1024 * 1024;

export type Owner = { csrf: string };
export type Agent = ReturnType<typeof request.agent>;

const password = 'correct horse battery staple';

export function csrfFrom(response: request.Response): string {
  const setCookie = response.headers['set-cookie'];
  const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const raw = cookies.find((value) => value.startsWith('nexter_csrf='));
  return raw?.split(';')[0]?.split('=')[1] ?? '';
}

export async function setupFilesV2App(options: { productionHooks?: boolean } = {}): Promise<{
  app: NestFastifyApplication;
  db: Database;
  pool: ReturnType<typeof createDb>['pool'];
}> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter({ bodyLimit: 16 * 1024 * 1024 }),
  );
  if (options.productionHooks) {
    registerApiResponseHooks(app.getHttpAdapter().getInstance());
    await app.register(helmet as any, {
      contentSecurityPolicy: { directives: HELMET_CSP_DIRECTIVES },
      xFrameOptions: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    });
  }
  await app.register(cookie as any);
  app.setGlobalPrefix('api/v1', { exclude: ['health', 'ready'] });
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  const created = createDb(process.env.DATABASE_URL ?? '');
  return { app, db: created.db, pool: created.pool };
}

export async function truncateFilesV2(db: Database): Promise<void> {
  await db.execute(
    sql`truncate table file_folders, files, prices, market_quotes, audit_log, sessions, settings, rate_limits, users restart identity cascade`,
  );
}

export async function setupOwner(agent: Agent): Promise<Owner> {
  const email = `files-v2-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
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

export function createFolder(agent: Agent, owner: Owner, name: string, parentId?: string | null) {
  return agent
    .post('/api/v1/file-folders')
    .set('x-csrf-token', owner.csrf)
    .send(parentId === undefined ? { name } : { name, parentId });
}

export function upload(
  agent: Agent,
  owner: Owner,
  name: string,
  content: string | Buffer,
  options: {
    mimeType?: string;
    dataUrlMime?: string;
    folderId?: string | null;
  } = {},
) {
  const mimeType = options.mimeType ?? 'text/plain';
  const dataMime = options.dataUrlMime ?? mimeType;
  const base64 = Buffer.from(content).toString('base64');
  return agent
    .post('/api/v1/files')
    .set('x-csrf-token', owner.csrf)
    .send({
      name,
      mimeType,
      dataUrl: `data:${dataMime};base64,${base64}`,
      ...(options.folderId !== undefined ? { folderId: options.folderId } : {}),
    });
}

export function patchFile(agent: Agent, owner: Owner, id: string, body: Record<string, unknown>) {
  return agent.patch(`/api/v1/files/${id}`).set('x-csrf-token', owner.csrf).send(body);
}

export function binaryGet(agent: Agent, path: string) {
  return agent
    .get(path)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });
}

export function bodyOf(res: request.Response): Buffer {
  return Buffer.isBuffer(res.body) ? res.body : Buffer.from(res.text ?? '');
}
