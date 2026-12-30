import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { users, type Database } from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  bodyOf,
  canRun,
  createFolder,
  expectedQuota,
  patchFile,
  setupFilesV2App,
  setupOwner,
  truncateFilesV2,
  upload,
} from './helpers/files-v2';

describe.runIf(canRun)('Files V2 API e2e', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof setupFilesV2App> extends Promise<infer T>
    ? T extends { pool: infer P }
      ? P
      : never
    : never;

  beforeAll(async () => {
    const context = await setupFilesV2App();
    app = context.app;
    db = context.db;
    pool = context.pool;
  }, 30_000);

  beforeEach(async () => {
    await truncateFilesV2(db);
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
    const emptyName = await createFolder(agent, owner, '   ').expect(400);
    expect(emptyName.body.error.code).toBe('FOLDER_NAME_REQUIRED');
    const tooLong = await createFolder(agent, owner, 'x'.repeat(121)).expect(400);
    expect(tooLong.body.error.code).toBe('FOLDER_NAME_INVALID');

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
    await patchFile(agent, owner, '00000000-0000-4000-8000-000000000000', {
      favorite: true,
    }).expect(404);
    await agent
      .delete('/api/v1/files/00000000-0000-4000-8000-000000000000')
      .set('x-csrf-token', owner.csrf)
      .expect(404);
    await agent.get('/api/v1/files/00000000-0000-4000-8000-000000000000/content').expect(404);
  });

  it('retains NULLS NOT DISTINCT on the folder unique index in the database', async () => {
    const agent = request.agent(app.getHttpServer());
    await setupOwner(agent);

    const result = await db.execute(
      sql`select pg_get_indexdef('file_folders_unique_name'::regclass) as def,
                 indnullsnotdistinct
            from pg_index
           where indexrelid = 'file_folders_unique_name'::regclass`,
    );
    const index = result.rows[0] as { def: string; indnullsnotdistinct: boolean };
    expect(index.def).toContain('NULLS NOT DISTINCT');
    expect(index.def).toContain('lower(name)');
    expect(index.indnullsnotdistinct).toBe(true);

    const [owner] = await db.select({ id: users.id }).from(users).limit(1);
    if (!owner) throw new Error('owner not found');
    await db.execute(sql`insert into file_folders (user_id, name) values (${owner.id}, 'DbRoot')`);
    await expect(
      db.execute(sql`insert into file_folders (user_id, name) values (${owner.id}, 'dbroot')`),
    ).rejects.toThrow();
    const rows = await db.execute(sql`select count(*)::int as count from file_folders`);
    expect((rows.rows[0] as { count: number }).count).toBe(1);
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
    const fileDel = (
      await upload(agent, owner, 'in-del.txt', 'del', { folderId: del.id }).expect(201)
    ).body;
    const fileSub = (
      await upload(agent, owner, 'in-sub.txt', 'sub', { folderId: sub.id }).expect(201)
    ).body;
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

    const rootFiles = await agent.get('/api/v1/files').query({ folderId: 'root' }).expect(200);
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

    const first = (await upload(agent, owner, 'Отчёт.txt', 'one', { folderId: f1.id }).expect(201))
      .body;
    expect(first).toMatchObject({ folderId: f1.id, favorite: false, deletedAt: null });
    const second = (await upload(agent, owner, 'Отчёт.txt', 'two', { folderId: f1.id }).expect(201))
      .body;
    expect(second.name).toBe('Отчёт (2).txt');
    const rootFirst = (await upload(agent, owner, 'Отчёт.txt', 'root').expect(201)).body;
    expect(rootFirst.name).toBe('Отчёт.txt');
    const rootSecond = (await upload(agent, owner, 'Отчёт.txt', 'root2').expect(201)).body;
    expect(rootSecond.name).toBe('Отчёт (2).txt');

    await upload(agent, owner, '100%_a.txt', 'pct', { folderId: f1.id }).expect(201);
    await upload(agent, owner, '100XXa.txt', 'xx', { folderId: f1.id }).expect(201);

    const clip = (
      await upload(agent, owner, 'clip.mp4', 'video', { mimeType: 'video/mp4' }).expect(201)
    ).body;
    await upload(agent, owner, 'pic.png', 'png', { mimeType: 'image/png' }).expect(201);
    await upload(agent, owner, 'data.json', '{"a":1}', {
      mimeType: 'application/json',
    }).expect(201);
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

    const duplicateRename = await patchFile(agent, owner, second.id, { name: 'Отчёт.txt' }).expect(
      409,
    );
    expect(duplicateRename.body.error.code).toBe('FILE_NAME_TAKEN');
    const renamed = await patchFile(agent, owner, second.id, { name: 'Итог.txt' }).expect(200);
    expect(renamed.body.name).toBe('Итог.txt');
    const invalidRename = await patchFile(agent, owner, second.id, {
      name: 'bad/name.txt',
    }).expect(400);
    expect(invalidRename.body.error.code).toBe('FILE_NAME_INVALID');
    const emptyRename = await patchFile(agent, owner, second.id, { name: '' }).expect(400);
    expect(emptyRename.body.error.code).toBe('FILE_NAME_REQUIRED');
    const longRename = await patchFile(agent, owner, second.id, {
      name: `${'a'.repeat(256)}.txt`,
    }).expect(400);
    expect(longRename.body.error.code).toBe('FILE_NAME_INVALID');
    const longUpload = await upload(agent, owner, `${'a'.repeat(256)}.txt`, 'x').expect(400);
    expect(longUpload.body.error.code).toBe('FILE_NAME_INVALID');
    await patchFile(agent, owner, second.id, {}).expect(400);
    const missingFolder = await patchFile(agent, owner, second.id, {
      folderId: '00000000-0000-4000-8000-000000000000',
    }).expect(404);
    expect(missingFolder.body.error.code).toBe('FOLDER_NOT_FOUND');

    const moved = await patchFile(agent, owner, second.id, { folderId: f2.id }).expect(200);
    expect(moved.body.folderId).toBe(f2.id);
    await upload(agent, owner, 'dup.txt', 'f1', { folderId: f1.id }).expect(201);
    const f2Dup = (await upload(agent, owner, 'dup.txt', 'f2', { folderId: f2.id }).expect(201))
      .body;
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

    await agent.delete(`/api/v1/files/${a.id}`).set('x-csrf-token', owner.csrf).expect(200);
    await agent.delete(`/api/v1/files/${a.id}`).set('x-csrf-token', owner.csrf).expect(200);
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

  it('auto-suffixes restored files when an active file with the same name exists', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const folder = (await createFolder(agent, owner, 'F').expect(201)).body;

    const original = (
      await upload(agent, owner, 'Отчёт.txt', 'old', { folderId: folder.id }).expect(201)
    ).body;
    await agent.delete(`/api/v1/files/${original.id}`).set('x-csrf-token', owner.csrf).expect(200);
    const replacement = (
      await upload(agent, owner, 'Отчёт.txt', 'new', { folderId: folder.id }).expect(201)
    ).body;
    expect(replacement.name).toBe('Отчёт.txt');

    const restored = await agent
      .post(`/api/v1/files/${original.id}/restore`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);
    expect(restored.body).toMatchObject({
      id: original.id,
      name: 'Отчёт (2).txt',
      folderId: folder.id,
      deletedAt: null,
    });

    const listed = await agent.get('/api/v1/files').query({ folderId: folder.id }).expect(200);
    expect(listed.body.data.map((item: { name: string }) => item.name).sort()).toEqual([
      'Отчёт (2).txt',
      'Отчёт.txt',
    ]);
    const content = await agent.get(`/api/v1/files/${original.id}/content`).expect(200);
    expect(bodyOf(content).toString()).toBe('old');

    const again = await agent
      .post(`/api/v1/files/${original.id}/restore`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);
    expect(again.body.name).toBe('Отчёт (2).txt');
  });
});
