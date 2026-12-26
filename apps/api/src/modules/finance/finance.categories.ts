import { NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import {
  financeCategories,
  financeTransactions,
  type Database,
  type FinanceCategory,
} from '@nexter/db';
import type {
  FinanceCategoriesResponse,
  FinanceCategoryCreateRequest,
  FinanceCategoryUpdateRequest,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { type FinanceMeta, rethrowUnique, toCategory } from './finance.types';

export async function listCategories(
  db: Database,
  userId: string,
): Promise<FinanceCategoriesResponse> {
  const rows = await db
    .select()
    .from(financeCategories)
    .where(eq(financeCategories.userId, userId))
    .orderBy(financeCategories.kind, financeCategories.sortOrder, financeCategories.name);

  return { categories: rows.map(toCategory) };
}

export async function categorySuggestions(
  db: Database,
  userId: string,
  kind: 'income' | 'expense',
  limit: number,
): Promise<FinanceCategoriesResponse> {
  const categories = await db
    .select()
    .from(financeCategories)
    .where(and(eq(financeCategories.userId, userId), eq(financeCategories.kind, kind)))
    .orderBy(financeCategories.sortOrder, financeCategories.name);
  const active = categories.filter((category) => !category.archivedAt);
  const byId = new Map(active.map((category) => [category.id, category] as const));

  const usage = await db
    .select({
      categoryId: financeTransactions.categoryId,
      count: sql<number>`count(*)::int`,
      latest: sql<string>`max(${financeTransactions.occurredOn})::text`,
    })
    .from(financeTransactions)
    .where(
      and(
        eq(financeTransactions.userId, userId),
        eq(financeTransactions.kind, kind),
        isNull(financeTransactions.archivedAt),
        isNotNull(financeTransactions.categoryId),
      ),
    )
    .groupBy(financeTransactions.categoryId)
    .orderBy(desc(sql`count(*)`), desc(sql`max(${financeTransactions.occurredOn})`))
    .limit(limit);

  const selected: FinanceCategory[] = [];
  for (const row of usage) {
    const category = row.categoryId ? byId.get(row.categoryId) : null;
    if (category && !selected.some((item) => item.id === category.id)) {
      selected.push(category);
    }
    if (selected.length >= limit) break;
  }
  for (const category of active) {
    if (selected.length >= limit) break;
    if (!selected.some((item) => item.id === category.id)) selected.push(category);
  }

  return { categories: selected.map(toCategory) };
}

export async function createCategory(
  db: Database,
  audit: AuditService,
  userId: string,
  input: FinanceCategoryCreateRequest,
  meta: FinanceMeta,
) {
  const [created] = await db
    .insert(financeCategories)
    .values({
      userId,
      name: input.name,
      kind: input.kind,
      color: input.color ?? null,
      icon: input.icon ?? null,
      sortOrder: input.sortOrder ?? 0,
    })
    .returning()
    .catch((error) => rethrowUnique(error, 'Category with this name already exists'));

  if (!created) throw new Error('Failed to create finance category');

  await audit.log(
    {
      userId,
      action: 'finance.category_created',
      entityType: 'finance_category',
      entityId: created.id,
      after: { name: created.name, kind: created.kind },
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    { strict: true },
  );

  return toCategory(created);
}

export async function updateCategory(
  db: Database,
  audit: AuditService,
  userId: string,
  id: string,
  input: FinanceCategoryUpdateRequest,
  meta: FinanceMeta,
) {
  const [existing] = await db
    .select()
    .from(financeCategories)
    .where(and(eq(financeCategories.id, id), eq(financeCategories.userId, userId)))
    .limit(1);

  if (!existing) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Category not found' });
  }

  const [updated] = await db
    .update(financeCategories)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(input.archived !== undefined ? { archivedAt: input.archived ? new Date() : null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(financeCategories.id, id))
    .returning()
    .catch((error) => rethrowUnique(error, 'Category with this name already exists'));

  if (!updated) throw new Error('Failed to update finance category');

  await audit.log(
    {
      userId,
      action: 'finance.category_updated',
      entityType: 'finance_category',
      entityId: id,
      before: {
        name: existing.name,
        color: existing.color,
        icon: existing.icon,
        archivedAt: existing.archivedAt,
      },
      after: {
        name: updated.name,
        color: updated.color,
        icon: updated.icon,
        archivedAt: updated.archivedAt,
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    { strict: true },
  );

  return toCategory(updated);
}
