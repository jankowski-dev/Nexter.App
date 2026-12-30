import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { FILE_KINDS } from '@nexter/contracts';
import {
  buildFileOrderBy,
  escapeIlike,
  groupSqlCondition,
  kindSql,
  sortExpression,
} from './files-sql';

const dialect = new PgDialect();
const toSql = (value: Parameters<PgDialect['sqlToQuery']>[0]) => dialect.sqlToQuery(value).sql;

describe('files SQL helpers', () => {
  it('escapes ILIKE wildcards and backslashes', () => {
    expect(escapeIlike('100%_a\\b')).toBe('100\\%\\_a\\\\b');
    expect(escapeIlike('plain')).toBe('plain');
  });

  it('builds a kind CASE covering every kind and extension rule', () => {
    const query = dialect.sqlToQuery(kindSql());
    expect(query.sql).toContain('case when');
    expect(query.params).toContain('application/pdf');
    expect(query.params).toContain('zip');
    expect(query.sql).toContain("'pdf'");
    expect(query.sql).toContain("'other'");
    for (const kind of FILE_KINDS) {
      expect(query.sql).toContain(`'${kind}'`);
    }
  });

  it('builds group conditions for all five groups', () => {
    expect(toSql(groupSqlCondition('documents'))).toContain("'pdf'");
    expect(toSql(groupSqlCondition('documents'))).toContain("'json'");
    expect(toSql(groupSqlCondition('images'))).toContain("'image'");
    expect(toSql(groupSqlCondition('media'))).toContain("'audio'");
    expect(toSql(groupSqlCondition('media'))).toContain("'video'");
    expect(toSql(groupSqlCondition('archives'))).toContain("'archive'");
    expect(toSql(groupSqlCondition('other'))).toContain("'other'");
  });

  it('builds sort expressions with a type order and name tie-break', () => {
    expect(toSql(sortExpression('updated'))).toContain('updated_at');
    expect(toSql(sortExpression('created'))).toContain('created_at');
    expect(toSql(sortExpression('name'))).toContain('lower(');
    expect(toSql(sortExpression('size'))).toContain('size_bytes');
    const typeSql = toSql(sortExpression('type'));
    expect(typeSql).toContain("'pdf'");
    expect(typeSql).toContain("'other'");

    const order = buildFileOrderBy('type', 'asc').map(toSql).join(', ');
    expect(order).toContain('asc');
    expect(order).toContain('lower(');
    const descOrder = buildFileOrderBy('updated', 'desc').map(toSql).join(', ');
    expect(descOrder).toMatch(/updated_at"? desc/);
  });
});
