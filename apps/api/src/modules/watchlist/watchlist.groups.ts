import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type {
  WatchlistGroup,
  WatchlistGroupCreateRequest,
  WatchlistGroupUpdateRequest,
  WatchlistGroupsResponse,
} from '@nexter/contracts';
import {
  watchlist,
  watchlistGroupItems,
  watchlistGroups,
  type Database,
  type DbTransaction,
} from '@nexter/db';
import { and, asc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { AuditService } from '../../shared/audit/audit.service';
import type { SwapTokenRegistryService } from '../swap/swap-token-registry.service';
import type { WatchlistMeta } from './watchlist.shared';

export async function listGroups(
  db: Database,
  audit: AuditService,
  userId: string,
): Promise<WatchlistGroupsResponse> {
  await ensureDefaultGroup(db, audit, userId);

  const rows = await db
    .select({
      group: watchlistGroups,
      entryCount: sql<number>`count(distinct ${watchlist.id})::int`,
    })
    .from(watchlistGroups)
    .leftJoin(
      watchlistGroupItems,
      and(
        eq(watchlistGroupItems.groupId, watchlistGroups.id),
        eq(watchlistGroupItems.userId, watchlistGroups.userId),
      ),
    )
    .leftJoin(
      watchlist,
      and(
        eq(watchlist.id, watchlistGroupItems.watchlistId),
        eq(watchlist.userId, watchlistGroups.userId),
        isNull(watchlist.archivedAt),
      ),
    )
    .where(eq(watchlistGroups.userId, userId))
    .groupBy(watchlistGroups.id)
    .orderBy(asc(watchlistGroups.sortOrder), asc(watchlistGroups.name));

  return {
    groups: rows.map((row) => toGroupContract(row.group, Number(row.entryCount))),
  };
}

export async function createGroup(
  db: Database,
  audit: AuditService,
  userId: string,
  input: WatchlistGroupCreateRequest,
  meta: WatchlistMeta,
): Promise<WatchlistGroup> {
  await ensureDefaultGroup(db, audit, userId);

  const [maxRow] = await db
    .select({ max: sql<number>`coalesce(max(${watchlistGroups.sortOrder}), 0)::int` })
    .from(watchlistGroups)
    .where(eq(watchlistGroups.userId, userId));
  const sortOrder = input.sortOrder ?? Number(maxRow?.max ?? 0) + 1;

  const [created] = await db
    .insert(watchlistGroups)
    .values({
      userId,
      name: input.name,
      sortOrder,
      isDefault: false,
    })
    .onConflictDoNothing({ target: [watchlistGroups.userId, watchlistGroups.name] })
    .returning();

  if (!created) {
    throw new ConflictException({
      code: 'CONFLICT',
      message: 'A watchlist group with this name already exists',
    });
  }

  await audit.log(
    {
      userId,
      action: 'watchlist.group_created',
      entityType: 'watchlist_group',
      entityId: created.id,
      after: { name: created.name, sortOrder: created.sortOrder },
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    { strict: true },
  );

  return toGroupContract(created, 0);
}

export async function updateGroup(
  db: Database,
  audit: AuditService,
  userId: string,
  id: string,
  input: WatchlistGroupUpdateRequest,
  meta: WatchlistMeta,
): Promise<WatchlistGroup> {
  const existing = await requireGroup(db, userId, id);

  if (input.name && input.name !== existing.name) {
    const [duplicate] = await db
      .select({ id: watchlistGroups.id })
      .from(watchlistGroups)
      .where(
        and(
          eq(watchlistGroups.userId, userId),
          eq(watchlistGroups.name, input.name),
          ne(watchlistGroups.id, id),
        ),
      )
      .limit(1);

    if (duplicate) {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'A watchlist group with this name already exists',
      });
    }
  }

  const [updated] = await db
    .update(watchlistGroups)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(watchlistGroups.id, id), eq(watchlistGroups.userId, userId)))
    .returning();

  if (!updated) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Watchlist group not found' });
  }

  await audit.log(
    {
      userId,
      action: 'watchlist.group_updated',
      entityType: 'watchlist_group',
      entityId: id,
      before: { name: existing.name, sortOrder: existing.sortOrder },
      after: { name: updated.name, sortOrder: updated.sortOrder },
      ip: meta.ip,
      userAgent: meta.userAgent,
    },
    { strict: true },
  );

  return toGroupContract(updated, await countGroupEntries(db, userId, id));
}

