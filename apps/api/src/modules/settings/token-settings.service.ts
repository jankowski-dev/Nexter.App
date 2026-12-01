import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { tokenSettings, watchlistGroups, type Database, type DbExecutor } from '@nexter/db';
import type { TokenSettings, UpdateTokenSettingsRequest } from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';

interface TokenSettingsMeta {
  ip?: string;
  userAgent?: string;
}

export interface EffectiveTokenGroup {
  id: string;
  name: string;
}

@Injectable()
export class TokenSettingsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async get(userId: string, executor: DbExecutor = this.db): Promise<TokenSettings> {
    const [row] = await executor
      .select({ buyGroupId: tokenSettings.buyGroupId, robotGroupId: tokenSettings.robotGroupId })
      .from(tokenSettings)
      .where(eq(tokenSettings.userId, userId))
      .limit(1);

    return {
      buyGroupId: row?.buyGroupId ?? null,
      robotGroupId: row?.robotGroupId ?? null,
    };
  }

  async update(
    userId: string,
    input: UpdateTokenSettingsRequest,
    meta: TokenSettingsMeta,
  ): Promise<TokenSettings> {
    await this.db.transaction(async (tx) => {
      const before = await this.get(userId, tx);

      if (input.buyGroupId) await this.requireGroup(userId, input.buyGroupId, tx);
      if (input.robotGroupId) await this.requireGroup(userId, input.robotGroupId, tx);

      const after: TokenSettings = {
        buyGroupId: input.buyGroupId !== undefined ? input.buyGroupId : before.buyGroupId,
        robotGroupId: input.robotGroupId !== undefined ? input.robotGroupId : before.robotGroupId,
      };

      await tx
        .insert(tokenSettings)
        .values({ userId, ...after })
        .onConflictDoUpdate({
          target: tokenSettings.userId,
          set: { ...after, updatedAt: new Date() },
        });

      await this.audit.log(
        {
          userId,
          action: 'settings.token_groups_updated',
          entityType: 'token_settings',
          entityId: userId,
          before,
          after,
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
    });

    return this.get(userId);
  }

  async effectiveBuyGroup(
    userId: string,
    executor: DbExecutor = this.db,
  ): Promise<EffectiveTokenGroup | null> {
    return this.effectiveGroup(userId, 'buyGroupId', executor);
  }

  async effectiveRobotGroup(
    userId: string,
    executor: DbExecutor = this.db,
  ): Promise<EffectiveTokenGroup | null> {
    return this.effectiveGroup(userId, 'robotGroupId', executor);
  }

  private async requireGroup(
    userId: string,
    groupId: string,
    executor: DbExecutor = this.db,
  ): Promise<void> {
    const [group] = await executor
      .select({ id: watchlistGroups.id })
      .from(watchlistGroups)
      .where(and(eq(watchlistGroups.id, groupId), eq(watchlistGroups.userId, userId)))
      .limit(1);

    if (!group) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Watchlist group not found' });
    }
  }

  private async effectiveGroup(
    userId: string,
    key: 'buyGroupId' | 'robotGroupId',
    executor: DbExecutor,
  ): Promise<EffectiveTokenGroup | null> {
    const current = await this.get(userId, executor);
    const configuredId = current[key];

    if (configuredId) {
      const [configured] = await executor
        .select({ id: watchlistGroups.id, name: watchlistGroups.name })
        .from(watchlistGroups)
        .where(and(eq(watchlistGroups.id, configuredId), eq(watchlistGroups.userId, userId)))
        .limit(1);

      if (configured) return configured;
    }

    const [fallback] = await executor
      .select({ id: watchlistGroups.id, name: watchlistGroups.name })
      .from(watchlistGroups)
      .where(and(eq(watchlistGroups.userId, userId), eq(watchlistGroups.isDefault, true)))
      .limit(1);

    return fallback ?? null;
  }
}
