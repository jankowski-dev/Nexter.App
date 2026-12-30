import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { Database, FileFolderRecord } from '@nexter/db';
import type { AuditService } from '../../shared/audit/audit.service';
import { FilesFoldersService } from './files-folders.service';

function folderRow(overrides: Partial<FileFolderRecord> = {}): FileFolderRecord {
  const now = new Date('2026-12-30T10:00:00.000Z');
  return {
    id: 'f0000000-0000-4000-8000-000000000001',
    userId: 'u0000000-0000-4000-8000-000000000001',
    name: 'Папка',
    parentId: null,
    favorite: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeChain(result: unknown) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.from = self;
  chain.where = self;
  chain.orderBy = self;
  chain.limit = self;
  chain.returning = self;
  chain.values = vi.fn(self);
  chain.set = vi.fn(self);
  chain.then = (
    onFulfilled: (value: unknown) => unknown,
    onRejected: (reason: unknown) => unknown,
  ) => Promise.resolve(result).then(onFulfilled, onRejected);
  chain.catch = (onRejected: (reason: unknown) => unknown) =>
    Promise.resolve(result).catch(onRejected);
  return chain;
}

function createMocks(plan: { selects?: unknown[]; inserts?: unknown[]; updates?: unknown[] }) {
  const selects = [...(plan.selects ?? [])];
  const inserts = [...(plan.inserts ?? [])];
  const updates = [...(plan.updates ?? [])];
  const insertedValues: unknown[] = [];
  const updatedValues: unknown[] = [];
  const deleteWhere = vi.fn();

  const tx = {
    select: vi.fn(() => makeChain(selects.shift() ?? [])),
    insert: vi.fn(() => {
      const chain = makeChain(inserts.shift() ?? []);
      const values = chain.values as ReturnType<typeof vi.fn>;
      values.mockImplementation((value: unknown) => {
        insertedValues.push(value);
        return chain;
      });
      return chain;
    }),
    update: vi.fn(() => {
      const chain = makeChain(updates.shift() ?? []);
      const set = chain.set as ReturnType<typeof vi.fn>;
      set.mockImplementation((value: unknown) => {
        updatedValues.push(value);
        return chain;
      });
      return chain;
    }),
    delete: vi.fn(() => {
      const chain = makeChain(undefined);
      chain.where = deleteWhere;
      return chain;
    }),
  };

  const db = {
    transaction: vi.fn(async (callback: (executor: typeof tx) => Promise<unknown>) => callback(tx)),
  } as unknown as Database;
  const audit = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;

  return { db, audit, tx, insertedValues, updatedValues, deleteWhere };
}

const meta = { ip: '127.0.0.1', userAgent: 'vitest' };
const ownerId = 'u0000000-0000-4000-8000-000000000001';

describe('FilesFoldersService unit', () => {
  it('creates a root folder with a strict transactional audit entry', async () => {
    const row = folderRow({ name: 'Документы' });
    const mocks = createMocks({ selects: [[]], inserts: [[row]] });
    const service = new FilesFoldersService(mocks.db, mocks.audit);

    const created = await service.create(ownerId, { name: '  Документы  ' }, meta);

    expect(created).toMatchObject({
      id: row.id,
      name: 'Документы',
      parentId: null,
      favorite: false,
    });
    expect(mocks.insertedValues[0]).toMatchObject({
      userId: ownerId,
      name: 'Документы',
      parentId: null,
      favorite: false,
    });
    expect(mocks.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: ownerId,
        action: 'folder.created',
        entityType: 'file_folder',
        entityId: row.id,
        after: expect.objectContaining({ name: 'Документы' }),
      }),
      { executor: mocks.tx, strict: true },
    );
  });

  it('creates a nested folder when the parent belongs to the owner', async () => {
    const parent = folderRow({ id: 'f0000000-0000-4000-8000-000000000002', name: 'Родитель' });
    const child = folderRow({
      id: 'f0000000-0000-4000-8000-000000000003',
      name: 'Ребёнок',
      parentId: parent.id,
    });
    const mocks = createMocks({ selects: [[parent]], inserts: [[child]] });
    const service = new FilesFoldersService(mocks.db, mocks.audit);

    const created = await service.create(ownerId, { name: 'Ребёнок', parentId: parent.id }, meta);
    expect(created.parentId).toBe(parent.id);
  });

  it('rejects duplicate folder names case-insensitively, missing parents and depth 11', async () => {
    const existing = folderRow({ name: 'Документы' });
    const duplicate = createMocks({ selects: [[existing]] });
    await expect(
      new FilesFoldersService(duplicate.db, duplicate.audit).create(
        ownerId,
        { name: 'документы' },
        meta,
      ),
    ).rejects.toMatchObject({ response: { code: 'FOLDER_NAME_TAKEN' } });
    expect(duplicate.insertedValues).toHaveLength(0);

    const missing = createMocks({ selects: [[]] });
    await expect(
      new FilesFoldersService(missing.db, missing.audit).create(
        ownerId,
        { name: 'X', parentId: '00000000-0000-4000-8000-000000000000' },
        meta,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    const chain: FileFolderRecord[] = [];
    let parentId: string | null = null;
    for (let depth = 1; depth <= 10; depth += 1) {
      const row = folderRow({
        id: `f0000000-0000-4000-8000-${String(depth).padStart(12, '0')}`,
        name: `L${depth}`,
        parentId,
      });
      chain.push(row);
      parentId = row.id;
    }
    const tooDeep = createMocks({ selects: [chain] });
    await expect(
      new FilesFoldersService(tooDeep.db, tooDeep.audit).create(
        ownerId,
        { name: 'L11', parentId },
        meta,
      ),
    ).rejects.toMatchObject({ response: { code: 'FOLDER_DEPTH_EXCEEDED' } });

    const invalid = createMocks({});
    await expect(
      new FilesFoldersService(invalid.db, invalid.audit).create(ownerId, { name: 'a/b' }, meta),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updates favorite/name and rejects self or descendant moves', async () => {
    const row = folderRow();
    const favoriteMock = createMocks({
      selects: [[row]],
      updates: [[{ ...row, favorite: true }]],
    });
    const updated = await new FilesFoldersService(favoriteMock.db, favoriteMock.audit).update(
      ownerId,
      row.id,
      { favorite: true },
      meta,
    );
    expect(updated.favorite).toBe(true);
    expect(favoriteMock.updatedValues[0]).toMatchObject({ favorite: true });
    expect(favoriteMock.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'folder.updated' }),
      { executor: favoriteMock.tx, strict: true },
    );

    const root = folderRow({ name: 'Root' });
    const child = folderRow({
      id: 'f0000000-0000-4000-8000-000000000009',
      name: 'Child',
      parentId: root.id,
    });
    const cycleMock = createMocks({ selects: [[root, child]] });
    await expect(
      new FilesFoldersService(cycleMock.db, cycleMock.audit).update(
        ownerId,
        root.id,
        { parentId: root.id },
        meta,
      ),
    ).rejects.toMatchObject({ response: { code: 'FOLDER_CYCLE' } });
    const descendantCycle = createMocks({ selects: [[root, child]] });
    await expect(
      new FilesFoldersService(descendantCycle.db, descendantCycle.audit).update(
        ownerId,
        root.id,
        { parentId: child.id },
        meta,
      ),
    ).rejects.toMatchObject({ response: { code: 'FOLDER_CYCLE' } });

    const siblingA = folderRow({ name: 'A' });
    const siblingB = folderRow({
      id: 'f0000000-0000-4000-8000-00000000000a',
      name: 'B',
    });
    const duplicateRename = createMocks({ selects: [[siblingA, siblingB]] });
    await expect(
      new FilesFoldersService(duplicateRename.db, duplicateRename.audit).update(
        ownerId,
        siblingB.id,
        { name: 'a' },
        meta,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    const missing = createMocks({ selects: [[]] });
    await expect(
      new FilesFoldersService(missing.db, missing.audit).update(
        ownerId,
        row.id,
        { favorite: true },
        meta,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('deletes a folder, reports moved children and writes a strict audit entry', async () => {
    const row = folderRow({ name: 'Del' });
    const mocks = createMocks({
      selects: [[row], [{ count: '2' }], [{ count: '1' }]],
    });
    const result = await new FilesFoldersService(mocks.db, mocks.audit).remove(
      ownerId,
      row.id,
      meta,
    );

    expect(result).toEqual({ movedFiles: 2, movedFolders: 1 });
    expect(mocks.deleteWhere).toHaveBeenCalledTimes(1);
    expect(mocks.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'folder.deleted',
        entityType: 'file_folder',
        entityId: row.id,
        before: expect.objectContaining({ name: 'Del' }),
        after: { movedFiles: 2, movedFolders: 1 },
      }),
      { executor: mocks.tx, strict: true },
    );

    const missing = createMocks({ selects: [[]] });
    await expect(
      new FilesFoldersService(missing.db, missing.audit).remove(ownerId, row.id, meta),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('maps unique index violations to FOLDER_NAME_TAKEN', async () => {
    const error = Object.assign(new Error('duplicate'), { code: '23505' });
    const mocks = createMocks({ selects: [[]] });
    mocks.tx.insert = vi.fn(() => ({
      values: vi.fn(() => ({
        returning: vi.fn(() => Promise.reject(error)),
      })),
    })) as unknown as typeof mocks.tx.insert;
    const service = new FilesFoldersService(mocks.db, mocks.audit);

    await expect(service.create(ownerId, { name: 'Race' }, meta)).rejects.toMatchObject({
      response: { code: 'FOLDER_NAME_TAKEN' },
    });
  });
});
