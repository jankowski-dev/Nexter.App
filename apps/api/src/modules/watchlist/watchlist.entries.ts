import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type {
  WatchlistCreateRequest,
  WatchlistEntry,
  WatchlistListQuery,
  WatchlistResponse,
  WatchlistUpdateRequest,
} from '@nexter/contracts';
import {
  assets,
  auditLog,
  chains,
  importRows,
  imports,
  watchlist,
  watchlistGroupItems,
  type Database,
} from '@nexter/db';
import { and, desc, eq, exists, ilike, isNull, lt, or } from 'drizzle-orm';
import type { AuditService } from '../../shared/audit/audit.service';
import { decodeCursor, encodeCursor, isUuid, makePage } from '../../shared/pagination/cursor';
import type { PricingService } from '../accounting/pricing.service';
import { marketHistoryKey, type MarketDataService } from '../market-data/market-data.service';
import type { SwapTokenRegistryService } from '../swap/swap-token-registry.service';
import { EMPTY_CHART_METRICS, chartMetricsFromHistory, type ChartMetrics } from './chart-metrics';
import { chartMetrics } from './watchlist.chart';
import {
  ensureDefaultGroup,
  loadGroupIds,
  replaceMemberships,
  requireGroup,
  resolveMembershipGroups,
} from './watchlist.groups';
import { createdAtMs, iconForAudit, toContract, type WatchlistMeta } from './watchlist.shared';

interface SourceImportData {
  symbol?: unknown;
  description?: unknown;
  raw?: unknown;
}

export async function list(
  db: Database,
  audit: AuditService,
  marketData: MarketDataService,
  pricing: PricingService,
  userId: string,
  query: WatchlistListQuery,
): Promise<WatchlistResponse> {
  await backfillFromNotion(db, audit, userId);
  await ensureDefaultGroup(db, audit, userId);

  const conditions = [eq(watchlist.userId, userId)];
  if (!query.includeArchived) conditions.push(isNull(watchlist.archivedAt));
  if (query.groupId) {
    const group = await requireGroup(db, userId, query.groupId);
    const membership = exists(
      db
        .select({ id: watchlistGroupItems.id })
        .from(watchlistGroupItems)
        .where(
          and(
            eq(watchlistGroupItems.userId, userId),
            eq(watchlistGroupItems.watchlistId, watchlist.id),
            eq(watchlistGroupItems.groupId, group.id),
          ),
        ),
    );
    conditions.push(group.isDefault ? or(membership, isNull(watchlist.groupId))! : membership);
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(or(ilike(assets.symbol, pattern), ilike(assets.name, pattern))!);
  }
  if (query.cursor) {
    const cursor = decodeCursor<{
      createdAt: string;
      id: string;
    }>(query.cursor);

    if (
      typeof cursor.createdAt !== 'string' ||
      !isUuid(cursor.id) ||
      Number.isNaN(new Date(cursor.createdAt).getTime())
    ) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Invalid pagination cursor',
      });
    }

    const cursorDate = new Date(cursor.createdAt);
    conditions.push(
      or(
        lt(createdAtMs, cursorDate),
        and(eq(createdAtMs, cursorDate), lt(watchlist.id, cursor.id)),
      )!,
    );
  }

  const rows = await db
    .select({ entry: watchlist, asset: assets, chainCode: chains.code })
    .from(watchlist)
    .innerJoin(assets, eq(watchlist.assetId, assets.id))
    .innerJoin(chains, eq(assets.chainId, chains.id))
    .where(and(...conditions))
    .orderBy(desc(createdAtMs), desc(watchlist.id))
    .limit(query.limit + 1);
  const page = makePage(rows, query.limit, (row) =>
    encodeCursor({
      createdAt: row.entry.createdAt.toISOString(),
      id: row.entry.id,
    }),
  );
  const [priceByAsset, groupIdsByWatchlist] = await Promise.all([
    pricing.latestForAssets([...new Set(page.data.map((row) => row.entry.assetId))]),
    loadGroupIds(
      db,
      page.data.map((row) => row.entry.id),
    ),
  ]);
  const historyByKey = await marketData
    .getCachedPriceHistories(
      page.data.map((row) => {
        const chainAddress =
          row.chainCode === 'bsc'
            ? row.entry.bscContractAddress
            : row.chainCode === 'ethereum'
              ? row.entry.ethereumContractAddress
              : null;
        return {
          chainCode: row.chainCode,
          contractAddress: chainAddress ?? row.asset.contractAddress,
          coingeckoId: row.asset.coingeckoId,
        };
      }),
    )
    .catch(() => new Map());
  const chartMetricsByEntry = new Map<string, ChartMetrics>();
  for (const row of page.data) {
    const chainAddress =
      row.chainCode === 'bsc'
        ? row.entry.bscContractAddress
        : row.chainCode === 'ethereum'
          ? row.entry.ethereumContractAddress
          : null;
    const history = historyByKey.get(
      marketHistoryKey(
        row.chainCode,
        chainAddress ?? row.asset.contractAddress,
        row.asset.coingeckoId,
      ),
    );
    chartMetricsByEntry.set(
      row.entry.id,
      history && history.points.length >= 2
        ? chartMetricsFromHistory(history.points)
        : EMPTY_CHART_METRICS,
    );
  }

  return {
    data: page.data.map((row) =>
      toContract(
        row,
        priceByAsset.get(row.entry.assetId),
        groupIdsByWatchlist.get(row.entry.id) ?? [],
        chartMetricsByEntry.get(row.entry.id) ?? EMPTY_CHART_METRICS,
      ),
    ),
    page: { nextCursor: page.nextCursor, hasMore: page.hasMore },
  };
}

