import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { fileFolders, files } from './files';

function readMigrationSql(): string {
  for (const candidate of ['packages/db/drizzle/0068_files_v2.sql', 'drizzle/0068_files_v2.sql']) {
    for (const base of [process.cwd(), resolve(process.cwd(), '../..')]) {
      try {
        return readFileSync(resolve(base, candidate), 'utf8');
      } catch {
        // Try the next location; suite can run from the repo root or the package.
      }
    }
  }
  throw new Error('0068_files_v2.sql was not found');
}

describe('Files V2 schema and migration 0068', () => {
  it('keeps NULLS NOT DISTINCT in the migration for the folder name unique index', () => {
    const migration = readMigrationSql();
    expect(migration).toMatch(
      /CREATE UNIQUE INDEX "file_folders_unique_name" ON "file_folders" USING btree \("user_id","parent_id",lower\("name"\)\) NULLS NOT DISTINCT;/,
    );
    expect(migration).toContain(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "file_folders" TO nexter_app;',
    );
  });

  it('declares the folder and file columns with the expected constraints', () => {
    const folderConfig = getTableConfig(fileFolders);
    expect(folderConfig.name).toBe('file_folders');
    expect(folderConfig.columns.map((column) => column.name)).toEqual([
      'id',
      'user_id',
      'name',
      'parent_id',
      'favorite',
      'created_at',
      'updated_at',
    ]);
    const uniqueNameIndex = folderConfig.indexes.find(
      (index) => index.config.name === 'file_folders_unique_name',
    );
    expect(uniqueNameIndex?.config.unique).toBe(true);
    expect(folderConfig.checks.map((check) => check.name)).toEqual(
      expect.arrayContaining(['file_folders_name_len', 'file_folders_not_self_parent']),
    );

    const fileConfig = getTableConfig(files);
    const columns = fileConfig.columns.map((column) => column.name);
    expect(columns).toEqual(expect.arrayContaining(['folder_id', 'favorite', 'deleted_at']));
    expect(fileConfig.indexes.map((index) => index.config.name)).toEqual(
      expect.arrayContaining(['files_user_folder_updated_idx', 'files_user_deleted_idx']),
    );
  });
});
