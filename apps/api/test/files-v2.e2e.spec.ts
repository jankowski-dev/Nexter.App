import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { inArray, sql } from 'drizzle-orm';
import { generateSync } from 'otplib';
import request from 'supertest';
import { auditLog, createDb, type Database } from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/shared/errors/all-exceptions.filter';

const canRun = Boolean(
  process.env.NEXTER_TEST_DB === '1' &&
  process.env.DATABASE_URL &&
  process.env.SETUP_TOKEN &&
  process.env.AUTH_ENCRYPTION_KEY,
);

const expectedQuota = Number(process.env.FILES_QUOTA_BYTES ?? 536_870_912);
const smallQuota = expectedQuota <= 2 * 1024 * 1024;
const password = 'correct horse battery staple';
const FILE_MAX_BYTES = 10 * 1024 * 1024;

function csrfFrom(response: request.Response): string {
  const setCookie = response.headers['set-cookie'];
  const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const raw = cookies.find((value) => value.startsWith('nexter_csrf='));
  return raw?.split(';')[0]?.split('=')[1] ?? '';
}

function bodyOf(res: request.Response): Buffer {
  return Buffer.isBuffer(res.body) ? res.body : Buffer.from(res.text ?? '');
}

describe.runIf(canRun)('Files V2 API e2e', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof createDb>['pool'];

  type Owner = { csrf: string };
  type Agent = ReturnType<typeof request.agent>;

  async function setupOwner(agent: Agent): Promise<Owner> {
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

  function createFolder(agent: Agent, owner: Owner, name: string, parentId?: string | null) {
    return agent
      .post('/api/v1/file-folders')
      .set('x-csrf-token', owner.csrf)
      .send(parentId === undefined ? { name } : { name, parentId });
  }

  function upload(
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

  function patchFile(
    agent: Agent,
    owner: Owner,
    id: string,
    body: Record<string, unknown>,
  ) {
    return agent.patch(`/api/v1/files/${id}`).set('x-csrf-token', owner.csrf).send(body);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ bodyLimit: 16 * 1024 * 1024 }),
    );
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

  it('manages folders: CRUD, nesting, duplicates and owner-scoped 404s', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const root = await createFolder(agent, owner, '  Документы  ').expect(201);
    expect(root.body).toMatchObject({ name: 'Документы', parentId: null, favorite: false });

    const nested = await createFolder(agent, owner, 'Отчёты', root.body.id).expect(201);
    expect(nested.body.parentId).toBe(root.body.id);

    const list = await agent.get('/api/v1/file-folders').expect(200);
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data.map((item: { name: string }) => item.name)).toEqual([
      'Документы',
      'Отчёты',
    ]);

    const duplicate = await createFolder(agent, owner, 'документы').expect(409);
    expect(duplicate.body.error.code).toBe('FOLDER_NAME_TAKEN');

    const invalid = await createFolder(agent, owner, 'a/b').expect(400);
    expect(invalid.body.error.code).toBe('FOLDER_NAME_INVALID');

    const favorite = await agent
      .patch(`/api/v1/file-folders/${root.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ favorite: true })
      .expect(200);
    expect(favorite.body.favorite).toBe(true);

    const renamed = await agent
      .patch(`/api/v1/file-folders/${nested.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Годовые отчёты' })
      .expect(200);
    expect(renamed.body.name).toBe('Годовые отчёты');

    const missingParent = await agent
      .patch(`/api/v1/file-folders/${nested.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ parentId: '00000000-0000-4000-8000-000000000000' })
      .expect(404);
    expect(missingParent.body.error.code).toBe('FOLDER_NOT_FOUND');

    await agent
      .patch('/api/v1/file-folders/00000000-0000-4000-8000-000000000000')
      .set('x-csrf-token', owner.csrf)
      .send({ favorite: true })
      .expect(404);
    await agent
      .delete('/api/v1/file-folders/00000000-0000-4000-8000-000000000000')
      .set('x-csrf-token', owner.csrf)
      .expect(404);
    await patchFile(agent, owner, '00000000-0000-4000-8000-000000000000', { favorite: true }).expect(
      404,
    );
    await agent
      .delete('/api/v1/files/00000000-0000-4000-8000-000000000000')
      .set('x-csrf-token', owner.csrf)
      .expect(404);
    await agent.get('/api/v1/files/00000000-0000-4000-8000-000000000000/content').expect(404);
  });

  it('rejects folder cycles and depth 11, and deletes folders moving direct children to root', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const f1 = (await createFolder(agent, owner, 'F1').expect(201)).body;
    const f2 = (await createFolder(agent, owner, 'F2').expect(201)).body;
    const child = (await createFolder(agent, owner, 'Child', f1.id).expect(201)).body;
    const grand = (await createFolder(agent, owner, 'Grand', child.id).expect(201)).body;

    const selfMove = await agent
      .patch(`/api/v1/file-folders/${f1.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ parentId: f1.id })
      .expect(409);
    expect(selfMove.body.error.code).toBe('FOLDER_CYCLE');
    const cycleMove = await agent
      .patch(`/api/v1/file-folders/${f1.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ parentId: grand.id })
      .expect(409);
    expect(cycleMove.body.error.code).toBe('FOLDER_CYCLE');
    await agent
      .patch(`/api/v1/file-folders/${child.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ parentId: f2.id })
      .expect(200);

    const chainRoot = (await createFolder(agent, owner, 'Глубина').expect(201)).body;
    let parentId = chainRoot.id as string;
    for (let depth = 2; depth <= 10; depth += 1) {
      const created = await createFolder(agent, owner, `Уровень ${depth}`, parentId).expect(201);
      parentId = created.body.id;
    }
    const tooDeep = await createFolder(agent, owner, 'Уровень 11', parentId).expect(409);
    expect(tooDeep.body.error.code).toBe('FOLDER_DEPTH_EXCEEDED');
    const moveMe = (await createFolder(agent, owner, 'MoveMe').expect(201)).body;
    const tooDeepMove = await agent
      .patch(`/api/v1/file-folders/${moveMe.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ parentId })
      .expect(409);
    expect(tooDeepMove.body.error.code).toBe('FOLDER_DEPTH_EXCEEDED');

    const del = (await createFolder(agent, owner, 'Del').expect(201)).body;
    const sub = (await createFolder(agent, owner, 'Sub', del.id).expect(201)).body;
    const deep = (await createFolder(agent, owner, 'Deep', sub.id).expect(201)).body;
    const fileDel = (await upload(agent, owner, 'in-del.txt', 'del', { folderId: del.id }).expect(201))
      .body;
    const fileSub = (await upload(agent, owner, 'in-sub.txt', 'sub', { folderId: sub.id }).expect(201))
      .body;
    const fileRoot = (await upload(agent, owner, 'in-root.txt', 'root').expect(201)).body;

    const removed = await agent
      .delete(`/api/v1/file-folders/${del.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);
    expect(removed.body).toEqual({ movedFiles: 1, movedFolders: 1 });

    const folders = (await agent.get('/api/v1/file-folders').expect(200)).body.data as Array<{
      id: string;
      parentId: string | null;
    }>;
    expect(folders.find((item) => item.id === sub.id)?.parentId).toBeNull();
    expect(folders.find((item) => item.id === deep.id)?.parentId).toBe(sub.id);
    expect(folders.find((item) => item.id === del.id)).toBeUndefined();

    const rootFiles = await agent
      .get('/api/v1/files')
      .query({ folderId: 'root' })
      .expect(200);
    const rootIds = rootFiles.body.data.map((item: { id: string }) => item.id);
    expect(rootIds).toContain(fileDel.id);
    expect(rootIds).toContain(fileRoot.id);
    expect(rootIds).not.toContain(fileSub.id);

    const subFiles = await agent.get('/api/v1/files').query({ search: 'in-sub' }).expect(200);
    expect(subFiles.body.data).toHaveLength(1);
    expect(subFiles.body.data[0]).toMatchObject({ id: fileSub.id, folderId: sub.id });
    const content = await agent.get(`/api/v1/files/${fileSub.id}/content`).expect(200);
    expect(bodyOf(content).toString()).toBe('sub');
  });

  it('uploads into folders with auto-suffix, supports update, filters, search escaping and sorting', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const f1 = (await createFolder(agent, owner, 'F1').expect(201)).body;
    const f2 = (await createFolder(agent, owner, 'F2').expect(201)).body;

    const first = (
      await upload(agent, owner, 'Отчёт.txt', 'one', { folderId: f1.id }).expect(201)
    ).body;
    expect(first).toMatchObject({ folderId: f1.id, favorite: false, deletedAt: null });
    const second = (
      await upload(agent, owner, 'Отчёт.txt', 'two', { folderId: f1.id }).expect(201)
    ).body;
    expect(second.name).toBe('Отчёт (2).txt');
    const rootFirst = (await upload(agent, owner, 'Отчёт.txt', 'root').expect(201)).body;
    expect(rootFirst.name).toBe('Отчёт.txt');
    const rootSecond = (await upload(agent, owner, 'Отчёт.txt', 'root2').expect(201)).body;
    expect(rootSecond.name).toBe('Отчёт (2).txt');

    await upload(agent, owner, '100%_a.txt', 'pct', { folderId: f1.id }).expect(201);
    await upload(agent, owner, '100XXa.txt', 'xx', { folderId: f1.id }).expect(201);

    const clip = (await upload(agent, owner, 'clip.mp4', 'video', { mimeType: 'video/mp4' }).expect(201))
      .body;
    await upload(agent, owner, 'pic.png', 'png', { mimeType: 'image/png' }).expect(201);
    await upload(agent, owner, 'data.json', '{"a":1}', { mimeType: 'application/json' }).expect(201);
    await upload(agent, owner, 'doc.pdf', '%PDF-1.4', { mimeType: 'application/pdf' }).expect(201);

    const f1List = await agent.get('/api/v1/files').query({ folderId: f1.id }).expect(200);
    expect(f1List.body.data).toHaveLength(4);
    expect(f1List.body.data.every((item: { folderId: string }) => item.folderId === f1.id)).toBe(
      true,
    );
    const rootList = await agent.get('/api/v1/files').query({ folderId: 'root' }).expect(200);
    expect(rootList.body.data).toHaveLength(6);

    await agent
      .get('/api/v1/files')
      .query({ folderId: '00000000-0000-4000-8000-000000000000' })
      .expect(404);

    const escaped = await agent.get('/api/v1/files').query({ search: '100%_' }).expect(200);
    expect(escaped.body.data.map((item: { name: string }) => item.name)).toEqual(['100%_a.txt']);

    const favorite = await patchFile(agent, owner, first.id, { favorite: true }).expect(200);
    expect(favorite.body.favorite).toBe(true);
    const favorites = await agent.get('/api/v1/files').query({ favorite: 'true' }).expect(200);
    expect(favorites.body.data.map((item: { id: string }) => item.id)).toEqual([first.id]);
    const nonFavorites = await agent.get('/api/v1/files').query({ favorite: 'false' }).expect(200);
    expect(nonFavorites.body.data.map((item: { id: string }) => item.id)).not.toContain(first.id);

    const media = await agent.get('/api/v1/files').query({ group: 'media' }).expect(200);
    expect(media.body.data.map((item: { id: string }) => item.id)).toEqual([clip.id]);
    const images = await agent.get('/api/v1/files').query({ group: 'images' }).expect(200);
    expect(images.body.data.map((item: { name: string }) => item.name)).toEqual(['pic.png']);
    const documents = await agent.get('/api/v1/files').query({ group: 'documents' }).expect(200);
    const documentNames = documents.body.data.map((item: { name: string }) => item.name);
    expect(documentNames).toContain('doc.pdf');
    expect(documentNames).toContain('data.json');
    expect(documentNames).not.toContain('pic.png');

    await upload(agent, owner, 'b.txt', 'bb', { folderId: f2.id }).expect(201);
    await upload(agent, owner, 'a.txt', 'aaaaa', { folderId: f2.id }).expect(201);
    await upload(agent, owner, 'c.pdf', '1234567890', {
      folderId: f2.id,
      mimeType: 'application/pdf',
    }).expect(201);

    const byName = await agent
      .get('/api/v1/files')
      .query({ folderId: f2.id, sort: 'name', direction: 'asc' })
      .expect(200);
    expect(byName.body.data.map((item: { name: string }) => item.name)).toEqual([
      'a.txt',
      'b.txt',
      'c.pdf',
    ]);
    const byNameDesc = await agent
      .get('/api/v1/files')
      .query({ folderId: f2.id, sort: 'name', direction: 'desc' })
      .expect(200);
    expect(byNameDesc.body.data.map((item: { name: string }) => item.name)).toEqual([
      'c.pdf',
      'b.txt',
      'a.txt',
    ]);
    const bySize = await agent
      .get('/api/v1/files')
      .query({ folderId: f2.id, sort: 'size', direction: 'desc' })
      .expect(200);
    expect(bySize.body.data.map((item: { name: string }) => item.name)).toEqual([
      'c.pdf',
      'a.txt',
      'b.txt',
    ]);
    const byType = await agent
      .get('/api/v1/files')
      .query({ folderId: f2.id, sort: 'type', direction: 'asc' })
      .expect(200);
    expect(byType.body.data.map((item: { name: string }) => item.name)).toEqual([
      'c.pdf',
      'a.txt',
      'b.txt',
    ]);
    await agent
      .get('/api/v1/files')
      .query({ folderId: f2.id, sort: 'created', direction: 'asc' })
      .expect(200);

    const duplicateRename = await patchFile(agent, owner, second.id, { name: 'Отчёт.txt' }).expect(409);
    expect(duplicateRename.body.error.code).toBe('FILE_NAME_TAKEN');
    const renamed = await patchFile(agent, owner, second.id, { name: 'Итог.txt' }).expect(200);
    expect(renamed.body.name).toBe('Итог.txt');
    const invalidRename = await patchFile(agent, owner, second.id, { name: 'bad/name.txt' }).expect(
      400,
    );
    expect(invalidRename.body.error.code).toBe('FILE_NAME_INVALID');
    await patchFile(agent, owner, second.id, { name: '' }).expect(400);
    await patchFile(agent, owner, second.id, {}).expect(400);
    const missingFolder = await patchFile(agent, owner, second.id, {
      folderId: '00000000-0000-4000-8000-000000000000',
    }).expect(404);
    expect(missingFolder.body.error.code).toBe('FOLDER_NOT_FOUND');

    const moved = await patchFile(agent, owner, second.id, { folderId: f2.id }).expect(200);
    expect(moved.body.folderId).toBe(f2.id);
    await upload(agent, owner, 'dup.txt', 'f1', { folderId: f1.id }).expect(201);
    const f2Dup = (await upload(agent, owner, 'dup.txt', 'f2', { folderId: f2.id }).expect(201)).body;
    const moveConflict = await patchFile(agent, owner, f2Dup.id, { folderId: f1.id }).expect(409);
    expect(moveConflict.body.error.code).toBe('FILE_NAME_TAKEN');

    const combined = await patchFile(agent, owner, second.id, {
      name: 'Итог 2.txt',
      folderId: f1.id,
      favorite: true,
    }).expect(200);
    expect(combined.body).toMatchObject({
      name: 'Итог 2.txt',
      folderId: f1.id,
      favorite: true,
    });
  });

  it('handles trash, restore, purge, empty trash and stats including the bin', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const folder = (await createFolder(agent, owner, 'F').expect(201)).body;
    const a = (await upload(agent, owner, 'a.txt', 'hello').expect(201)).body;
    const b = (await upload(agent, owner, 'b.txt', '0123456789').expect(201)).body;
    await upload(agent, owner, 'c.txt', 'x'.repeat(20), { folderId: folder.id }).expect(201);
    await upload(agent, owner, 'p.jpg', '1234', { mimeType: 'image/jpeg' }).expect(201);
    await upload(agent, owner, 'v.mp4', '123456', { mimeType: 'video/mp4' }).expect(201);
    await upload(agent, owner, 'z.zip', '12345678', { mimeType: 'application/zip' }).expect(201);
    await upload(agent, owner, 'o.bin', '12', { mimeType: 'application/octet-stream' }).expect(201);

    const stats = await agent.get('/api/v1/files/stats').expect(200);
    expect(stats.body).toEqual({
      filesCount: 7,
      foldersCount: 1,
      favoritesCount: 0,
      trashCount: 0,
      totalBytes: 55,
      quotaBytes: expectedQuota,
      byGroup: {
        documents: { count: 3, bytes: 35 },
        images: { count: 1, bytes: 4 },
        media: { count: 1, bytes: 6 },
        archives: { count: 1, bytes: 8 },
        other: { count: 1, bytes: 2 },
      },
    });

    const rootStats = await agent
      .get('/api/v1/files/stats')
      .query({ folderId: 'root' })
      .expect(200);
    expect(rootStats.body.folderObjectsCount).toBe(7);
    const folderStats = await agent
      .get('/api/v1/files/stats')
      .query({ folderId: folder.id })
      .expect(200);
    expect(folderStats.body.folderObjectsCount).toBe(1);
    await agent
      .get('/api/v1/files/stats')
      .query({ folderId: '00000000-0000-4000-8000-000000000000' })
      .expect(404);

    await agent
      .patch(`/api/v1/file-folders/${folder.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ favorite: true })
      .expect(200);
    await patchFile(agent, owner, a.id, { favorite: true }).expect(200);
    const withFavorites = await agent.get('/api/v1/files/stats').expect(200);
    expect(withFavorites.body.favoritesCount).toBe(2);

    await agent
      .delete(`/api/v1/files/${a.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);
    await agent
      .delete(`/api/v1/files/${a.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);
    const activeList = await agent.get('/api/v1/files').expect(200);
    expect(activeList.body.data.map((item: { id: string }) => item.id)).not.toContain(a.id);
    const trashList = await agent.get('/api/v1/files').query({ trashed: 'true' }).expect(200);
    expect(trashList.body.data.map((item: { id: string }) => item.id)).toEqual([a.id]);
    expect(trashList.body.data[0].deletedAt).toEqual(expect.any(String));
    const notTrashed = await agent.get('/api/v1/files').query({ trashed: 'false' }).expect(200);
    expect(notTrashed.body.data.map((item: { id: string }) => item.id)).not.toContain(a.id);

    const trashedPatch = await patchFile(agent, owner, a.id, { name: 'x.txt' }).expect(409);
    expect(trashedPatch.body.error.code).toBe('FILE_TRASHED');
    await patchFile(agent, owner, a.id, { favorite: false }).expect(409);

    const trashedStats = await agent.get('/api/v1/files/stats').expect(200);
    expect(trashedStats.body).toMatchObject({
      filesCount: 6,
      trashCount: 1,
      favoritesCount: 1,
      totalBytes: 55,
    });
    expect(trashedStats.body.byGroup.documents).toEqual({ count: 2, bytes: 30 });

    const notTrashedPurge = await agent
      .delete(`/api/v1/files/${b.id}`)
      .query({ purge: 'true' })
      .set('x-csrf-token', owner.csrf)
      .expect(409);
    expect(notTrashedPurge.body.error.code).toBe('FILE_NOT_TRASHED');

    const restored = await agent
      .post(`/api/v1/files/${a.id}/restore`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);
    expect(restored.body).toMatchObject({ id: a.id, deletedAt: null, favorite: true });
    await agent.post(`/api/v1/files/${a.id}/restore`).set('x-csrf-token', owner.csrf).expect(200);
    const restoredStats = await agent.get('/api/v1/files/stats').expect(200);
    expect(restoredStats.body).toMatchObject({
      filesCount: 7,
      trashCount: 0,
      favoritesCount: 2,
      totalBytes: 55,
    });

    await agent.delete(`/api/v1/files/${a.id}`).set('x-csrf-token', owner.csrf).expect(200);
    await agent.delete(`/api/v1/files/${b.id}`).set('x-csrf-token', owner.csrf).expect(200);
    await agent
      .delete(`/api/v1/files/${b.id}`)
      .query({ purge: 'true' })
      .set('x-csrf-token', owner.csrf)
      .expect(200);
    const afterPurge = await agent.get('/api/v1/files/stats').expect(200);
    expect(afterPurge.body).toMatchObject({ filesCount: 5, trashCount: 1, totalBytes: 45 });

    const emptied = await agent
      .post('/api/v1/files/trash/empty')
      .set('x-csrf-token', owner.csrf)
      .expect(200);
    expect(emptied.body).toEqual({ purgedCount: 1, freedBytes: 5 });
    const finalStats = await agent.get('/api/v1/files/stats').expect(200);
    expect(finalStats.body).toMatchObject({ filesCount: 5, trashCount: 0, totalBytes: 40 });
    const finalTrash = await agent.get('/api/v1/files').query({ trashed: 'true' }).expect(200);
    expect(finalTrash.body.data).toHaveLength(0);
  });

  it.skipIf(!smallQuota)('enforces the storage quota with 413 details', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const chunk = Buffer.alloc(600 * 1024, 7);

    const first = await upload(agent, owner, 'first.bin', chunk, {
      mimeType: 'application/octet-stream',
    }).expect(201);
    expect(first.body.sizeBytes).toBe(600 * 1024);

    const rejected = await upload(agent, owner, 'second.bin', chunk, {
      mimeType: 'application/octet-stream',
    }).expect(413);
    expect(rejected.body.error).toMatchObject({
      code: 'FILES_QUOTA_EXCEEDED',
      details: {
        usedBytes: 600 * 1024,
        quotaBytes: expectedQuota,
        fileBytes: 600 * 1024,
      },
    });
    expect(rejected.body.error.message).toContain('Недостаточно места');

    const list = await agent.get('/api/v1/files').expect(200);
    expect(list.body.data).toHaveLength(1);
    const stats = await agent.get('/api/v1/files/stats').expect(200);
    expect(stats.body.totalBytes).toBe(600 * 1024);
  });

  it.skipIf(!smallQuota)('serializes concurrent uploads under the quota advisory lock', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const chunk = Buffer.alloc(600 * 1024, 9);

    const [first, second] = await Promise.all([
      upload(agent, owner, 'race-1.bin', chunk, { mimeType: 'application/octet-stream' }),
      upload(agent, owner, 'race-2.bin', chunk, { mimeType: 'application/octet-stream' }),
    ]);
    const statuses = [first.status, second.status].sort((left, right) => left - right);
    expect(statuses).toEqual([201, 413]);
    const failed = first.status === 413 ? first : second;
    expect(failed.body.error.code).toBe('FILES_QUOTA_EXCEEDED');
    const list = await agent.get('/api/v1/files').expect(200);
    expect(list.body.data).toHaveLength(1);
    const stats = await agent.get('/api/v1/files/stats').expect(200);
    expect(stats.body.totalBytes).toBe(600 * 1024);
  });

  it('rejects files above 10 MiB', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const oversize = Buffer.alloc(FILE_MAX_BYTES + 1, 1);
    const rejected = await upload(agent, owner, 'big.bin', oversize, {
      mimeType: 'application/octet-stream',
    }).expect(400);
    expect(rejected.body.error.code).toBe('FILE_TOO_LARGE');
    expect(rejected.body.error.details).toEqual({ maxBytes: FILE_MAX_BYTES });
  });

  it('serves inline content only for allowlisted MIME and extension pairs', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const pdf = '%PDF-1.4 inline';
    const files = {
      pdf: (await upload(agent, owner, 'Отчёт.pdf', pdf, { mimeType: 'application/pdf' }).expect(201))
        .body,
      png: (await upload(agent, owner, 'pic.png', 'png-bytes', { mimeType: 'image/png' }).expect(201))
        .body,
      txt: (await upload(agent, owner, 'notes.txt', 'hello inline').expect(201)).body,
      json: (await upload(agent, owner, 'data.json', '{"ok":true}', { mimeType: 'application/json' })
        .expect(201)).body,
      mp3: (await upload(agent, owner, 'voice.mp3', 'mp3-bytes', { mimeType: 'audio/mpeg' })
        .expect(201)).body,
      mp4: (await upload(agent, owner, 'clip.mp4', 'mp4-bytes', { mimeType: 'video/mp4' })
        .expect(201)).body,
      csv: (await upload(agent, owner, 'table.csv', 'a,b\n1,2', { mimeType: 'text/csv' }).expect(201))
        .body,
    };
    const binary = (path: string) =>
      agent
        .get(path)
        .buffer(true)
        .parse((res, callback) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => callback(null, Buffer.concat(chunks)));
        });

    const allowed: Array<[string, string, string]> = [
      [files.pdf.id, 'application/pdf', pdf],
      [files.png.id, 'image/png', 'png-bytes'],
      [files.txt.id, 'text/plain', 'hello inline'],
      [files.json.id, 'application/json', '{"ok":true}'],
      [files.mp3.id, 'audio/mpeg', 'mp3-bytes'],
      [files.mp4.id, 'video/mp4', 'mp4-bytes'],
      [files.csv.id, 'text/csv', 'a,b\n1,2'],
    ];
    for (const [id, mime, expected] of allowed) {
      const response = await binary(`/api/v1/files/${id}/content?disposition=inline`).expect(200);
      expect(response.headers['content-type']).toBe(mime);
      expect(response.headers['content-disposition']).toMatch(/^inline; filename="/);
      expect(response.headers['content-disposition']).toContain("filename*=UTF-8''");
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['cache-control']).toBe('private, no-store');
      expect(response.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
      expect(response.headers['cross-origin-resource-policy']).toBe('same-origin');
      expect(bodyOf(response).toString('utf8')).toBe(expected);
    }

    const forbidden: Array<[string, string, string]> = [];
    const addForbidden = async (name: string, content: string, mime: string) => {
      const created = (await upload(agent, owner, name, content, { mimeType: mime }).expect(201)).body;
      forbidden.push([created.id, content, mime]);
    };
    await addForbidden('page.html', '<script>alert(1)</script>', 'text/html');
    await addForbidden('icon.svg', '<svg></svg>', 'image/svg+xml');
    await addForbidden('doc.xml', '<x/>', 'application/xml');
    await addForbidden('app.js', 'alert(1)', 'application/javascript');
    await addForbidden('style.css', 'body{}', 'text/css');
    await addForbidden('mismatch.pdf', 'plain', 'text/plain');
    for (const [id] of forbidden) {
      const blocked = await agent
        .get(`/api/v1/files/${id}/content?disposition=inline`)
        .expect(415);
      expect(blocked.body.error.code).toBe('FILE_INLINE_FORBIDDEN');
    }

    const legacy = await binary(`/api/v1/files/${files.pdf.id}/content`).expect(200);
    expect(legacy.headers['content-type']).toBe('application/octet-stream');
    expect(legacy.headers['content-disposition']).toMatch(/^attachment; filename="/);
    expect(legacy.headers['x-content-type-options']).toBe('nosniff');
    expect(legacy.headers['cache-control']).toBe('private, no-store');
    expect(legacy.headers['content-security-policy']).toBeUndefined();
    expect(bodyOf(legacy).toString('utf8')).toBe(pdf);
    const attachment = await binary(
      `/api/v1/files/${files.pdf.id}/content?disposition=attachment`,
    ).expect(200);
    expect(attachment.headers['content-type']).toBe('application/octet-stream');

    await agent.get(`/api/v1/files/${files.pdf.id}/content?disposition=preview`).expect(400);
  });

  it('writes strict transactional audit metadata without data URLs', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const folder = (await createFolder(agent, owner, 'Audit').expect(201)).body;
    const file = (
      await upload(agent, owner, 'secret.txt', 'secret-payload-123', {
        mimeType: 'text/plain',
        folderId: folder.id,
      }).expect(201)
    ).body;

    await patchFile(agent, owner, file.id, { name: 'renamed.txt', favorite: true }).expect(200);
    await agent.delete(`/api/v1/files/${file.id}`).set('x-csrf-token', owner.csrf).expect(200);
    await agent.delete(`/api/v1/files/${file.id}`).set('x-csrf-token', owner.csrf).expect(200);
    await agent.post(`/api/v1/files/${file.id}/restore`).set('x-csrf-token', owner.csrf).expect(200);
    await agent.post(`/api/v1/files/${file.id}/restore`).set('x-csrf-token', owner.csrf).expect(200);
    await agent.delete(`/api/v1/files/${file.id}`).set('x-csrf-token', owner.csrf).expect(200);
    await agent
      .delete(`/api/v1/files/${file.id}`)
      .query({ purge: 'true' })
      .set('x-csrf-token', owner.csrf)
      .expect(200);

    const second = (await upload(agent, owner, 'second.txt', 'payload-2').expect(201)).body;
    await agent.delete(`/api/v1/files/${second.id}`).set('x-csrf-token', owner.csrf).expect(200);
    const emptied = await agent
      .post('/api/v1/files/trash/empty')
      .set('x-csrf-token', owner.csrf)
      .expect(200);
    expect(emptied.body).toEqual({ purgedCount: 1, freedBytes: 'payload-2'.length });

    await agent
      .patch(`/api/v1/file-folders/${folder.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Audit 2' })
      .expect(200);
    await agent
      .delete(`/api/v1/file-folders/${folder.id}`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);

    const actions = [
      'file.created',
      'file.updated',
      'file.trashed',
      'file.restored',
      'file.purged',
      'file.trash_emptied',
      'folder.created',
      'folder.updated',
      'folder.deleted',
    ];
    const entries = await db
      .select({
        action: auditLog.action,
        entityType: auditLog.entityType,
        before: auditLog.before,
        after: auditLog.after,
      })
      .from(auditLog)
      .where(inArray(auditLog.action, actions));
    const counts = new Map<string, number>();
    for (const entry of entries) counts.set(entry.action, (counts.get(entry.action) ?? 0) + 1);

    expect(counts.get('file.created')).toBe(2);
    expect(counts.get('file.updated')).toBe(1);
    expect(counts.get('file.trashed')).toBe(3);
    expect(counts.get('file.restored')).toBe(1);
    expect(counts.get('file.purged')).toBe(1);
    expect(counts.get('file.trash_emptied')).toBe(1);
    expect(counts.get('folder.created')).toBe(1);
    expect(counts.get('folder.updated')).toBe(1);
    expect(counts.get('folder.deleted')).toBe(1);

    const created = entries.find((entry) => entry.action === 'file.created');
    expect(created?.after).toMatchObject({
      name: 'secret.txt',
      mimeType: 'text/plain',
      sizeBytes: 'secret-payload-123'.length,
      folderId: folder.id,
      favorite: false,
      deletedAt: null,
      sourceKind: 'upload',
      sourceId: null,
    });
    expect(Object.keys(created?.after as Record<string, unknown>)).not.toContain('dataUrl');
    expect(JSON.stringify(created?.after)).not.toContain('data:');
    expect(JSON.stringify(created?.after)).not.toContain(
      Buffer.from('secret-payload-123').toString('base64'),
    );
    const emptiedEntry = entries.find((entry) => entry.action === 'file.trash_emptied');
    expect(emptiedEntry?.after).toMatchObject({ count: 1, bytes: 'payload-2'.length });
    const folderDeleted = entries.find((entry) => entry.action === 'folder.deleted');
    expect(folderDeleted?.entityType).toBe('file_folder');
    expect(folderDeleted?.before).toMatchObject({ name: 'Audit 2', parentId: null });
  });
});
