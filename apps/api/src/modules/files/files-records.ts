import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import type { FileRecord } from '@nexter/db';
import { FILE_MAX_BYTES, type FileItem } from '@nexter/contracts';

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

function formatBytesRu(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  if (bytes < 1024 ** 3) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} МБ`;
  }
  return `${(bytes / 1024 ** 3).toFixed(2).replace('.', ',')} ГБ`;
}

export function assertFilesQuota(input: {
  usedBytes: number;
  fileBytes: number;
  quotaBytes: number;
}): void {
  if (input.usedBytes + input.fileBytes > input.quotaBytes) {
    throw new PayloadTooLargeException({
      code: 'FILES_QUOTA_EXCEEDED',
      message: `Недостаточно места: занято ${formatBytesRu(input.usedBytes)} из ${formatBytesRu(
        input.quotaBytes,
      )}`,
      details: {
        usedBytes: input.usedBytes,
        quotaBytes: input.quotaBytes,
        fileBytes: input.fileBytes,
      },
    });
  }
}

export function toFile(row: FileRecord): FileItem {
  return {
    id: row.id,
    name: row.name,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    sourceKind: row.sourceKind as FileItem['sourceKind'],
    sourceId: row.sourceId,
    folderId: row.folderId ?? null,
    favorite: row.favorite,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function fileAuditMeta(row: FileRecord) {
  return {
    id: row.id,
    name: row.name,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    folderId: row.folderId ?? null,
    favorite: row.favorite,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    sourceKind: row.sourceKind,
    sourceId: row.sourceId,
  };
}

export function toCount(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}
