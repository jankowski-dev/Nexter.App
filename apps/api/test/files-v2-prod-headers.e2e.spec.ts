import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq, sql } from 'drizzle-orm';
import { generateSync } from 'otplib';
import request from 'supertest';
import { users, type Database } from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CryptoService } from '../src/modules/auth/crypto.service';
import {
  binaryGet,
  bodyOf,
  canRun,
  createFolder,
  csrfFrom,
  setupFilesV2App,
  setupOwner,
  truncateFilesV2,
  upload,
} from './helpers/files-v2';

const password = 'correct horse battery staple';

describe.runIf(canRun)('Files V2 production headers, auth/CSRF and owner scope e2e', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof setupFilesV2App> extends Promise<infer T>
    ? T extends { pool: infer P }
      ? P
      : never
    : never;

  beforeAll(async () => {
    const context = await setupFilesV2App({ productionHooks: true });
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

  it('serves content with production headers (helmet + response hooks)', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const name = 'Отчёт 2026.pdf';
    const pdf = '%PDF-1.4 inline';
    const file = (
      await upload(agent, owner, name, pdf, { mimeType: 'application/pdf' }).expect(201)
    ).body;

    const inline = await binaryGet(
      agent,
      `/api/v1/files/${file.id}/content?disposition=inline`,
    ).expect(200);
    expect(inline.headers['content-type']).toBe('application/pdf');
    const inlineDisposition = String(inline.headers['content-disposition']);
    expect(inlineDisposition).toMatch(/^inline; filename="[\x20-\x7E]+"; filename\*=UTF-8''/);
    expect(decodeURIComponent(inlineDisposition.split("filename*=UTF-8''")[1] ?? '')).toBe(name);
    expect(inline.headers['cache-control']).toBe('private, no-store');
    expect(inline.headers['x-content-type-options']).toBe('nosniff');
    expect(inline.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
    expect(inline.headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(bodyOf(inline).toString('utf8')).toBe(pdf);

    const attachment = await binaryGet(agent, `/api/v1/files/${file.id}/content`).expect(200);
    expect(attachment.headers['content-type']).toBe('application/octet-stream');
    const attachmentDisposition = String(attachment.headers['content-disposition']);
    expect(attachmentDisposition).toMatch(
      /^attachment; filename="[\x20-\x7E]+"; filename\*=UTF-8''/,
    );
    expect(decodeURIComponent(attachmentDisposition.split("filename*=UTF-8''")[1] ?? '')).toBe(
      name,
    );
    expect(attachment.headers['cache-control']).toBe('private, no-store');
    expect(attachment.headers['x-content-type-options']).toBe('nosniff');
    const appCsp = String(attachment.headers['content-security-policy'] ?? '');
    expect(appCsp).toContain("default-src 'self'");
    expect(appCsp).not.toBe("default-src 'none'; sandbox");
    expect(attachment.headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(bodyOf(attachment).toString('utf8')).toBe(pdf);

    const list = await agent.get('/api/v1/files').expect(200);
    expect(list.headers['cache-control']).toBe('no-store');
  });

  it('requires authentication (401) and CSRF (403) on Files V2 endpoints', async () => {
    const anonymous = request(app.getHttpServer());
    const unknownId = '00000000-0000-4000-8000-000000000000';
    const expect401 = async (req: request.Test) => {
      const response = await req.expect(401);
      expect(response.body.error.code).toBe('AUTH_REQUIRED');
    };

    await expect401(anonymous.get('/api/v1/files'));
    await expect401(anonymous.get('/api/v1/files/stats'));
    await expect401(anonymous.get(`/api/v1/files/${unknownId}/content`));
    await expect401(anonymous.get('/api/v1/file-folders'));
    await expect401(anonymous.post('/api/v1/files').send({}));
    await expect401(anonymous.patch(`/api/v1/files/${unknownId}`).send({ favorite: true }));
    await expect401(anonymous.delete(`/api/v1/files/${unknownId}`));
    await expect401(anonymous.post(`/api/v1/files/${unknownId}/restore`));
    await expect401(anonymous.post('/api/v1/files/trash/empty'));
    await expect401(anonymous.post('/api/v1/file-folders').send({ name: 'X' }));
    await expect401(anonymous.patch(`/api/v1/file-folders/${unknownId}`).send({ favorite: true }));
    await expect401(anonymous.delete(`/api/v1/file-folders/${unknownId}`));

    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const folder = (await createFolder(agent, owner, 'F').expect(201)).body;
    const file = (await upload(agent, owner, 'f.txt', 'hello', { folderId: folder.id }).expect(201))
      .body;

    const expectCsrf = async (req: request.Test) => {
      const response = await req.expect(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
      expect(response.body.error.details).toMatchObject({ reason: 'CSRF_MISSING' });
    };
    await expectCsrf(
      agent.post('/api/v1/files').send({
        name: 'x.txt',
        mimeType: 'text/plain',
        dataUrl: 'data:text/plain;base64,eA==',
      }),
    );
    await expectCsrf(agent.patch(`/api/v1/files/${file.id}`).send({ favorite: true }));
    await expectCsrf(agent.delete(`/api/v1/files/${file.id}`));
    await expectCsrf(agent.post(`/api/v1/files/${file.id}/restore`));
    await expectCsrf(agent.post('/api/v1/files/trash/empty'));
    await expectCsrf(agent.post('/api/v1/file-folders').send({ name: 'X' }));
    await expectCsrf(agent.patch(`/api/v1/file-folders/${folder.id}`).send({ favorite: true }));
    await expectCsrf(agent.delete(`/api/v1/file-folders/${folder.id}`));

    const mismatch = await agent
      .patch(`/api/v1/files/${file.id}`)
      .set('x-csrf-token', 'wrong-token')
      .send({ favorite: true })
      .expect(403);
    expect(mismatch.body.error.details).toMatchObject({ reason: 'CSRF_MISMATCH' });

    const folders = await agent.get('/api/v1/file-folders').expect(200);
    expect(folders.body.data).toHaveLength(1);
    const files = await agent.get('/api/v1/files').expect(200);
    expect(files.body.data.map((item: { id: string }) => item.id)).toContain(file.id);
  });

  it('isolates files and folders from a second owner (cross-owner 404)', async () => {
    const ownerAgent = request.agent(app.getHttpServer());
    const owner = await setupOwner(ownerAgent);
    const folder = (await createFolder(ownerAgent, owner, 'OwnerF').expect(201)).body;
    const file = (
      await upload(ownerAgent, owner, 'owner.txt', 'secret', { folderId: folder.id }).expect(201)
    ).body;

    // The users table has a singleton guard; drop it for this test only so a
    // genuine second owner can authenticate and attempt cross-owner access.
    await db.execute(sql`drop index if exists users_singleton_unique`);
    const crypto = app.get(CryptoService);
    const passwordHash = await crypto.hashPassword(password);
    const [second] = await db
      .insert(users)
      .values({ email: `files-second-${Date.now()}@example.com`, passwordHash })
      .returning({ id: users.id, email: users.email });
    if (!second) throw new Error('second owner insert returned no row');

    try {
      const secondAgent = request.agent(app.getHttpServer());
      const login = await secondAgent
        .post('/api/v1/auth/login')
        .send({ email: second.email, password })
        .expect(200);
      const totpSetup = await secondAgent
        .post('/api/v1/auth/2fa/setup')
        .set('x-csrf-token', csrfFrom(login))
        .expect(200);
      const enabled = await secondAgent
        .post('/api/v1/auth/2fa/enable')
        .set('x-csrf-token', csrfFrom(login))
        .send({ code: generateSync({ secret: totpSetup.body.secret as string }) })
        .expect(200);
      const csrf = csrfFrom(enabled);

      expect((await secondAgent.get('/api/v1/files').expect(200)).body.data).toEqual([]);
      expect((await secondAgent.get('/api/v1/file-folders').expect(200)).body.data).toEqual([]);

      const foreignContent = await secondAgent.get(`/api/v1/files/${file.id}/content`).expect(404);
      expect(foreignContent.body.error.code).toBe('NOT_FOUND');
      const foreignPatch = await secondAgent
        .patch(`/api/v1/files/${file.id}`)
        .set('x-csrf-token', csrf)
        .send({ favorite: true })
        .expect(404);
      expect(foreignPatch.body.error.code).toBe('NOT_FOUND');
      await secondAgent.delete(`/api/v1/files/${file.id}`).set('x-csrf-token', csrf).expect(404);
      await secondAgent
        .post(`/api/v1/files/${file.id}/restore`)
        .set('x-csrf-token', csrf)
        .expect(404);
      await secondAgent
        .delete(`/api/v1/files/${file.id}?purge=true`)
        .set('x-csrf-token', csrf)
        .expect(404);
      const foreignFolder = await secondAgent
        .patch(`/api/v1/file-folders/${folder.id}`)
        .set('x-csrf-token', csrf)
        .send({ favorite: true })
        .expect(404);
      expect(foreignFolder.body.error.code).toBe('FOLDER_NOT_FOUND');
      await secondAgent
        .delete(`/api/v1/file-folders/${folder.id}`)
        .set('x-csrf-token', csrf)
        .expect(404);
      await secondAgent.get('/api/v1/files').query({ folderId: folder.id }).expect(404);
      await secondAgent.get('/api/v1/files/stats').query({ folderId: folder.id }).expect(404);
      const foreignUpload = await upload(secondAgent, { csrf }, 'foreign', 'x', {
        folderId: folder.id,
      }).expect(404);
      expect(foreignUpload.body.error.code).toBe('FOLDER_NOT_FOUND');

      const ownerFiles = await ownerAgent.get('/api/v1/files').expect(200);
      expect(ownerFiles.body.data.map((item: { id: string }) => item.id)).toContain(file.id);
      const ownerFolders = await ownerAgent.get('/api/v1/file-folders').expect(200);
      expect(ownerFolders.body.data.map((item: { id: string }) => item.id)).toContain(folder.id);
    } finally {
      // Deleting the temporary second owner updates audit_log.user_id through
      // ON DELETE SET NULL; pause the append-only trigger for cleanup only.
      await db.execute(sql`alter table audit_log disable trigger audit_log_no_mutation`);
      try {
        await db.delete(users).where(eq(users.id, second.id));
      } finally {
        await db.execute(sql`alter table audit_log enable trigger audit_log_no_mutation`);
        await db.execute(
          sql`create unique index if not exists users_singleton_unique on users ((true))`,
        );
      }
    }
  });
});
