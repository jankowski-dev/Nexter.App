import { z } from 'zod';

/** Maximum folder name length shared by the API validator and clients. */
export const FILE_FOLDER_NAME_MAX = 120;

/** Maximum nesting depth (root folders have depth 1). */
export const FILE_FOLDER_MAX_DEPTH = 10;

export const fileFolderSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  parentId: z.uuid().nullable(),
  favorite: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const fileFoldersResponseSchema = z.object({
  data: z.array(fileFolderSchema),
});

export const fileFolderCreateRequestSchema = z.object({
  name: z.string().trim().min(1).max(FILE_FOLDER_NAME_MAX),
  parentId: z.uuid().nullable().optional(),
});

export const fileFolderUpdateRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(FILE_FOLDER_NAME_MAX).optional(),
    parentId: z.uuid().nullable().optional(),
    favorite: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined || value.parentId !== undefined || value.favorite !== undefined,
    { message: 'At least one field is required' },
  );

export const fileFolderDeleteResponseSchema = z.object({
  movedFiles: z.number().int().nonnegative(),
  movedFolders: z.number().int().nonnegative(),
});

export type FileFolder = z.infer<typeof fileFolderSchema>;
export type FileFoldersResponse = z.infer<typeof fileFoldersResponseSchema>;
export type FileFolderCreateRequest = z.infer<typeof fileFolderCreateRequestSchema>;
export type FileFolderUpdateRequest = z.infer<typeof fileFolderUpdateRequestSchema>;
export type FileFolderDeleteResponse = z.infer<typeof fileFolderDeleteResponseSchema>;
