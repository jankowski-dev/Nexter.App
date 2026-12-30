import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { inArray } from 'drizzle-orm';
import request from 'supertest';
import { auditLog, type Database } from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  FILE_MAX_BYTES,
  binaryGet,
  bodyOf,
  canRun,
  createFolder,
  expectedQuota,
  patchFile,
  setupFilesV2App,
  setupOwner,
  smallQuota,
  truncateFilesV2,
  upload,
} from './helpers/files-v2';

describe.runIf(canRun)('Files V2 storage, inline and audit e2e', () => {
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

  it.skipIf(!smallQuota)(
    'serializes concurrent uploads under the quota advisory lock',
    async () => {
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
    },
  );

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
      pdf: (
        await upload(agent, owner, 'Отчёт.pdf', pdf, { mimeType: 'application/pdf' }).expect(201)
      ).body,
      png: (
        await upload(agent, owner, 'pic.png', 'png-bytes', { mimeType: 'image/png' }).expect(201)
      ).body,
      txt: (await upload(agent, owner, 'notes.txt', 'hello inline').expect(201)).body,
      json: (
        await upload(agent, owner, 'data.json', '{"ok":true}', {
          mimeType: 'application/json',
        }).expect(201)
      ).body,
      mp3: (
        await upload(agent, owner, 'voice.mp3', 'mp3-bytes', { mimeType: 'audio/mpeg' }).expect(201)
      ).body,
      mp4: (
        await upload(agent, owner, 'clip.mp4', 'mp4-bytes', { mimeType: 'video/mp4' }).expect(201)
      ).body,
      csv: (
        await upload(agent, owner, 'table.csv', 'a,b\n1,2', { mimeType: 'text/csv' }).expect(201)
      ).body,
    };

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
      const response = await binaryGet(
        agent,
        `/api/v1/files/${id}/content?disposition=inline`,
      ).expect(200);
      expect(response.headers['content-type']).toBe(mime);
      expect(response.headers['content-disposition']).toMatch(/^inline; filename="/);
      expect(response.headers['content-disposition']).toContain("filename*=UTF-8''");
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['cache-control']).toBe('private, no-store');
      expect(response.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
      expect(response.headers['cross-origin-resource-policy']).toBe('same-origin');
      expect(bodyOf(response).toString('utf8')).toBe(expected);
    }

    const forbiddenIds: string[] = [];
    const addForbidden = async (name: string, content: string, mime: string) => {
      const created = (await upload(agent, owner, name, content, { mimeType: mime }).expect(201))
        .body;
      forbiddenIds.push(created.id);
    };
    await addForbidden('page.html', '<script>alert(1)</script>', 'text/html');
    await addForbidden('icon.svg', '<svg></svg>', 'image/svg+xml');
    await addForbidden('doc.xml', '<x/>', 'application/xml');
    await addForbidden('app.js', 'alert(1)', 'application/javascript');
    await addForbidden('style.css', 'body{}', 'text/css');
    await addForbidden('mismatch.pdf', 'plain', 'text/plain');
    for (const id of forbiddenIds) {
      const blocked = await agent.get(`/api/v1/files/${id}/content?disposition=inline`).expect(415);
      expect(blocked.body.error.code).toBe('FILE_INLINE_FORBIDDEN');
    }

    const legacy = await binaryGet(agent, `/api/v1/files/${files.pdf.id}/content`).expect(200);
    expect(legacy.headers['content-type']).toBe('application/octet-stream');
    expect(legacy.headers['content-disposition']).toMatch(/^attachment; filename="/);
    expect(legacy.headers['x-content-type-options']).toBe('nosniff');
    expect(legacy.headers['cache-control']).toBe('private, no-store');
    expect(legacy.headers['content-security-policy']).toBeUndefined();
    expect(bodyOf(legacy).toString('utf8')).toBe(pdf);
    const attachment = await binaryGet(
      agent,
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
    await agent
      .post(`/api/v1/files/${file.id}/restore`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);
    await agent
      .post(`/api/v1/files/${file.id}/restore`)
      .set('x-csrf-token', owner.csrf)
      .expect(200);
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
