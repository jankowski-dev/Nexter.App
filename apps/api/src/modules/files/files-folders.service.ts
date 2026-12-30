import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import {
  fileFolders,
  files,
  type Database,
  type FileFolderRecord,
} from '@nexter/db';
import {
  FILE_FOLDER_MAX_DEPTH,
  type FileFolder,
  type FileFolderCreateRequest,
  type FileFolderDeleteResponse,
  type FileFolderUpdateRequest,
  type FileFoldersResponse,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { normalizeFolderName } from './files-naming';
import { canMoveFolder, computeDepth, type FolderNode } from './files-tree';

interface FileMeta {
  ip?: string;
  userAgent?: string;
}

function toFolder(row: FileFolderRecord): FileFolder {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId ?? null,
    favorite: row.favorite,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function folderAuditMeta(row: FileFolderRecord) {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId ?? null,
    favorite: row.favorite,
  };
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth += 1) {
    if ((current as { code?: string }).code === '23505') return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

@Injectable()
export class FilesFoldersService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async list(userId: string): Promise<FileFoldersResponse> {
    const rows = await this.db
      .select()
      .from(fileFolders)
      .where(eq(fileFolders.userId, userId))
      .orderBy(asc(sql`lower(${fileFolders.name})`), asc(fileFolders.createdAt));

    return { data: rows.map(toFolder) };
  }

  private assertFolderName(rawName: string): string {
    const normalized = normalizeFolderName(rawName);
    if (!normalized.ok) {
      throw new BadRequestException({ code: normalized.code, message: normalized.message });
    }
    return normalized.name;
  }

  private assertNameAvailable(
    folders: readonly FileFolderRecord[],
    parentId: string | null,
    name: string,
    excludeId?: string,
  ): void {
    const lowerName = name.toLowerCase();
    const conflict = folders.some(
      (folder) =>
        folder.parentId === parentId &&
        folder.id !== excludeId &&
        folder.name.toLowerCase() === lowerName,
    );
    if (conflict) {
      throw new ConflictException({
        code: 'FOLDER_NAME_TAKEN',
        message: 'Папка с таким названием уже есть',
      });
    }
  }

  async create(
    userId: string,
    input: FileFolderCreateRequest,
    meta: FileMeta,
  ): Promise<FileFolder> {
    const name = this.assertFolderName(input.name);
    const parentId = input.parentId ?? null;

    try {
      const created = await this.db.transaction(async (tx) => {
        const folders = await tx
          .select()
          .from(fileFolders)
          .where(eq(fileFolders.userId, userId));

        if (parentId !== null) {
          const parent = folders.find((folder) => folder.id === parentId);
          if (!parent) {
            throw new NotFoundException({ code: 'FOLDER_NOT_FOUND', message: 'Папка не найдена' });
          }
          const nodes: FolderNode[] = folders.map((folder) => ({
            id: folder.id,
            parentId: folder.parentId,
          }));
          if (computeDepth(nodes, parentId) + 1 > FILE_FOLDER_MAX_DEPTH) {
            throw new ConflictException({
              code: 'FOLDER_DEPTH_EXCEEDED',
              message: `Вложенность папок не может быть глубже ${FILE_FOLDER_MAX_DEPTH} уровней`,
            });
          }
        }

        this.assertNameAvailable(folders, parentId, name);

        const [row] = await tx
          .insert(fileFolders)
          .values({ userId, name, parentId, favorite: false })
          .returning();

        if (!row) {
          throw new BadRequestException({
            code: 'FOLDER_CREATE_FAILED',
            message: 'Не удалось создать папку',
          });
        }

        await this.audit.log(
          {
            userId,
            action: 'folder.created',
            entityType: 'file_folder',
            entityId: row.id,
            after: folderAuditMeta(row),
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );

        return row;
      });

      return toFolder(created);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'FOLDER_NAME_TAKEN',
          message: 'Папка с таким названием уже есть',
        });
      }
      throw error;
    }
  }

  async update(
    userId: string,
    id: string,
    input: FileFolderUpdateRequest,
    meta: FileMeta,
  ): Promise<FileFolder> {
    const nextNameInput = input.name !== undefined ? this.assertFolderName(input.name) : undefined;

    try {
      const updated = await this.db.transaction(async (tx) => {
        const folders = await tx
          .select()
          .from(fileFolders)
          .where(eq(fileFolders.userId, userId));

        const row = folders.find((folder) => folder.id === id);
        if (!row) {
          throw new NotFoundException({ code: 'FOLDER_NOT_FOUND', message: 'Папка не найдена' });
        }

        const nextName = nextNameInput ?? row.name;
        const nextParentId = input.parentId !== undefined ? input.parentId : row.parentId;
        const parentChanged = nextParentId !== row.parentId;
        const nameChanged = nextName.toLowerCase() !== row.name.toLowerCase();

        if (parentChanged) {
          if (nextParentId !== null) {
            const parent = folders.find((folder) => folder.id === nextParentId);
            if (!parent) {
              throw new NotFoundException({ code: 'FOLDER_NOT_FOUND', message: 'Папка не найдена' });
            }
          }
          const nodes: FolderNode[] = folders.map((folder) => ({
            id: folder.id,
            parentId: folder.parentId,
          }));
          const move = canMoveFolder(nodes, id, nextParentId, FILE_FOLDER_MAX_DEPTH);
          if (!move.ok) {
            const code = move.code;
            throw new ConflictException({
              code,
              message:
                code === 'FOLDER_CYCLE'
                  ? 'Нельзя переместить папку внутрь себя'
                  : `Вложенность папок не может быть глубже ${FILE_FOLDER_MAX_DEPTH} уровней`,
            });
          }
        }

        if (parentChanged || nameChanged) {
          this.assertNameAvailable(folders, nextParentId, nextName, id);
        }

        const patch: {
          name?: string;
          parentId?: string | null;
          favorite?: boolean;
          updatedAt: Date;
        } = { updatedAt: new Date() };
        if (input.name !== undefined) patch.name = nextName;
        if (input.parentId !== undefined) patch.parentId = input.parentId;
        if (input.favorite !== undefined) patch.favorite = input.favorite;

        const [next] = await tx
          .update(fileFolders)
          .set(patch)
          .where(and(eq(fileFolders.id, id), eq(fileFolders.userId, userId)))
          .returning();

        if (!next) {
          throw new NotFoundException({ code: 'FOLDER_NOT_FOUND', message: 'Папка не найдена' });
        }

        await this.audit.log(
          {
            userId,
            action: 'folder.updated',
            entityType: 'file_folder',
            entityId: next.id,
            before: folderAuditMeta(row),
            after: folderAuditMeta(next),
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );

        return next;
      });

      return toFolder(updated);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'FOLDER_NAME_TAKEN',
          message: 'Папка с таким названием уже есть',
        });
      }
      throw error;
    }
  }

  async remove(userId: string, id: string, meta: FileMeta): Promise<FileFolderDeleteResponse> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(fileFolders)
        .where(and(eq(fileFolders.id, id), eq(fileFolders.userId, userId)))
        .limit(1);

      if (!row) {
        throw new NotFoundException({ code: 'FOLDER_NOT_FOUND', message: 'Папка не найдена' });
      }

      const [filesCount] = await tx
        .select({ count: sql<string>`count(*)` })
        .from(files)
        .where(and(eq(files.userId, userId), eq(files.folderId, id)));
      const [foldersCount] = await tx
        .select({ count: sql<string>`count(*)` })
        .from(fileFolders)
        .where(and(eq(fileFolders.userId, userId), eq(fileFolders.parentId, id)));

      const movedFiles = Number(filesCount?.count ?? 0);
      const movedFolders = Number(foldersCount?.count ?? 0);

      await tx.delete(fileFolders).where(and(eq(fileFolders.id, id), eq(fileFolders.userId, userId)));

      await this.audit.log(
        {
          userId,
          action: 'folder.deleted',
          entityType: 'file_folder',
          entityId: id,
          before: folderAuditMeta(row),
          after: { movedFiles, movedFolders },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return { movedFiles, movedFolders };
    });
  }
}
