import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, exists, ilike, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import {
  assets,
  auditLog,
  chains,
  importRows,
  imports,
  watchlist,
  watchlistGroupItems,
  watchlistGroups,
  type Database,
  type DbTransaction,
} from '@nexter/db';
import type {
  WatchlistChartResponse,
  WatchlistCreateRequest,
  WatchlistEntry,
  WatchlistFromContractRequest,
  WatchlistGroup,
  WatchlistGroupCreateRequest,
  WatchlistGroupUpdateRequest,
  WatchlistGroupsResponse,
  WatchlistListQuery,
  WatchlistResponse,
  WatchlistTokenSearchQuery,
  WatchlistTokenSearchResult,
  WatchlistUpdateRequest,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { decimal } from '../../shared/money/decimal';
import { decodeCursor, encodeCursor, isUuid, makePage } from '../../shared/pagination/cursor';
import { MarketDataService } from '../market-data/market-data.service';
import { PricingService, type PriceQuote } from '../accounting/pricing.service';
import { SwapTokenRegistryService } from '../swap/swap-token-registry.service';
import { EMPTY_CHART_METRICS, chartMetricsFromHistory, type ChartMetrics } from './chart-metrics';
import { marketHistoryKey } from '../market-data/market-data.service';

interface WatchlistMeta {
  ip?: string;
  userAgent?: string;
}

function iconForAudit(value: string | null | undefined): string | null | undefined {
  if (value === undefined || value === null) return value;
  return value.startsWith('data:image/') ? `data:image;base64,${value.length} chars` : value;
}

interface SourceImportData {
  symbol?: unknown;
  description?: unknown;
  raw?: unknown;
}

/**
 * Cursors carry millisecond ISO dates; `timestamptz` stores microseconds.
 * Use the same truncated expression for ordering and the page predicate.
 */
const createdAtMs = sql`date_trunc('milliseconds', ${watchlist.createdAt})`;

@Injectable()
export class WatchlistService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly marketData: MarketDataService,
    private readonly pricing: PricingService,
    private readonly swapTokens: SwapTokenRegistryService,
  ) {}

  async chart(userId: string, id: string, days: number): Promise<WatchlistChartResponse> {
    const [row] = await this.db
      .select({
        assetId: assets.id,
        bscContractAddress: watchlist.bscContractAddress,
        ethereumContractAddress: watchlist.ethereumContractAddress,
        contractAddress: assets.contractAddress,
        coingeckoId: assets.coingeckoId,
        chainCode: chains.code,
      })
      .from(watchlist)
      .innerJoin(assets, eq(watchlist.assetId, assets.id))
      .innerJoin(chains, eq(assets.chainId, chains.id))
      .where(and(eq(watchlist.id, id), eq(watchlist.userId, userId)))
      .limit(1);

    if (!row) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Watchlist entry not found' });
    }

    const chainAddress =
      row.chainCode === 'bsc'
        ? row.bscContractAddress
        : row.chainCode === 'ethereum'
          ? row.ethereumContractAddress
          : null;

    if (days === 1 || days === 7) {
      const intraday = await this.marketData.getIntradayHistory(
        row.chainCode,
        chainAddress ?? row.contractAddress,
        row.coingeckoId,
        days * 24,
      );
      if (intraday.points.length >= 2) {
        return { days, source: intraday.source, granularity: 'hour', points: intraday.points };
      }
    }

    const history = await this.marketData.getPriceHistory(
      row.chainCode,
      chainAddress ?? row.contractAddress,
      row.coingeckoId,
      days,
    );

    if (history.points.length >= 2) {
      return { days, source: history.source, granularity: 'day', points: history.points };
    }

    const cutoff = Date.now() - days * 86_400_000;
    const manualPoints = (await this.pricing.list(row.assetId))
      .filter((price) => new Date(price.observedAt).getTime() >= cutoff)
      .map((price) => ({
        date: price.observedAt.slice(0, 10),
        priceUsd: price.priceUsd,
      }))
      .sort((left, right) => left.date.localeCompare(right.date))
      .slice(-days);

    if (manualPoints.length >= 2) {
      return { days, source: 'manual', granularity: 'day', points: manualPoints };
    }

    return { days, source: history.source, granularity: 'day', points: history.points };
  }

  async listGroups(userId: string): Promise<WatchlistGroupsResponse> {
    await this.ensureDefaultGroup(userId);

    const rows = await this.db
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
      groups: rows.map((row) => this.toGroupContract(row.group, Number(row.entryCount))),
    };
  }

  async createGroup(
    userId: string,
    input: WatchlistGroupCreateRequest,
    meta: WatchlistMeta,
  ): Promise<WatchlistGroup> {
    await this.ensureDefaultGroup(userId);

    const [maxRow] = await this.db
      .select({ max: sql<number>`coalesce(max(${watchlistGroups.sortOrder}), 0)::int` })
      .from(watchlistGroups)
      .where(eq(watchlistGroups.userId, userId));
    const sortOrder = input.sortOrder ?? Number(maxRow?.max ?? 0) + 1;

    const [created] = await this.db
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

    await this.audit.log(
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

    return this.toGroupContract(created, 0);
  }

  async updateGroup(
    userId: string,
    id: string,
    input: WatchlistGroupUpdateRequest,
    meta: WatchlistMeta,
  ): Promise<WatchlistGroup> {
    const existing = await this.requireGroup(userId, id);

    if (input.name && input.name !== existing.name) {
      const [duplicate] = await this.db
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

    const [updated] = await this.db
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

    await this.audit.log(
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

    return this.toGroupContract(updated, await this.countGroupEntries(userId, id));
  }

  private async countGroupEntries(userId: string, groupId: string): Promise<number> {
    const [row] = await this.db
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

  async deleteGroup(userId: string, id: string, meta: WatchlistMeta): Promise<void> {
    const existing = await this.requireGroup(userId, id);

    if (existing.isDefault) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'The default watchlist group cannot be deleted',
      });
    }

    const defaultGroup = await this.ensureDefaultGroup(userId);

    await this.db.transaction(async (tx) => {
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

      await this.audit.log(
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

    await this.swapTokens.refresh();
  }

  async searchToken(
    userId: string,
    query: WatchlistTokenSearchQuery,
  ): Promise<WatchlistTokenSearchResult> {
    return this.marketData.search(userId, query.chain, query.address);
  }

  async fetchIcon(url: string): Promise<{ body: Buffer; contentType: string }> {
    return this.marketData.fetchIcon(url);
  }

  async fromContract(
    userId: string,
    input: WatchlistFromContractRequest,
    meta: WatchlistMeta,
  ): Promise<WatchlistEntry> {
    const { asset } = await this.marketData.ensureAsset(userId, input.chain, input.address);
    const membership =
      input.groupIds !== undefined
        ? { groupIds: input.groupIds }
        : input.groupId !== undefined
          ? { groupId: input.groupId }
          : {};

    return this.create(
      userId,
      {
        assetId: asset.id,
        ...membership,
        thesis: input.thesis ?? null,
        tags: input.tags ?? [],
        twitterUrl: input.twitterUrl ?? null,
        websiteUrl: input.websiteUrl ?? null,
        investors: input.investors ?? [],
        priority: input.priority ?? 0,
      },
      meta,
    );
  }

  private async ensureDefaultGroup(userId: string) {
    const [existing] = await this.db
      .select()
      .from(watchlistGroups)
      .where(and(eq(watchlistGroups.userId, userId), eq(watchlistGroups.isDefault, true)))
      .limit(1);

    if (existing) return existing;

    const [created] = await this.db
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
      await this.audit.log(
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

    const [fallback] = await this.db
      .select()
      .from(watchlistGroups)
      .where(and(eq(watchlistGroups.userId, userId), eq(watchlistGroups.isDefault, true)))
      .limit(1);

    if (!fallback) throw new Error('Failed to ensure default watchlist group');
    return fallback;
  }

  private async requireGroup(userId: string, id: string) {
    const [group] = await this.db
      .select()
      .from(watchlistGroups)
      .where(and(eq(watchlistGroups.id, id), eq(watchlistGroups.userId, userId)))
      .limit(1);

    if (!group) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Watchlist group not found' });
    }

    return group;
  }

  private async resolveMembershipGroups(
    userId: string,
    input: { groupId?: string | null; groupIds?: string[] },
    preferredPrimaryGroupId?: string | null,
  ): Promise<{ primaryGroupId: string; groupIds: string[] }> {
    if (input.groupIds === undefined) {
      if (input.groupId) {
        const group = await this.requireGroup(userId, input.groupId);
        return { primaryGroupId: group.id, groupIds: [group.id] };
      }

      const defaultGroup = await this.ensureDefaultGroup(userId);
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
      groups.push(await this.requireGroup(userId, groupId));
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

  private async replaceMemberships(
    tx: DbTransaction,
    userId: string,
    watchlistId: string,
    groupIds: string[],
  ): Promise<void> {
    await tx
      .delete(watchlistGroupItems)
      .where(
        and(
          eq(watchlistGroupItems.watchlistId, watchlistId),
          eq(watchlistGroupItems.userId, userId),
        ),
      );

    if (groupIds.length === 0) return;

    await tx
      .insert(watchlistGroupItems)
      .values(groupIds.map((groupId) => ({ userId, watchlistId, groupId })));
  }

  async list(userId: string, query: WatchlistListQuery): Promise<WatchlistResponse> {
    await this.backfillFromNotion(userId);
    await this.ensureDefaultGroup(userId);

    const conditions = [eq(watchlist.userId, userId)];
    if (!query.includeArchived) conditions.push(isNull(watchlist.archivedAt));
    if (query.groupId) {
      const group = await this.requireGroup(userId, query.groupId);
      const membership = exists(
        this.db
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

    const rows = await this.db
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
      this.pricing.latestForAssets([...new Set(page.data.map((row) => row.entry.assetId))]),
      this.loadGroupIds(page.data.map((row) => row.entry.id)),
    ]);
    const historyByKey = await this.marketData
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
        this.toContract(
          row,
          priceByAsset.get(row.entry.assetId),
          groupIdsByWatchlist.get(row.entry.id) ?? [],
          chartMetricsByEntry.get(row.entry.id) ?? EMPTY_CHART_METRICS,
        ),
      ),
      page: { nextCursor: page.nextCursor, hasMore: page.hasMore },
    };
  }

  async create(
    userId: string,
    input: WatchlistCreateRequest,
    meta: WatchlistMeta,
  ): Promise<WatchlistEntry> {
    await this.requireAsset(input.assetId);
    const membership = await this.resolveMembershipGroups(userId, input);

    const [existing] = await this.db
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
      createdId = await this.db.transaction(async (tx) => {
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

        await this.replaceMemberships(tx, userId, created.id, membership.groupIds);

        await this.audit.log(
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

    return this.requireEntry(userId, createdId);
  }

  async update(
    userId: string,
    id: string,
    input: WatchlistUpdateRequest,
    meta: WatchlistMeta,
  ): Promise<WatchlistEntry> {
    const [existing] = await this.db
      .select()
      .from(watchlist)
      .where(and(eq(watchlist.id, id), eq(watchlist.userId, userId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Watchlist entry not found' });
    }

    const [existingAsset] = await this.db
      .select({ logoUrl: assets.logoUrl })
      .from(assets)
      .where(eq(assets.id, existing.assetId))
      .limit(1);

    const loadedGroupIds = (await this.loadGroupIds([id])).get(id) ?? [];
    // Direct-DB or legacy rows may not have membership rows yet; the legacy
    // primary is their effective membership for union and audit purposes.
    const existingGroupIds =
      loadedGroupIds.length > 0 ? loadedGroupIds : existing.groupId ? [existing.groupId] : [];

    let memberships: { primaryGroupId: string; groupIds: string[] } | null = null;

    if (input.groupIds !== undefined) {
      memberships = await this.resolveMembershipGroups(
        userId,
        { groupIds: input.groupIds },
        existing.groupId,
      );
    } else if (input.groupId !== undefined) {
      if (input.groupId === null) {
        const defaultGroup = await this.ensureDefaultGroup(userId);
        memberships = { primaryGroupId: defaultGroup.id, groupIds: [defaultGroup.id] };
      } else {
        const group = await this.requireGroup(userId, input.groupId);
        const defaultGroup = await this.ensureDefaultGroup(userId);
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

    await this.db.transaction(async (tx) => {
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
        await this.replaceMemberships(tx, userId, id, memberships.groupIds);
      }

      if (input.logoUrl !== undefined) {
        await tx
          .update(assets)
          .set({ logoUrl: input.logoUrl, updatedAt: new Date() })
          .where(eq(assets.id, existing.assetId));
      }

      await this.audit.log(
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

    await this.swapTokens.refresh();
    return this.requireEntry(userId, id);
  }

  async archive(userId: string, id: string, meta: WatchlistMeta): Promise<void> {
    const [existing] = await this.db
      .select()
      .from(watchlist)
      .where(and(eq(watchlist.id, id), eq(watchlist.userId, userId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Watchlist entry not found' });
    }

    await this.db.transaction(async (tx) => {
      const archivedAt = new Date();
      await tx
        .update(watchlist)
        .set({ archivedAt, updatedAt: archivedAt })
        .where(eq(watchlist.id, id));

      await this.audit.log(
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

  private async backfillFromNotion(userId: string): Promise<void> {
    const [alreadyBackfilled] = await this.db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(and(eq(auditLog.userId, userId), eq(auditLog.action, 'watchlist.backfilled')))
      .limit(1);

    if (alreadyBackfilled) return;

    const [importRow] = await this.db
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

    const sourceRows = await this.db
      .select()
      .from(importRows)
      .where(and(eq(importRows.importId, importRow.id), eq(importRows.entityType, 'source')));
    const [bsc] = await this.db.select().from(chains).where(eq(chains.code, 'bsc')).limit(1);

    if (!bsc || sourceRows.length === 0) return;

    const assetRows = await this.db.select().from(assets).where(eq(assets.chainId, bsc.id));
    const assetBySymbol = new Map(assetRows.map((asset) => [asset.symbol, asset]));
    const defaultGroup = await this.ensureDefaultGroup(userId);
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

    await this.db.transaction(async (tx) => {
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

      await this.audit.log(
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

  private async requireAsset(assetId: string): Promise<void> {
    const [asset] = await this.db.select().from(assets).where(eq(assets.id, assetId)).limit(1);
    if (!asset) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Asset not found' });
    }
  }

  private async requireEntry(userId: string, id: string): Promise<WatchlistEntry> {
    const [row] = await this.db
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
      this.pricing.latestForAssets([row.entry.assetId]),
      this.loadGroupIds([id]),
    ]);

    return this.toContract(
      row,
      priceByAsset.get(row.entry.assetId),
      groupIdsByWatchlist.get(id) ?? [],
      await this.chartMetrics(row),
    );
  }

  private async chartMetrics(row: {
    entry: typeof watchlist.$inferSelect;
    asset: typeof assets.$inferSelect;
    chainCode: string;
  }): Promise<ChartMetrics> {
    const chainAddress =
      row.chainCode === 'bsc'
        ? row.entry.bscContractAddress
        : row.chainCode === 'ethereum'
          ? row.entry.ethereumContractAddress
          : null;
    const history = await this.marketData
      .getCachedPriceHistory(
        row.chainCode,
        chainAddress ?? row.asset.contractAddress,
        row.asset.coingeckoId,
      )
      .catch(() => null);
    if (!history || history.points.length < 2) return EMPTY_CHART_METRICS;

    return chartMetricsFromHistory(history.points);
  }

  private async loadGroupIds(watchlistIds: string[]): Promise<Map<string, string[]>> {
    const groupIdsByWatchlist = new Map<string, string[]>();
    if (watchlistIds.length === 0) return groupIdsByWatchlist;

    const rows = await this.db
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

  private toGroupContract(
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

  private toContract(
    row: {
      entry: typeof watchlist.$inferSelect;
      asset: typeof assets.$inferSelect;
      chainCode: string;
    },
    quote: PriceQuote | undefined,
    groupIds: string[],
    chartMetrics: ChartMetrics = EMPTY_CHART_METRICS,
  ): WatchlistEntry {
    const latest = quote?.priceUsd ?? null;
    const change = quote?.change24hPct ?? null;
    const derivedPrevious =
      latest && change && decimal(change).gt(-100)
        ? decimal(latest)
            .div(decimal('1').plus(decimal(change).div(100)))
            .toFixed(8)
        : null;

    return {
      id: row.entry.id,
      asset: {
        id: row.asset.id,
        chainId: row.asset.chainId,
        chainCode: row.chainCode,
        symbol: row.asset.symbol,
        name: row.asset.name,
        decimals: row.asset.decimals,
        contractAddress: row.asset.contractAddress,
        coingeckoId: row.asset.coingeckoId,
        logoUrl: row.asset.logoUrl,
        isStablecoin: row.asset.isStablecoin,
        isCashEquivalent: row.asset.isCashEquivalent,
        isVerified: row.asset.isVerified,
      },
      groupId: row.entry.groupId,
      groupIds: groupIds.length > 0 ? groupIds : row.entry.groupId ? [row.entry.groupId] : [],
      logoUrl: row.asset.logoUrl,
      thesis: row.entry.thesis,
      tags: row.entry.tags,
      twitterUrl: row.entry.twitterUrl,
      websiteUrl: row.entry.websiteUrl,
      telegramUrl: row.entry.telegramUrl,
      discordUrl: row.entry.discordUrl,
      bscContractAddress: row.entry.bscContractAddress,
      ethereumContractAddress: row.entry.ethereumContractAddress,
      investors: row.entry.investors,
      priority: row.entry.priority,
      swapEnabled: row.entry.swapEnabled,
      archivedAt: row.entry.archivedAt?.toISOString() ?? null,
      createdAt: row.entry.createdAt.toISOString(),
      updatedAt: row.entry.updatedAt.toISOString(),
      priceUsd: latest,
      price24hAgoUsd: derivedPrevious,
      change24hPct: change,
      change7dPct: quote?.change7dPct ?? null,
      change30dPct: quote?.change30dPct ?? null,
      change90dPct: chartMetrics.change90dPct,
      change1yPct: quote?.change1yPct ?? null,
      marketCapUsd: quote?.marketCapUsd ?? null,
      sparkline: chartMetrics.sparkline,
      priceUpdatedAt: quote?.changedAt.toISOString() ?? null,
      priceFetchedAt: quote?.fetchedAt.toISOString() ?? null,
      priceSource: quote?.source ?? null,
    };
  }
}
