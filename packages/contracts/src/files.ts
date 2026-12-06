import { z } from 'zod';

/** Binary file size limit for the Files section (10 MiB). */
export const FILE_MAX_BYTES = 10 * 1024 * 1024;

/** JSON body ceiling for a base64 data URL plus metadata. */
export const FILE_MAX_REQUEST_BYTES = 15 * 1024 * 1024;

export const fileSourceKindSchema = z.enum(['upload', 'note', 'task', 'sandbox_report', 'export']);

export const fileSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  sourceKind: fileSourceKindSchema,
  sourceId: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const filesResponseSchema = z.object({ data: z.array(fileSchema) });

export const fileListQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['updated', 'created']).default('updated'),
  direction: z.enum(['asc', 'desc']).default('desc'),
  limit: z.coerce.number().int().min(1).max(200).default(200),
});

export const fileCreateRequestSchema = z.object({
  name: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(200),
  dataUrl: z.string().min(1).max(FILE_MAX_REQUEST_BYTES),
  sourceKind: fileSourceKindSchema.default('upload'),
  sourceId: z.string().max(100).nullable().optional(),
});

export type FileSourceKind = z.infer<typeof fileSourceKindSchema>;
export type FileItem = z.infer<typeof fileSchema>;
export type FilesResponse = z.infer<typeof filesResponseSchema>;
export type FileListQuery = z.infer<typeof fileListQuerySchema>;
export type FileCreateRequest = z.infer<typeof fileCreateRequestSchema>;
