import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, ilike } from 'drizzle-orm';
import { files, type Database, type FileRecord } from '@nexter/db';
import {
  FILE_MAX_BYTES,
  type FileCreateRequest,
  type FileItem,
  type FileListQuery,
  type FilesResponse,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';

interface FileMeta {
  ip?: string;
  userAgent?: string;
}

const DATA_URL_PATTERN = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]*)$/;

export function decodeFileDataUrl(dataUrl: string): {
  buffer: Buffer;
  mimeType: string;
} {
  const match = DATA_URL_PATTERN.exec(dataUrl);
  if (!match) {
    throw new BadRequestException({
      code: 'FILE_INVALID_DATA',
      message: 'Файл повреждён или передан в неверном формате',
    });
  }

  const mimeType = (match[1] ?? '').toLowerCase();
  const buffer = Buffer.from((match[2] ?? '').replace(/\s/g, ''), 'base64');

  if (buffer.length === 0) {
    throw new BadRequestException({
      code: 'FILE_EMPTY',
      message: 'Файл пустой',
    });
  }

  if (buffer.length > FILE_MAX_BYTES) {
    throw new BadRequestException({
      code: 'FILE_TOO_LARGE',
      message: `Файл больше ${FILE_MAX_BYTES / (1024 * 1024)} МБ`,
      details: { maxBytes: FILE_MAX_BYTES },
    });
  }

  return { buffer, mimeType };
}

function toFile(row: FileRecord): FileItem {
  return {
    id: row.id,
    name: row.name,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    sourceKind: row.sourceKind as FileItem['sourceKind'],
    sourceId: row.sourceId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class FilesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async list(userId: string, query: FileListQuery): Promise<FilesResponse> {
    const filters = [eq(files.userId, userId)];
    if (query.search) {
      filters.push(ilike(files.name, `%${query.search}%`));
    }

    const order = query.sort === 'created' ? files.createdAt : files.updatedAt;
    const rows = await this.db
      .select()
      .from(files)
      .where(and(...filters))
      .orderBy(query.direction === 'asc' ? asc(order) : desc(order))
      .limit(query.limit);

    return { data: rows.map(toFile) };
  }

  async create(userId: string, input: FileCreateRequest, meta: FileMeta): Promise<FileItem> {
    const { buffer } = decodeFileDataUrl(input.dataUrl);
    const name = input.name
      .replace(/\p{Cc}/gu, '')
      .trim()
      .slice(0, 255);
    if (!name) {
      throw new BadRequestException({
        code: 'FILE_NAME_REQUIRED',
        message: 'Укажите имя файла',
      });
    }

    const sourceId = input.sourceId?.trim().slice(0, 100) || null;
    const [row] = await this.db
      .insert(files)
      .values({
        userId,
        name,
        mimeType: input.mimeType.toLowerCase(),
        sizeBytes: buffer.length,
        dataUrl: input.dataUrl,
        sourceKind: input.sourceKind,
        sourceId,
      })
      .returning();

    if (!row) {
      throw new BadRequestException({
        code: 'FILE_CREATE_FAILED',
        message: 'Не удалось сохранить файл',
      });
    }

    await this.audit.log({
      userId,
      action: 'file.created',
      entityType: 'file',
      entityId: row.id,
      after: {
        name: row.name,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
        sourceKind: row.sourceKind,
        sourceId: row.sourceId,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return toFile(row);
  }

  async content(
    userId: string,
    id: string,
  ): Promise<{ buffer: Buffer; name: string; mimeType: string }> {
    const [row] = await this.db
      .select({ name: files.name, mimeType: files.mimeType, dataUrl: files.dataUrl })
      .from(files)
      .where(and(eq(files.id, id), eq(files.userId, userId)))
      .limit(1);

    if (!row) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Файл не найден' });
    }

    const { buffer } = decodeFileDataUrl(row.dataUrl);
    return { buffer, name: row.name, mimeType: row.mimeType };
  }

  async remove(userId: string, id: string, meta: FileMeta): Promise<void> {
    const [row] = await this.db
      .select()
      .from(files)
      .where(and(eq(files.id, id), eq(files.userId, userId)))
      .limit(1);

    if (!row) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Файл не найден' });
    }

    await this.db.delete(files).where(eq(files.id, row.id));
    await this.audit.log({
      userId,
      action: 'file.deleted',
      entityType: 'file',
      entityId: row.id,
      before: {
        name: row.name,
        mimeType: row.mimeType,
        sizeBytes: row.sizeBytes,
        sourceKind: row.sourceKind,
        sourceId: row.sourceId,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  }
}