export async function create(
  db: Database,
  audit: AuditService,
  marketData: MarketDataService,
  pricing: PricingService,
  userId: string,
  input: WatchlistCreateRequest,
  meta: WatchlistMeta,
): Promise<WatchlistEntry> {
  await requireAsset(db, input.assetId);
  const membership = await resolveMembershipGroups(db, audit, userId, input);

  const [existing] = await db
    .select()
    .from(watchlist)
    .where(and(eq(watchlist.userId, userId), eq(watchlist.assetId, input.assetId)))
    .limit(1);

  if (existing) {
    throw new ConflictException({
      code: 'CONFLICT',
      message: 'Asset is already in the watchlist',
    });
  }

  let createdId: string;

  try {
    createdId = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(watchlist)
        .values({
          userId,
          assetId: input.assetId,
          groupId: membership.primaryGroupId,
          thesis: input.thesis ?? null,
          tags: input.tags ?? [],
          twitterUrl: input.twitterUrl ?? null,
          websiteUrl: input.websiteUrl ?? null,
          telegramUrl: input.telegramUrl ?? null,
          discordUrl: input.discordUrl ?? null,
          bscContractAddress: input.bscContractAddress ?? null,
          ethereumContractAddress: input.ethereumContractAddress ?? null,
          investors: input.investors ?? [],
          priority: input.priority ?? 0,
          swapEnabled: input.swapEnabled ?? false,
        })
        .returning({ id: watchlist.id });

      if (!created) throw new Error('Failed to create watchlist entry');

      await replaceMemberships(tx, userId, created.id, membership.groupIds);

      await audit.log(
        {
          userId,
          action: 'watchlist.created',
          entityType: 'watchlist',
          entityId: created.id,
          after: { ...input, groupId: membership.primaryGroupId, groupIds: membership.groupIds },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return created.id;
    });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === '23505'
    ) {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'Asset is already in the watchlist',
      });
    }
    throw error;
  }

  return requireEntry(db, marketData, pricing, userId, createdId);
}

