import { describe, expect, it } from 'vitest';
import {
  booleanQuerySchema,
  fileContentQuerySchema,
  fileCreateRequestSchema,
  fileDeleteQuerySchema,
  fileListQuerySchema,
  fileQuotaExceededDetailsSchema,
  fileSchema,
  fileStatsQuerySchema,
  fileStatsSchema,
  fileTrashEmptyResponseSchema,
  fileUpdateRequestSchema,
} from './files';
import {
  FILE_FOLDER_MAX_DEPTH,
  FILE_FOLDER_NAME_MAX,
  fileFolderCreateRequestSchema,
  fileFolderDeleteResponseSchema,
  fileFolderSchema,
  fileFoldersResponseSchema,
  fileFolderUpdateRequestSchema,
} from './folders';

const baseFile = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'hello.txt',
  mimeType: 'text/plain',
  sizeBytes: 5,
  sourceKind: 'upload',
  sourceId: null,
  createdAt: '2026-12-30T10:00:00.000Z',
  updatedAt: '2026-12-30T10:00:00.000Z',
};

describe('Files V2 contracts', () => {
  it('defaults new file fields for old API responses', () => {
    const parsed = fileSchema.parse(baseFile);
    expect(parsed.folderId).toBeNull();
    expect(parsed.favorite).toBe(false);
    expect(parsed.deletedAt).toBeNull();

    const withNew = fileSchema.parse({
      ...baseFile,
      folderId: '22222222-2222-4222-8222-222222222222',
      favorite: true,
      deletedAt: '2026-12-30T11:00:00.000Z',
    });
    expect(withNew.folderId).toBe('22222222-2222-4222-8222-222222222222');
    expect(withNew.favorite).toBe(true);
    expect(withNew.deletedAt).toBe('2026-12-30T11:00:00.000Z');
  });

  it('parses strict boolean query values', () => {
    expect(booleanQuerySchema.parse('true')).toBe(true);
    expect(booleanQuerySchema.parse('false')).toBe(false);
    expect(booleanQuerySchema.safeParse('1').success).toBe(false);
    expect(booleanQuerySchema.safeParse(true).success).toBe(false);
  });

  it('keeps previous list defaults and supports new filters and sorting', () => {
    expect(fileListQuerySchema.parse({})).toEqual({
      sort: 'updated',
      direction: 'desc',
      limit: 200,
    });
    expect(fileListQuerySchema.parse({ favorite: 'false' }).favorite).toBe(false);
    expect(fileListQuerySchema.parse({ favorite: 'true' }).favorite).toBe(true);
    expect(fileListQuerySchema.parse({ trashed: 'true' }).trashed).toBe(true);
    expect(fileListQuerySchema.parse({ folderId: 'root' }).folderId).toBe('root');
    expect(fileListQuerySchema.parse({ sort: 'name', direction: 'asc' })).toMatchObject({
      sort: 'name',
      direction: 'asc',
    });
    expect(fileListQuerySchema.parse({ sort: 'size' }).sort).toBe('size');
    expect(fileListQuerySchema.parse({ sort: 'type' }).sort).toBe('type');
    expect(fileListQuerySchema.parse({ group: 'media' }).group).toBe('media');
    expect(fileListQuerySchema.parse({ folderId: '22222222-2222-4222-8222-222222222222' }).folderId).toBe(
      '22222222-2222-4222-8222-222222222222',
    );
    expect(fileListQuerySchema.safeParse({ folderId: 'not-uuid' }).success).toBe(false);
    expect(fileListQuerySchema.safeParse({ limit: 201 }).success).toBe(false);
  });

  it('accepts an optional folderId on create', () => {
    const base = {
      name: 'a.txt',
      mimeType: 'text/plain',
      dataUrl: 'data:text/plain;base64,aGVsbG8=',
    };
    expect(fileCreateRequestSchema.parse(base).folderId).toBeUndefined();
    expect(fileCreateRequestSchema.parse({ ...base, folderId: null }).folderId).toBeNull();
    expect(
      fileCreateRequestSchema.parse({
        ...base,
        folderId: '22222222-2222-4222-8222-222222222222',
      }).folderId,
    ).toBe('22222222-2222-4222-8222-222222222222');
  });

  it('requires at least one field for a file update', () => {
    expect(fileUpdateRequestSchema.safeParse({}).success).toBe(false);
    expect(fileUpdateRequestSchema.parse({ favorite: true })).toEqual({ favorite: true });
    expect(fileUpdateRequestSchema.parse({ name: ' renamed.txt ' })).toEqual({
      name: 'renamed.txt',
    });
    expect(fileUpdateRequestSchema.parse({ folderId: null })).toEqual({ folderId: null });
    expect(
      fileUpdateRequestSchema.parse({
        folderId: '22222222-2222-4222-8222-222222222222',
      }).folderId,
    ).toBe('22222222-2222-4222-8222-222222222222');
    expect(fileUpdateRequestSchema.safeParse({ name: '' }).success).toBe(false);
    expect(fileUpdateRequestSchema.safeParse({ favorite: 'yes' }).success).toBe(false);
  });

  it('parses delete, content and stats query schemas', () => {
    expect(fileDeleteQuerySchema.parse({})).toEqual({});
    expect(fileDeleteQuerySchema.parse({ purge: 'true' }).purge).toBe(true);
    expect(fileContentQuerySchema.parse({})).toEqual({ disposition: 'attachment' });
    expect(fileContentQuerySchema.parse({ disposition: 'inline' })).toEqual({
      disposition: 'inline',
    });
    expect(fileContentQuerySchema.safeParse({ disposition: 'preview' }).success).toBe(false);
    expect(fileStatsQuerySchema.parse({})).toEqual({});
    expect(fileStatsQuerySchema.parse({ folderId: 'root' })).toEqual({ folderId: 'root' });
  });

  it('validates stats, trash-empty and quota details schemas', () => {
    const group = { count: 1, bytes: 100 };
    const stats = {
      filesCount: 3,
      foldersCount: 2,
      favoritesCount: 1,
      trashCount: 1,
      totalBytes: 4096,
      quotaBytes: 536870912,
      byGroup: {
        documents: group,
        images: group,
        media: group,
        archives: group,
        other: group,
      },
      folderObjectsCount: 4,
    };
    expect(fileStatsSchema.parse(stats)).toEqual(stats);
    expect(
      fileStatsSchema.safeParse({ ...stats, quotaBytes: 0 }).success,
    ).toBe(false);
    expect(
      fileStatsSchema.safeParse({
        ...stats,
        byGroup: { ...stats.byGroup, media: undefined },
      }).success,
    ).toBe(false);
    expect(fileTrashEmptyResponseSchema.parse({ purgedCount: 2, freedBytes: 123 })).toEqual({
      purgedCount: 2,
      freedBytes: 123,
    });
    expect(
      fileQuotaExceededDetailsSchema.parse({
        usedBytes: 536870900,
        quotaBytes: 536870912,
        fileBytes: 20,
      }),
    ).toEqual({ usedBytes: 536870900, quotaBytes: 536870912, fileBytes: 20 });
  });

  it('validates folder schemas and request refinements', () => {
    expect(FILE_FOLDER_NAME_MAX).toBe(120);
    expect(FILE_FOLDER_MAX_DEPTH).toBe(10);

    const folder = {
      id: '33333333-3333-4333-8333-333333333333',
      name: 'Отчёты',
      parentId: null,
      favorite: false,
      createdAt: '2026-12-30T10:00:00.000Z',
      updatedAt: '2026-12-30T10:00:00.000Z',
    };
    expect(fileFolderSchema.parse(folder)).toEqual(folder);
    expect(fileFoldersResponseSchema.parse({ data: [folder] }).data).toHaveLength(1);
    expect(fileFolderCreateRequestSchema.parse({ name: '  Отчёты  ' })).toEqual({
      name: 'Отчёты',
    });
    expect(
      fileFolderCreateRequestSchema.safeParse({ name: 'x'.repeat(121) }).success,
    ).toBe(false);
    expect(fileFolderCreateRequestSchema.safeParse({ name: '' }).success).toBe(false);
    expect(fileFolderUpdateRequestSchema.safeParse({}).success).toBe(false);
    expect(fileFolderUpdateRequestSchema.parse({ favorite: true })).toEqual({ favorite: true });
    expect(fileFolderUpdateRequestSchema.parse({ parentId: null })).toEqual({ parentId: null });
    expect(fileFolderDeleteResponseSchema.parse({ movedFiles: 2, movedFolders: 1 })).toEqual({
      movedFiles: 2,
      movedFolders: 1,
    });
  });
});
