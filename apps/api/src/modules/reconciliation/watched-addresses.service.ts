import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { watchedAddresses, type Database } from '@nexter/db';
import { AuditService } from '../../shared/audit/audit.service';
import { env } from '../../shared/config/env';
import { DB } from '../../shared/db/db.module';

export type WatchedAddress = typeof watchedAddresses.$inferSelect;

export interface IndexerCoverage {
  lastIndexedBlock: number | null;
  lastIndexedAt: Date | null;
  lastIndexError: string | null;
  healthy: boolean;
}

@Injectable()
export class WatchedAddressesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async coverage(userId: string, chain: string, address: string): Promise<IndexerCoverage> {
    const [row] = await this.db
      .select()
      .from(watchedAddresses)
      .where(
        and(
          eq(watchedAddresses.userId, userId),
          eq(watchedAddresses.chain, chain),
          eq(watchedAddresses.address, address.toLowerCase()),
          eq(watchedAddresses.enabled, true),
        ),
      )
      .limit(1);

    if (!row) {
      return { lastIndexedBlock: null, lastIndexedAt: null, lastIndexError: null, healthy: false };
    }

    const freshAfter = Date.now() - 2 * env.RECONCILIATION_INDEX_INTERVAL_SECONDS * 1000;
    const healthy =
      row.lastIndexedAt !== null &&
      row.lastIndexedAt.getTime() >= freshAfter &&
      row.lastIndexError === null;

    return {
      lastIndexedBlock: row.lastIndexedBlock,
      lastIndexedAt: row.lastIndexedAt,
      lastIndexError: row.lastIndexError,
      healthy,
    };
  }

  /**
   * The reconciler can only see a wallet that is explicitly watched. Build
   * calls this before signing so a new wallet cannot silently blind recovery.
   */
  async ensure(
    userId: string,
    chain: string,
    address: string,
    label = 'KyberSwap wallet',
  ): Promise<WatchedAddress> {
    const normalized = address.toLowerCase();
    const [existing] = await this.db
      .select()
      .from(watchedAddresses)
      .where(
        and(
          eq(watchedAddresses.userId, userId),
          eq(watchedAddresses.chain, chain),
          eq(watchedAddresses.address, normalized),
        ),
      )
      .limit(1);

    if (existing?.enabled && existing.label === label) {
      return existing;
    }

    const [row] = await this.db
      .insert(watchedAddresses)
      .values({
        userId,
        chain,
        address: normalized,
        label,
        enabled: true,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [watchedAddresses.userId, watchedAddresses.chain, watchedAddresses.address],
        set: {
          enabled: true,
          updatedAt: new Date(),
          ...(existing?.label ? {} : { label }),
        },
      })
      .returning();

    if (!row) throw new Error('Failed to register watched address');

    await this.audit.log(
      {
        userId,
        action: 'reconciliation.address_upserted',
        entityType: 'watched_address',
        entityId: row.id,
        before: existing ? { enabled: existing.enabled, label: existing.label } : null,
        after: { chain, address: normalized, label: row.label, enabled: true },
      },
      { strict: true },
    );

    return row;
  }
}
