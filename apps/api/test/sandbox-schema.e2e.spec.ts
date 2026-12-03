import { sql } from 'drizzle-orm';
import { createDb, type Database } from '@nexter/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertDisposableTestDatabase } from './helpers/test-database';

const canRun = Boolean(process.env.NEXTER_TEST_DB === '1' && process.env.DATABASE_URL);

if (canRun) {
  assertDisposableTestDatabase(process.env.DATABASE_URL);
}

const SANDBOX_TABLES = ['sandbox_tokens', 'sandbox_candles', 'sandbox_replays'];

const SANDBOX_INDEXES = [
  'sandbox_tokens_user_token_unique',
  'sandbox_candles_pk',
  'sandbox_candles_token_time_idx',
  'sandbox_replays_user_created_idx',
  'sandbox_replays_status_queued_idx',
  'sandbox_replays_user_archived_idx',
];

const EXPECTED_NUMERICS: Array<[string, string, number, number]> = [
  ['sandbox_candles', 'open', 30, 18],
  ['sandbox_candles', 'volume_usd', 30, 18],
  ['sandbox_replays', 'initial_capital_usd', 18, 2],
];

describe.runIf(canRun)('sandbox factory schema', () => {
  let db: Database;
  let pool: ReturnType<typeof createDb>['pool'];

  beforeAll(() => {
    const created = createDb(process.env.DATABASE_URL ?? '');
    db = created.db;
    pool = created.pool;
  });

  afterAll(async () => {
    await pool.end();
  });

  it('creates every sandbox table', async () => {
    const result = await db.execute(sql`
      select table_name
      from information_schema.tables
      where table_schema = 'public' and table_name like 'sandbox%'
    `);
    const names = (result.rows as Array<{ table_name: string }>)
      .map((row) => row.table_name)
      .filter((name) => name.startsWith('sandbox_'))
      .sort();

    expect(names).toEqual([...SANDBOX_TABLES].sort());

    const preset = await db.execute(sql`
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = 'strategy_presets'
    `);
    expect(preset.rows).toHaveLength(1);
  });

  it('creates the declared indexes and composite primary keys', async () => {
    const result = await db.execute(sql`
      select indexname
      from pg_indexes
      where schemaname = 'public' and indexname like 'sandbox%'
    `);
    const names = new Set(
      (result.rows as Array<{ indexname: string }>).map((row) => row.indexname),
    );

    for (const index of SANDBOX_INDEXES) {
      expect(names.has(index), `missing index ${index}`).toBe(true);
    }
  });

  it('keeps money, amount and price precision numeric', async () => {
    const result = await db.execute(sql`
      select table_name, column_name, data_type, numeric_precision, numeric_scale
      from information_schema.columns
      where table_schema = 'public' and table_name like 'sandbox%'
    `);
    const columns = new Map(
      (
        result.rows as Array<{
          table_name: string;
          column_name: string;
          data_type: string;
          numeric_precision: number | null;
          numeric_scale: number | null;
        }>
      ).map((row) => [`${row.table_name}.${row.column_name}`, row]),
    );

    for (const [table, column, precision, scale] of EXPECTED_NUMERICS) {
      const row = columns.get(`${table}.${column}`);
      expect(row, `missing ${table}.${column}`).toBeDefined();
      if (!row) throw new Error(`missing ${table}.${column}`);
      expect(row).toMatchObject({
        data_type: 'numeric',
        numeric_precision: precision,
        numeric_scale: scale,
      });
    }
  });

  it('stores the replay candle snapshot as bytea with text hashes', async () => {
    const result = await db.execute(sql`
      select column_name, data_type
      from information_schema.columns
      where table_schema = 'public' and table_name = 'sandbox_replays'
    `);
    const columns = new Map(
      (result.rows as Array<{ column_name: string; data_type: string }>).map((row) => [
        row.column_name,
        row.data_type,
      ]),
    );

    expect(columns.get('candle_snapshot')).toBe('bytea');
    expect(columns.get('candle_snapshot_hash')).toBe('text');
    expect(columns.get('report_hash')).toBe('text');
    expect(columns.get('event_hash')).toBe('text');
    expect(columns.get('data_snapshot_id')).toBe('text');
  });

  it('gives the app role no DELETE on any sandbox table', async () => {
    const role = await db.execute(sql`select 1 from pg_roles where rolname = 'nexter_app'`);
    // CI provisions this role before the test step; a missing role means the
    // runtime grant gate was not exercised and must fail rather than skip.
    expect(role.rows.length).toBe(1);

    const grants = await db.execute(sql`
      select table_name, privilege_type
      from information_schema.role_table_grants
      where grantee = 'nexter_app' and table_name like 'sandbox%'
    `);
    const rows = grants.rows as Array<{ table_name: string; privilege_type: string }>;

    expect(rows.some((row) => row.privilege_type === 'DELETE')).toBe(false);
  });
});