async function countGroupEntries(db: Database, userId: string, groupId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(distinct ${watchlist.id})::int` })
    .from(watchlistGroupItems)
    .innerJoin(
      watchlist,
      and(
        eq(watchlist.id, watchlistGroupItems.watchlistId),
        eq(watchlist.userId, userId),
        isNull(watchlist.archivedAt),
      ),
    )
    .where(and(eq(watchlistGroupItems.userId, userId), eq(watchlistGroupItems.groupId, groupId)));

  return Number(row?.count ?? 0);
}

export async function deleteGroup(
  db: Database,
  audit: AuditService,
  swapTokens: SwapTokenRegistryService,
  userId: string,
  id: string,
  meta: WatchlistMeta,
): Promise<void> {
  const existing = await requireGroup(db, userId, id);

  if (existing.isDefault) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'The default watchlist group cannot be deleted',
    });
  }

  const defaultGroup = await ensureDefaultGroup(db, audit, userId);

  await db.transaction(async (tx) => {
    const removedRows = await tx
      .select({ watchlistId: watchlistGroupItems.watchlistId })
      .from(watchlistGroupItems)
      .where(and(eq(watchlistGroupItems.userId, userId), eq(watchlistGroupItems.groupId, id)));
    const removedMemberships = removedRows.length;

    const primaryRows = await tx
      .select({ id: watchlist.id })
      .from(watchlist)
      .where(and(eq(watchlist.userId, userId), eq(watchlist.groupId, id)));
    const primaryIds = primaryRows.map((row) => row.id);

    const remainingByWatchlist = new Map<string, string[]>();
    if (primaryIds.length > 0) {
      const remainingRows = await tx
        .select({
          watchlistId: watchlistGroupItems.watchlistId,
          groupId: watchlistGroupItems.groupId,
        })
        .from(watchlistGroupItems)
        .innerJoin(watchlistGroups, eq(watchlistGroupItems.groupId, watchlistGroups.id))
        .where(
          and(
            eq(watchlistGroupItems.userId, userId),
            inArray(watchlistGroupItems.watchlistId, primaryIds),
            ne(watchlistGroupItems.groupId, id),
          ),
        )
        .orderBy(asc(watchlistGroups.sortOrder), asc(watchlistGroups.name));

      for (const row of remainingRows) {
        const groupIds = remainingByWatchlist.get(row.watchlistId);
        if (groupIds) groupIds.push(row.groupId);
        else remainingByWatchlist.set(row.watchlistId, [row.groupId]);
      }
    }

    await tx
      .delete(watchlistGroupItems)
      .where(and(eq(watchlistGroupItems.userId, userId), eq(watchlistGroupItems.groupId, id)));

    let movedToDefaultGroup = 0;
    let reassignedToOtherGroup = 0;

    for (const row of primaryRows) {
      const remaining = remainingByWatchlist.get(row.id) ?? [];
      const primaryGroupId =
        remaining.length === 0 || remaining.includes(defaultGroup.id)
          ? defaultGroup.id
          : remaining[0];

      if (remaining.length === 0) {
        await tx
          .insert(watchlistGroupItems)
          .values({ userId, watchlistId: row.id, groupId: defaultGroup.id })
          .onConflictDoNothing();
      }

      await tx
        .update(watchlist)
        .set({ groupId: primaryGroupId, updatedAt: new Date() })
        .where(eq(watchlist.id, row.id));

      if (primaryGroupId === defaultGroup.id) movedToDefaultGroup += 1;
      else reassignedToOtherGroup += 1;
    }

    await tx
      .delete(watchlistGroups)
      .where(and(eq(watchlistGroups.id, id), eq(watchlistGroups.userId, userId)));

    await audit.log(
      {
        userId,
        action: 'watchlist.group_deleted',
        entityType: 'watchlist_group',
        entityId: id,
        before: { name: existing.name, sortOrder: existing.sortOrder },
        after: {
          removedMemberships,
          movedToDefaultGroup,
          reassignedToOtherGroup,
          defaultGroupId: defaultGroup.id,
        },
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
      { executor: tx, strict: true },
    );
  });

  await swapTokens.refresh();
}

export async function ensureDefaultGroup(db: Database, audit: AuditService, userId: string) {
  const [existing] = await db
    .select()
    .from(watchlistGroups)
    .where(and(eq(watchlistGroups.userId, userId), eq(watchlistGroups.isDefault, true)))
    .limit(1);

  if (existing) return existing;

  const [created] = await db
    .insert(watchlistGroups)
    .values({
      userId,
      name: 'Избранное',
      sortOrder: 0,
      isDefault: true,
    })
    .onConflictDoNothing({ target: [watchlistGroups.userId, watchlistGroups.name] })
    .returning();

  if (created) {
    await audit.log(
      {
        userId,
        action: 'watchlist.group_created',
        entityType: 'watchlist_group',
        entityId: created.id,
        after: { name: created.name, sortOrder: created.sortOrder, isDefault: true },
      },
      { strict: true },
    );
    return created;
  }

  const [fallback] = await db
    .select()
    .from(watchlistGroups)
    .where(and(eq(watchlistGroups.userId, userId), eq(watchlistGroups.isDefault, true)))
    .limit(1);

  if (!fallback) throw new Error('Failed to ensure default watchlist group');
  return fallback;
}

export async function requireGroup(db: Database, userId: string, id: string) {
  const [group] = await db
    .select()
    .from(watchlistGroups)
    .where(and(eq(watchlistGroups.id, id), eq(watchlistGroups.userId, userId)))
    .limit(1);

  if (!group) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Watchlist group not found' });
  }

  return group;
}

export async function resolveMembershipGroups(
  db: Database,
  audit: AuditService,
  userId: string,
  input: { groupId?: string | null; groupIds?: string[] },
  preferredPrimaryGroupId?: string | null,
): Promise<{ primaryGroupId: string; groupIds: string[] }> {
  if (input.groupIds === undefined) {
    if (input.groupId) {
      const group = await requireGroup(db, userId, input.groupId);
      return { primaryGroupId: group.id, groupIds: [group.id] };
    }

    const defaultGroup = await ensureDefaultGroup(db, audit, userId);
    return { primaryGroupId: defaultGroup.id, groupIds: [defaultGroup.id] };
  }

  const groupIds = input.groupIds;
  if (groupIds.length === 0) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'At least one watchlist group is required',
    });
  }

  if (new Set(groupIds).size !== groupIds.length) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Watchlist groups must be unique',
    });
  }

  const groups: Array<typeof watchlistGroups.$inferSelect> = [];
  for (const groupId of groupIds) {
    groups.push(await requireGroup(db, userId, groupId));
  }

  const primaryGroup =
    groups.find((group) => group.isDefault) ??
    (preferredPrimaryGroupId
      ? groups.find((group) => group.id === preferredPrimaryGroupId)
      : undefined) ??
    groups[0];
  return {
    primaryGroupId: primaryGroup.id,
    groupIds,
  };
}

export async function replaceMemberships(
  tx: DbTransaction,
  userId: string,
  watchlistId: string,
  groupIds: string[],
): Promise<void> {
  await tx
    .delete(watchlistGroupItems)
    .where(
      and(eq(watchlistGroupItems.watchlistId, watchlistId), eq(watchlistGroupItems.userId, userId)),
    );

  if (groupIds.length === 0) return;

  await tx
    .insert(watchlistGroupItems)
    .values(groupIds.map((groupId) => ({ userId, watchlistId, groupId })));
}

export async function loadGroupIds(
  db: Database,
  watchlistIds: string[],
): Promise<Map<string, string[]>> {
  const groupIdsByWatchlist = new Map<string, string[]>();
  if (watchlistIds.length === 0) return groupIdsByWatchlist;

  const rows = await db
    .select({
      watchlistId: watchlistGroupItems.watchlistId,
      groupId: watchlistGroupItems.groupId,
    })
    .from(watchlistGroupItems)
    .innerJoin(watchlistGroups, eq(watchlistGroupItems.groupId, watchlistGroups.id))
    .where(inArray(watchlistGroupItems.watchlistId, watchlistIds))
    .orderBy(asc(watchlistGroups.sortOrder), asc(watchlistGroups.name));

  for (const row of rows) {
    const existing = groupIdsByWatchlist.get(row.watchlistId);
    if (existing) existing.push(row.groupId);
    else groupIdsByWatchlist.set(row.watchlistId, [row.groupId]);
  }

  return groupIdsByWatchlist;
}

function toGroupContract(
  row: typeof watchlistGroups.$inferSelect,
  entryCount: number,
): WatchlistGroup {
  return {
    id: row.id,
    name: row.name,
    sortOrder: row.sortOrder,
    isDefault: row.isDefault,
    entryCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
