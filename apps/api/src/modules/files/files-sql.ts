import { sql, type SQL } from 'drizzle-orm';
import { files } from '@nexter/db';
import {
  FILE_KINDS,
  FILE_KIND_EXTENSIONS,
  FILE_KIND_MIME_RULES,
  type FileGroup,
  type FileKind,
  type FileKindMimeRule,
  type FileListQuery,
} from '@nexter/contracts';

const EXTENSION_PRIORITY: readonly Exclude<FileKind, 'other'>[] = [
  'pdf',
  'image',
  'audio',
  'video',
  'archive',
  'json',
  'sheet',
  'doc',
  'text',
];

const GROUP_KINDS: Readonly<Record<FileGroup, readonly FileKind[]>> = {
  documents: ['pdf', 'doc', 'sheet', 'text', 'json'],
  images: ['image'],
  media: ['audio', 'video'],
  archives: ['archive'],
  other: ['other'],
};

function sqlLiteral(value: string): SQL {
  return sql.raw(`'${value.replace(/'/g, "''")}'`);
}

export function escapeIlike(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

const mimeExpr = sql`lower(trim(split_part(${files.mimeType}, ';', 1)))`;
const extensionExpr = sql`lower(substring(${files.name} from '^.+\\.([^.]+)$'))`;

function mimeRuleCondition(rule: FileKindMimeRule): SQL | null {
  const parts: SQL[] = [];

  if (rule.exact?.length) {
    const list = sql.join(
      rule.exact.map((value) => sql`${value}`),
      sql`, `,
    );
    parts.push(sql`${mimeExpr} in (${list})`);
  }
  for (const prefix of rule.prefixes ?? []) {
    parts.push(sql`${mimeExpr} like ${`${prefix}%`}`);
  }
  for (const part of rule.includes ?? []) {
    parts.push(sql`${mimeExpr} like ${`%${part}%`}`);
  }
  for (const suffix of rule.suffixes ?? []) {
    parts.push(sql`${mimeExpr} like ${`%${suffix}`}`);
  }

  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0] ?? null;
  return sql`(${sql.join(parts, sql` or `)})`;
}

/** SQL CASE expression classifying a file row into one of FILE_KINDS. */
export function kindSql(): SQL {
  const clauses: SQL[] = [];

  for (const rule of FILE_KIND_MIME_RULES) {
    const condition = mimeRuleCondition(rule);
    if (condition) clauses.push(sql`when ${condition} then ${sqlLiteral(rule.kind)}`);
  }
  for (const kind of EXTENSION_PRIORITY) {
    const extensions = FILE_KIND_EXTENSIONS[kind];
    const list = sql.join(
      extensions.map((extension) => sql`${extension}`),
      sql`, `,
    );
    clauses.push(sql`when ${extensionExpr} in (${list}) then ${sqlLiteral(kind)}`);
  }

  return sql`case ${sql.join(clauses, sql` `)} else ${sqlLiteral('other')} end`;
}

export function groupSqlCondition(group: FileGroup): SQL {
  const kinds = GROUP_KINDS[group];
  const kind = kindSql();
  if (kinds.length === 1) {
    return sql`${kind} = ${literalKind(kinds[0]!)}`;
  }
  const list = sql.join(
    kinds.map((value) => literalKind(value)),
    sql`, `,
  );
  return sql`${kind} in (${list})`;
}

function literalKind(kind: FileKind): SQL {
  return sqlLiteral(kind);
}

export function sortExpression(sort: FileListQuery['sort']): SQL {
  switch (sort) {
    case 'created':
      return sql`${files.createdAt}`;
    case 'name':
      return sql`lower(${files.name})`;
    case 'size':
      return sql`${files.sizeBytes}`;
    case 'type': {
      const clauses = FILE_KINDS.map(
        (kind, index) => sql`when ${sqlLiteral(kind)} then ${sql.raw(String(index + 1))}`,
      );
      return sql`case (${kindSql()}) ${sql.join(clauses, sql` `)} end`;
    }
    case 'updated':
    default:
      return sql`${files.updatedAt}`;
  }
}

export function buildFileOrderBy(
  sort: FileListQuery['sort'],
  direction: FileListQuery['direction'],
): SQL[] {
  const directionSql = sql.raw(direction === 'asc' ? 'asc' : 'desc');
  const primary = sortExpression(sort);
  const primaryOrder = sql`${primary} ${directionSql}`;
  if (sort === 'name') return [primaryOrder];

  const nameTieBreaker = sql`lower(${files.name}) ${directionSql}`;
  return [primaryOrder, nameTieBreaker];
}
