import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { and, eq, ilike, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import { fileFolders, files, type Database, type DbExecutor } from '@nexter/db';
import {
  FILE_GROUPS,
  fileGroupOfKind,
  type FileCreateRequest,
  type FileItem,
  type FileKind,
  type FileListQuery,
  type FilesResponse,
  type FileStats,
  type FileStatsGroup,
  type FileUpdateRequest,
  type FileTrashEmptyResponse,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { env } from '../../shared/config/env';
import { DB } from '../../shared/db/db.module';
import { resolveInlineContent } from './files-inline';
import { normalizeFileName, uniqueFileName } from './files-naming';
import {
  assertFilesQuota,
  decodeFileDataUrl,
  fileAuditMeta,
  toCount,
  toFile,
} from './files-records';
import { buildFileOrderBy, escapeIlike, groupSqlCondition, kindSql } from './files-sql';

export { assertFilesQuota, decodeFileDataUrl } from './files-records';

interface FileMeta {
  ip?: string;
  userAgent?: string;
}

export interface FilesContentResult {
  buffer: Buffer;
  name: string;
  mimeType: string;
  inlineMime: string | null;
}

@Injectable()
export class FilesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  private async assertFolderExists(
    executor: DbExecutor,
    userId: string,
    folderId: string,
  ): Promise<void> {
    const [folder] = await executor
      .select({ id: fileFolders.id })
      .from(fileFolders)
      .where(and(eq(fileFolders.id, folderId), eq(fileFolders.userId, userId)))
      .limit(1);

    if (!folder) {
      throw new NotFoundException({ code: 'FOLDER_NOT_FOUND', message: 'Папка не найдена' });
    }
  }

  private async activeFileNames(
    executor: DbExecutor,
    userId: string,
    folderId: string | null,
  ): Promise<string[]> {
    const rows = await executor
      .select({ name: files.name })
      .from(files)
      .where(
        and(
          eq(files.userId, userId),
          isNull(files.deletedAt),
          folderId === null ? isNull(files.folderId) : eq(files.folderId, folderId),
        ),
      );
    return rows.map((row) => row.name);
  }

  async list(userId: string, query: FileListQuery): Promise<FilesResponse> {
    const filters: SQL[] = [
      eq(files.userId, userId),
      query.trashed ? isNotNull(files.deletedAt) : isNull(files.deletedAt),
    ];

    if (query.folderId !== undefined) {
      if (query.folderId === 'root') {
        filters.push(isNull(files.folderId));
      } else {
        await this.assertFolderExists(this.db, userId, query.folderId);
        filters.push(eq(files.folderId, query.folderId));
      }
    }
    if (query.favorite !== undefined) {
      filters.push(eq(files.favorite, query.favorite));
    }
    if (query.group !== undefined) {
      filters.push(groupSqlCondition(query.group));
    }
    if (query.search) {
      filters.push(ilike(files.name, `%${escapeIlike(query.search)}%`));
    }

    const rows = await this.db
      .select()
      .from(files)
      .where(and(...filters))
      .orderBy(...buildFileOrderBy(query.sort, query.direction))
      .limit(query.limit);

    return { data: rows.map(toFile) };
  }

  async create(userId: string, input: FileCreateRequest, meta: FileMeta): Promise<FileItem> {
    const { buffer } = decodeFileDataUrl(input.dataUrl);
    const normalizedName = normalizeFileName(input.name, 255);
    if (!normalizedName.ok) {
      throw new BadRequestException({ code: normalizedName.code, message: normalizedName.message });
    }

    const folderId = input.folderId ?? null;
    const sourceId = input.sourceId?.trim().slice(0, 100) || null;
    const quotaBytes = env.FILES_QUOTA_BYTES;

    const row = await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`files_quota:${userId}`}))`);

      if (folderId !== null) {
        await this.assertFolderExists(tx, userId, folderId);
      }

      const [sumRow] = await tx
        .select({ total: sql<string>`coalesce(sum(${files.sizeBytes}), 0)` })
        .from(files)
        .where(eq(files.userId, userId));
      const usedBytes = toCount(sumRow?.total);

      assertFilesQuota({ usedBytes, fileBytes: buffer.length, quotaBytes });

      const takenNames = await this.activeFileNames(tx, userId, folderId);
      const name = uniqueFileName(normalizedName.name, takenNames, 255);

      const [created] = await tx
        .insert(files)
        .values({
          userId,
          name,
          mimeType: input.mimeType.trim().toLowerCase(),
          sizeBytes: buffer.length,
          dataUrl: input.dataUrl,
          sourceKind: input.sourceKind,
          sourceId,
          folderId,
        })
        .returning();

      if (!created) {
        throw new BadRequestException({
          code: 'FILE_CREATE_FAILED',
          message: 'Не удалось сохранить файл',
        });
      }

      await this.audit.log(
        {
          userId,
          action: 'file.created',
          entityType: 'file',
          entityId: created.id,
          after: fileAuditMeta(created),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return created;
    });

    return toFile(row);
  }

  async update(
    userId: string,
    id: string,
    input: FileUpdateRequest,
    meta: FileMeta,
  ): Promise<FileItem> {
    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(files)
        .where(and(eq(files.id, id), eq(files.userId, userId)))
        .limit(1);

      if (!row) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Файл не найден' });
      }
      if (row.deletedAt !== null) {
        throw new ConflictException({
          code: 'FILE_TRASHED',
          message: 'Файл находится в корзине — восстановите его для изменения',
        });
      }

      let nextName = row.name;
      if (input.name !== undefined) {
        const normalized = normalizeFileName(input.name, 255);
        if (!normalized.ok) {
          throw new BadRequestException({ code: normalized.code, message: normalized.message });
        }
        nextName = normalized.name;
      }

      const nextFolderId = input.folderId !== undefined ? input.folderId : row.folderId;
      if (nextFolderId !== null && nextFolderId !== row.folderId) {
        await this.assertFolderExists(tx, userId, nextFolderId);
      } else if (nextFolderId !== null && input.folderId !== undefined) {
        await this.assertFolderExists(tx, userId, nextFolderId);
      }

      const nameChanged = nextName.toLowerCase() !== row.name.toLowerCase();
      const folderChanged = nextFolderId !== row.folderId;
      if (nameChanged || folderChanged) {
        const takenNames = await this.activeFileNames(tx, userId, nextFolderId);
        const selfName = row.folderId === nextFolderId ? row.name.toLowerCase() : null;
        const duplicate = takenNames.some((candidate) => {
          const lower = candidate.toLowerCase();
          if (selfName !== null && lower === selfName) return false;
          return lower === nextName.toLowerCase();
        });
        if (duplicate) {
          throw new ConflictException({
            code: 'FILE_NAME_TAKEN',
            message: 'Файл с таким именем уже есть в этой папке',
          });
        }
      }

      const patch: {
        name?: string;
        folderId?: string | null;
        favorite?: boolean;
        updatedAt: Date;
      } = { updatedAt: new Date() };
      if (input.name !== undefined) patch.name = nextName;
      if (input.folderId !== undefined) patch.folderId = input.folderId;
      if (input.favorite !== undefined) patch.favorite = input.favorite;

      const [next] = await tx
        .update(files)
        .set(patch)
        .where(and(eq(files.id, id), eq(files.userId, userId)))
        .returning();

      if (!next) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Файл не найден' });
      }

      await this.audit.log(
        {
          userId,
          action: 'file.updated',
          entityType: 'file',
          entityId: next.id,
          before: fileAuditMeta(row),
          after: fileAuditMeta(next),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return next;
    });

    return toFile(updated);
  }

  async remove(
    userId: string,
    id: string,
    options: { purge?: boolean },
    meta: FileMeta,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(files)
        .where(and(eq(files.id, id), eq(files.userId, userId)))
        .limit(1);

      if (!row) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Файл не найден' });
      }

      if (!options.purge) {
        if (row.deletedAt !== null) return;
        const now = new Date();
        const [trashed] = await tx
          .update(files)
          .set({ deletedAt: now, updatedAt: now })
          .where(and(eq(files.id, id), eq(files.userId, userId)))
          .returning();
        if (trashed) {
          await this.audit.log(
            {
              userId,
              action: 'file.trashed',
              entityType: 'file',
              entityId: trashed.id,
              before: fileAuditMeta(row),
              after: fileAuditMeta(trashed),
              ip: meta.ip,
              userAgent: meta.userAgent,
            },
            { executor: tx, strict: true },
          );
        }
        return;
      }

      if (row.deletedAt === null) {
        throw new ConflictException({
          code: 'FILE_NOT_TRASHED',
          message: 'Удалить навсегда можно только файл из корзины',
        });
      }

      await tx.delete(files).where(and(eq(files.id, id), eq(files.userId, userId)));
      await this.audit.log(
        {
          userId,
          action: 'file.purged',
          entityType: 'file',
          entityId: row.id,
          before: fileAuditMeta(row),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
    });
  }

  async restore(userId: string, id: string, meta: FileMeta): Promise<FileItem> {
    const restored = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(files)
        .where(and(eq(files.id, id), eq(files.userId, userId)))
        .limit(1);

      if (!row) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Файл не найден' });
      }
      if (row.deletedAt === null) return row;

      const takenNames = await this.activeFileNames(tx, userId, row.folderId);
      const restoredName = uniqueFileName(row.name, takenNames, 255);

      const [next] = await tx
        .update(files)
        .set({ deletedAt: null, name: restoredName, updatedAt: new Date() })
        .where(and(eq(files.id, id), eq(files.userId, userId)))
        .returning();
      if (!next) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Файл не найден' });
      }

      await this.audit.log(
        {
          userId,
          action: 'file.restored',
          entityType: 'file',
          entityId: next.id,
          before: fileAuditMeta(row),
          after: fileAuditMeta(next),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return next;
    });

    return toFile(restored);
  }

  async emptyTrash(userId: string, meta: FileMeta): Promise<FileTrashEmptyResponse> {
    return this.db.transaction(async (tx) => {
      const deleted = await tx
        .delete(files)
        .where(and(eq(files.userId, userId), isNotNull(files.deletedAt)))
        .returning({ id: files.id, sizeBytes: files.sizeBytes });

      const purgedCount = deleted.length;
      const freedBytes = deleted.reduce((sum, row) => sum + row.sizeBytes, 0);

      await this.audit.log(
        {
          userId,
          action: 'file.trash_emptied',
          entityType: 'file',
          entityId: null,
          after: {
            count: purgedCount,
            bytes: freedBytes,
            ids: deleted.map((row) => row.id),
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return { purgedCount, freedBytes };
    });
  }

  async stats(userId: string, query: { folderId?: string }): Promise<FileStats> {
    const hasFolderFilter = query.folderId !== undefined;
    const folderId: string | null =
      query.folderId === undefined || query.folderId === 'root' ? null : query.folderId;
    if (folderId !== null) {
      await this.assertFolderExists(this.db, userId, folderId);
    }

    const [fileAgg] = await this.db
      .select({
        filesCount: sql<string>`count(*) filter (where ${files.deletedAt} is null)`,
        trashCount: sql<string>`count(*) filter (where ${files.deletedAt} is not null)`,
        favoriteFiles: sql<string>`count(*) filter (where ${files.deletedAt} is null and ${files.favorite} = true)`,
        totalBytes: sql<string>`coalesce(sum(${files.sizeBytes}), 0)`,
      })
      .from(files)
      .where(eq(files.userId, userId));

    const [folderAgg] = await this.db
      .select({
        foldersCount: sql<string>`count(*)`,
        favoriteFolders: sql<string>`count(*) filter (where ${fileFolders.favorite} = true)`,
      })
      .from(fileFolders)
      .where(eq(fileFolders.userId, userId));

    const kindExpression = kindSql();
    const kindRows = await this.db
      .select({
        kind: sql<string>`${kindExpression}`,
        count: sql<string>`count(*)`,
        bytes: sql<string>`coalesce(sum(${files.sizeBytes}), 0)`,
      })
      .from(files)
      .where(and(eq(files.userId, userId), isNull(files.deletedAt)))
      .groupBy(sql`1`);

    const byGroup = Object.fromEntries(
      FILE_GROUPS.map((group) => [group, { count: 0, bytes: 0 }]),
    ) as Record<(typeof FILE_GROUPS)[number], FileStatsGroup>;

    for (const row of kindRows) {
      const group = fileGroupOfKind(row.kind as FileKind);
      byGroup[group].count += toCount(row.count);
      byGroup[group].bytes += toCount(row.bytes);
    }

    let folderObjectsCount: number | undefined;
    if (hasFolderFilter) {
      const [activeFiles] = await this.db
        .select({ count: sql<string>`count(*)` })
        .from(files)
        .where(
          and(
            eq(files.userId, userId),
            isNull(files.deletedAt),
            folderId === null ? isNull(files.folderId) : eq(files.folderId, folderId),
          ),
        );
      const [childFolders] = await this.db
        .select({ count: sql<string>`count(*)` })
        .from(fileFolders)
        .where(
          and(
            eq(fileFolders.userId, userId),
            folderId === null ? isNull(fileFolders.parentId) : eq(fileFolders.parentId, folderId),
          ),
        );
      folderObjectsCount = toCount(activeFiles?.count) + toCount(childFolders?.count);
    }

    return {
      filesCount: toCount(fileAgg?.filesCount),
      foldersCount: toCount(folderAgg?.foldersCount),
      favoritesCount: toCount(fileAgg?.favoriteFiles) + toCount(folderAgg?.favoriteFolders),
      trashCount: toCount(fileAgg?.trashCount),
      totalBytes: toCount(fileAgg?.totalBytes),
      quotaBytes: env.FILES_QUOTA_BYTES,
      byGroup,
      ...(folderObjectsCount !== undefined ? { folderObjectsCount } : {}),
    };
  }

  async content(
    userId: string,
    id: string,
    disposition: 'inline' | 'attachment' = 'attachment',
  ): Promise<FilesContentResult> {
    const [row] = await this.db
      .select({ name: files.name, mimeType: files.mimeType, dataUrl: files.dataUrl })
      .from(files)
      .where(and(eq(files.id, id), eq(files.userId, userId)))
      .limit(1);

    if (!row) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Файл не найден' });
    }

    let inlineMime: string | null = null;
    if (disposition === 'inline') {
      const resolved = resolveInlineContent(row.name, row.mimeType);
      if (!resolved) {
        throw new UnsupportedMediaTypeException({
          code: 'FILE_INLINE_FORBIDDEN',
          message: 'Предпросмотр недоступен — скачайте файл',
        });
      }
      inlineMime = resolved.mimeType;
    }

    const { buffer } = decodeFileDataUrl(row.dataUrl);
    return { buffer, name: row.name, mimeType: row.mimeType, inlineMime };
  }
}
