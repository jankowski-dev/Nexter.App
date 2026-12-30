import { z } from 'zod';
import { FILE_GROUPS } from './groups';

/** Binary file size limit for the Files section (10 MiB). */
export const FILE_MAX_BYTES = 10 * 1024 * 1024;

/** JSON body ceiling for a base64 data URL plus metadata. */
export const FILE_MAX_REQUEST_BYTES = 15 * 1024 * 1024;

export const fileSourceKindSchema = z.enum(['upload', 'note', 'task', 'sandbox_report', 'export']);

/** Strict boolean query parser: only the literal strings "true"/"false" are accepted. */
export const booleanQuerySchema = z.enum(['true', 'false']).transform((value) => value === 'true');

export const fileSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  sourceKind: fileSourceKindSchema,
  sourceId: z.string().nullable(),
  folderId: z.uuid().nullable().optional().default(null),
  favorite: z.boolean().optional().default(false),
  deletedAt: z.iso.datetime().nullable().optional().default(null),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const filesResponseSchema = z.object({ data: z.array(fileSchema) });

export const fileListQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['updated', 'created', 'name', 'size', 'type']).default('updated'),
  direction: z.enum(['asc', 'desc']).default('desc'),
  limit: z.coerce.number().int().min(1).max(200).default(200),
  folderId: z.union([z.uuid(), z.literal('root')]).optional(),
  favorite: booleanQuerySchema.optional(),
  trashed: booleanQuerySchema.optional(),
  group: z.enum(FILE_GROUPS).optional(),
});

export const fileCreateRequestSchema = z.object({
  name: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(200),
  dataUrl: z.string().min(1).max(FILE_MAX_REQUEST_BYTES),
  sourceKind: fileSourceKindSchema.default('upload'),
  sourceId: z.string().max(100).nullable().optional(),
  folderId: z.uuid().nullable().optional(),
});

export const fileUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
    folderId: z.uuid().nullable().optional(),
    favorite: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined || value.folderId !== undefined || value.favorite !== undefined,
    { message: 'At least one field is required' },
  );

export const fileDeleteQuerySchema = z.object({
  purge: booleanQuerySchema.optional(),
});

export const fileContentQuerySchema = z.object({
  disposition: z.enum(['inline', 'attachment']).default('attachment'),
});

export const fileStatsQuerySchema = z.object({
  folderId: z.union([z.uuid(), z.literal('root')]).optional(),
});

export const fileStatsGroupSchema = z.object({
  count: z.number().int().nonnegative(),
  bytes: z.number().int().nonnegative(),
});

export const fileStatsSchema = z.object({
  filesCount: z.number().int().nonnegative(),
  foldersCount: z.number().int().nonnegative(),
  favoritesCount: z.number().int().nonnegative(),
  trashCount: z.number().int().nonnegative(),
  totalBytes: z.number().int().nonnegative(),
  quotaBytes: z.number().int().positive(),
  byGroup: z.object({
    documents: fileStatsGroupSchema,
    images: fileStatsGroupSchema,
    media: fileStatsGroupSchema,
    archives: fileStatsGroupSchema,
    other: fileStatsGroupSchema,
  }),
  folderObjectsCount: z.number().int().nonnegative().optional(),
});

export const fileTrashEmptyResponseSchema = z.object({
  purgedCount: z.number().int().nonnegative(),
  freedBytes: z.number().int().nonnegative(),
});

export const fileQuotaExceededDetailsSchema = z.object({
  usedBytes: z.number().int().nonnegative(),
  quotaBytes: z.number().int().positive(),
  fileBytes: z.number().int().nonnegative(),
});

export type FileSourceKind = z.infer<typeof fileSourceKindSchema>;
export type FileItem = z.infer<typeof fileSchema>;
export type FilesResponse = z.infer<typeof filesResponseSchema>;
export type FileListQuery = z.infer<typeof fileListQuerySchema>;
export type FileCreateRequest = z.infer<typeof fileCreateRequestSchema>;
export type FileUpdateRequest = z.infer<typeof fileUpdateRequestSchema>;
export type FileDeleteQuery = z.infer<typeof fileDeleteQuerySchema>;
export type FileContentQuery = z.infer<typeof fileContentQuerySchema>;
export type FileStatsQuery = z.infer<typeof fileStatsQuerySchema>;
export type FileStatsGroup = z.infer<typeof fileStatsGroupSchema>;
export type FileStats = z.infer<typeof fileStatsSchema>;
export type FileTrashEmptyResponse = z.infer<typeof fileTrashEmptyResponseSchema>;
export type FileQuotaExceededDetails = z.infer<typeof fileQuotaExceededDetailsSchema>;
