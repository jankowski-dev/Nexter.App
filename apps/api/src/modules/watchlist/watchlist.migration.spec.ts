import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function repoPath(candidate: string): string {
  for (const base of [process.cwd(), resolve(process.cwd(), '../..')]) {
    const path = resolve(base, candidate);
    if (existsSync(path)) return path;
  }
  throw new Error(`${candidate} was not found`);
}

const drizzleDir = repoPath('packages/db/drizzle');
const migrationName = readdirSync(drizzleDir).find((name) => name.startsWith('0057_'));
if (!migrationName) throw new Error('0057 migration is missing');
const sql = readFileSync(resolve(drizzleDir, migrationName), 'utf8').replace(/\s+/g, ' ');

describe('0057 token groups migration', () => {
  it('creates the join table and token settings', () => {
    expect(sql).toMatch(/create table "?watchlist_group_items"?/i);
    expect(sql).toMatch(/create table "?token_settings"?/i);
    expect(sql).toMatch(/unique[\s\S]{0,200}"watchlist_id"[\s\S]{0,100}"group_id"/i);
  });

  it('backfills assigned and unassigned watchlist rows', () => {
    expect(sql).toMatch(
      /insert into "?watchlist_group_items"?[\s\S]*where\s+(?:\w+\.)?"?group_id"?\s+is not null/i,
    );
    expect(sql).toMatch(
      /insert into "?watchlist_group_items"?[\s\S]*where\s+(?:\w+\.)?"?group_id"?\s+is null/i,
    );
    expect(sql).toMatch(/update "?watchlist"?[\s\S]*set "?group_id"?/i);
  });

  it('grants the API role and keeps the legacy column', () => {
    expect(sql).toMatch(
      /grant select, insert, update, delete on "?watchlist_group_items"? to nexter_app/i,
    );
    expect(sql).toMatch(
      /grant select, insert, update, delete on "?token_settings"? to nexter_app/i,
    );
    expect(sql).not.toMatch(/drop column "?group_id"?/i);
  });
});