export async function update(
  db: Database,
  audit: AuditService,
  marketData: MarketDataService,
  pricing: PricingService,
  swapTokens: SwapTokenRegistryService,
  userId: string,
  id: string,
  input: WatchlistUpdateRequest,
  meta: WatchlistMeta,
): Promise<WatchlistEntry> {
  const [existing] = await db
    .select()
    .from(watchlist)
    .where(and(eq(watchlist.id, id), eq(watchlist.userId, userId)))
    .limit(1);

  if (!existing) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Watchlist entry not found' });
  }

  const [existingAsset] = await db
    .select({ logoUrl: assets.logoUrl })
    .from(assets)
    .where(eq(assets.id, existing.assetId))
    .limit(1);

  const loadedGroupIds = (await loadGroupIds(db, [id])).get(id) ?? [];
  // Direct-DB or legacy rows may not have membership rows yet; the legacy
  // primary is their effective membership for union and audit purposes.
  const existingGroupIds =
    loadedGroupIds.length > 0 ? loadedGroupIds : existing.groupId ? [existing.groupId] : [];

  let memberships: { primaryGroupId: string; groupIds: string[] } | null = null;

  if (input.groupIds !== undefined) {
    memberships = await resolveMembershipGroups(
      db,
      audit,
      userId,
      { groupIds: input.groupIds },
      existing.groupId,
    );
  } else if (input.groupId !== undefined) {
    if (input.groupId === null) {
      const defaultGroup = await ensureDefaultGroup(db, audit, userId);
      memberships = { primaryGroupId: defaultGroup.id, groupIds: [defaultGroup.id] };
    } else {
      const group = await requireGroup(db, userId, input.groupId);
      const defaultGroup = await ensureDefaultGroup(db, audit, userId);
      const targetGroupIds = existingGroupIds.includes(group.id)
        ? existingGroupIds
        : [...existingGroupIds, group.id];
      memberships = {
        primaryGroupId: targetGroupIds.includes(defaultGroup.id) ? defaultGroup.id : group.id,
        groupIds: targetGroupIds,
      };
    }
  }

  const nextGroupIds = memberships ? memberships.groupIds : existingGroupIds;

  await db.transaction(async (tx) => {
    await tx
      .update(watchlist)
      .set({
        groupId: memberships ? memberships.primaryGroupId : existing.groupId,
        thesis: input.thesis !== undefined ? input.thesis : existing.thesis,
        tags: input.tags !== undefined ? input.tags : existing.tags,
        twitterUrl: input.twitterUrl !== undefined ? input.twitterUrl : existing.twitterUrl,
        websiteUrl: input.websiteUrl !== undefined ? input.websiteUrl : existing.websiteUrl,
        telegramUrl: input.telegramUrl !== undefined ? input.telegramUrl : existing.telegramUrl,
        discordUrl: input.discordUrl !== undefined ? input.discordUrl : existing.discordUrl,
        bscContractAddress:
          input.bscContractAddress !== undefined
            ? input.bscContractAddress
            : existing.bscContractAddress,
        ethereumContractAddress:
          input.ethereumContractAddress !== undefined
            ? input.ethereumContractAddress
            : existing.ethereumContractAddress,
        investors: input.investors !== undefined ? input.investors : existing.investors,
        priority: input.priority !== undefined ? input.priority : existing.priority,
        swapEnabled: input.swapEnabled !== undefined ? input.swapEnabled : existing.swapEnabled,
        archivedAt:
          input.archived === undefined ? existing.archivedAt : input.archived ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(watchlist.id, id));

    if (memberships) {
      await replaceMemberships(tx, userId, id, memberships.groupIds);
    }

    if (input.logoUrl !== undefined) {
      await tx
        .update(assets)
        .set({ logoUrl: input.logoUrl, updatedAt: new Date() })
        .where(eq(assets.id, existing.assetId));
    }

    await audit.log(
      {
        userId,
        action: 'watchlist.updated',
        entityType: 'watchlist',
        entityId: id,
        before: {
          ...existing,
          groupIds: existingGroupIds,
          logoUrl: iconForAudit(existingAsset?.logoUrl ?? null),
        },
        after: {
          ...input,
          groupIds: nextGroupIds,
          ...(memberships ? { groupId: memberships.primaryGroupId } : {}),
          ...(input.logoUrl !== undefined ? { logoUrl: iconForAudit(input.logoUrl) } : {}),
        },
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
      { executor: tx, strict: true },
    );
  });

  await swapTokens.refresh();
  return requireEntry(db, marketData, pricing, userId, id);
}

export async function archive(
  db: Database,
  audit: AuditService,
  userId: string,
  id: string,
  meta: WatchlistMeta,
): Promise<void> {
  const [existing] = await db
    .select()
    .from(watchlist)
    .where(and(eq(watchlist.id, id), eq(watchlist.userId, userId)))
    .limit(1);

  if (!existing) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Watchlist entry not found' });
  }

  await db.transaction(async (tx) => {
    const archivedAt = new Date();
    await tx
      .update(watchlist)
      .set({ archivedAt, updatedAt: archivedAt })
      .where(eq(watchlist.id, id));

    await audit.log(
      {
        userId,
        action: 'watchlist.archived',
        entityType: 'watchlist',
        entityId: id,
        before: { archivedAt: existing.archivedAt },
        after: { archivedAt: archivedAt.toISOString() },
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
      { executor: tx, strict: true },
    );
  });
}

async function backfillFromNotion(
  db: Database,
  audit: AuditService,
  userId: string,
): Promise<void> {
  const [alreadyBackfilled] = await db
    .select({ id: auditLog.id })
    .from(auditLog)
    .where(and(eq(auditLog.userId, userId), eq(auditLog.action, 'watchlist.backfilled')))
    .limit(1);

  if (alreadyBackfilled) return;

  const [importRow] = await db
    .select()
    .from(imports)
    .where(
      and(
        eq(imports.userId, userId),
        eq(imports.source, 'notion'),
        eq(imports.status, 'committed'),
      ),
    )
    .orderBy(desc(imports.committedAt))
    .limit(1);

  if (!importRow) return;

  const sourceRows = await db
    .select()
    .from(importRows)
    .where(and(eq(importRows.importId, importRow.id), eq(importRows.entityType, 'source')));
  const [bsc] = await db.select().from(chains).where(eq(chains.code, 'bsc')).limit(1);

  if (!bsc || sourceRows.length === 0) return;

  const assetRows = await db.select().from(assets).where(eq(assets.chainId, bsc.id));
  const assetBySymbol = new Map(assetRows.map((asset) => [asset.symbol, asset]));
  const defaultGroup = await ensureDefaultGroup(db, audit, userId);
  const values: Array<{
    userId: string;
    assetId: string;
    groupId: string;
    thesis: string | null;
    tags: string[];
  }> = [];

  for (const row of sourceRows) {
    const data = row.data as unknown as SourceImportData;
    const symbol = typeof data.symbol === 'string' ? data.symbol : null;
    const asset = symbol ? assetBySymbol.get(symbol) : undefined;
    if (!asset) continue;

    const raw =
      data.raw && typeof data.raw === 'object' && !Array.isArray(data.raw)
        ? (data.raw as Record<string, unknown>)
        : {};
    const tags: string[] = [];
    for (const [key, label] of [
      ['Топ', 'Топ'],
      ['Дашбоард', 'Дашбоард'],
      ['Дашборд', 'Дашбоард'],
      ['П-Мкап', 'П-Мкап'],
    ] as const) {
      const value = raw[key];
      if (
        typeof value === 'string' &&
        !value.startsWith('formulaResult://') &&
        !['Нет', 'No', 'false'].includes(value)
      ) {
        tags.push(label);
      }
    }

    values.push({
      userId,
      assetId: asset.id,
      groupId: defaultGroup.id,
      thesis: typeof data.description === 'string' ? data.description : null,
      tags,
    });
  }

  if (values.length === 0) return;

  await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(watchlist)
      .values(values)
      .onConflictDoNothing()
      .returning({ id: watchlist.id });

    if (inserted.length > 0) {
      await tx
        .insert(watchlistGroupItems)
        .values(
          inserted.map((row) => ({
            userId,
            watchlistId: row.id,
            groupId: defaultGroup.id,
          })),
        )
        .onConflictDoNothing();
    }

    await audit.log(
      {
        userId,
        action: 'watchlist.backfilled',
        entityType: 'watchlist',
        after: { count: inserted.length, importId: importRow.id },
      },
      { executor: tx, strict: true },
    );
  });
}

async function requireAsset(db: Database, assetId: string): Promise<void> {
  const [asset] = await db.select().from(assets).where(eq(assets.id, assetId)).limit(1);
  if (!asset) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Asset not found' });
  }
}

async function requireEntry(
  db: Database,
  marketData: MarketDataService,
  pricing: PricingService,
  userId: string,
  id: string,
): Promise<WatchlistEntry> {
  const [row] = await db
    .select({ entry: watchlist, asset: assets, chainCode: chains.code })
    .from(watchlist)
    .innerJoin(assets, eq(watchlist.assetId, assets.id))
    .innerJoin(chains, eq(assets.chainId, chains.id))
    .where(and(eq(watchlist.id, id), eq(watchlist.userId, userId)))
    .limit(1);

  if (!row) {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Watchlist entry not found' });
  }

  const [priceByAsset, groupIdsByWatchlist] = await Promise.all([
    pricing.latestForAssets([row.entry.assetId]),
    loadGroupIds(db, [id]),
  ]);

  return toContract(
    row,
    priceByAsset.get(row.entry.assetId),
    groupIdsByWatchlist.get(id) ?? [],
    await chartMetrics(marketData, row),
  );
}
