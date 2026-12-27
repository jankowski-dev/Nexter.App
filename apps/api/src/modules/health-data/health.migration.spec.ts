import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function readRepoFile(...candidates: string[]): string {
  for (const candidate of candidates) {
    for (const base of [process.cwd(), resolve(process.cwd(), '../..')]) {
      try {
        return readFileSync(resolve(base, candidate), 'utf8');
      } catch {
        // Try the next location; the suite can run from the repo root or the package.
      }
    }
  }

  throw new Error(`${candidates.join(' or ')} was not found`);
}

const migrationSql = readRepoFile('packages/db/drizzle/0067_health_section.sql');
const snapshotSource = readRepoFile('packages/db/drizzle/meta/0067_snapshot.json');

describe('health section migration 0067', () => {
  it('is additive-only and preserves existing habits data', () => {
    expect(migrationSql).toContain('CREATE TABLE "health_profiles"');
    expect(migrationSql).toContain('CREATE TABLE "health_measurements"');
    expect(migrationSql).toContain('CREATE TABLE "health_habit_logs"');
    expect(migrationSql).toContain('CREATE TABLE "health_meal_plan_entries"');
    expect(migrationSql).toContain('CREATE TABLE "health_workout_days"');
    expect(migrationSql).toContain('ALTER TABLE "habits" ADD COLUMN "icon"');
    expect(migrationSql).toContain('ALTER TABLE "habits" ADD COLUMN "color"');
    expect(migrationSql).toContain('ALTER TABLE "habits" ADD COLUMN "schedule_mode"');
    expect(migrationSql).toContain('ALTER TABLE "habits" ADD COLUMN "schedule_days"');
    expect(migrationSql).toContain('ALTER TABLE "habits" ADD COLUMN "note"');
    expect(migrationSql).not.toMatch(/\bDROP\s+(TABLE|COLUMN|INDEX|CONSTRAINT)\b/i);
    expect(migrationSql).not.toMatch(/\bTRUNCATE\b/i);
    expect(migrationSql).not.toMatch(/\bDELETE\s+FROM\b/i);
    expect(migrationSql).not.toMatch(/\bUPDATE\s+"[a-z_]+"/i);
  });

  it('grants minimal nexter_app access behind the role-existence guard', () => {
    expect(migrationSql).toContain(
      "IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexter_app')",
    );
    expect(migrationSql).toContain(
      'GRANT SELECT, INSERT, UPDATE ON "health_profiles" TO nexter_app;',
    );
    expect(migrationSql).toContain('REVOKE DELETE ON "health_profiles" FROM nexter_app;');
    expect(migrationSql).toContain(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON "health_measurements" TO nexter_app;',
    );
    expect(migrationSql).toContain(
      'GRANT SELECT, INSERT, DELETE ON "health_habit_logs" TO nexter_app;',
    );
    expect(migrationSql).toContain('REVOKE UPDATE ON "health_habit_logs" FROM nexter_app;');
    expect(migrationSql).toContain('REVOKE DELETE ON "health_meal_plan_entries" FROM nexter_app;');
    expect(migrationSql).toContain('REVOKE DELETE ON "health_workout_days" FROM nexter_app;');
  });

  it('records the new tables and habits columns in the schema snapshot', () => {
    expect(snapshotSource).toContain('"health_profiles"');
    expect(snapshotSource).toContain('"health_measurements"');
    expect(snapshotSource).toContain('"health_habit_logs"');
    expect(snapshotSource).toContain('"health_meal_plan_entries"');
    expect(snapshotSource).toContain('"health_workout_days"');
    expect(snapshotSource).toContain('"schedule_mode"');
    expect(snapshotSource).toContain('"schedule_days"');
  });
});
