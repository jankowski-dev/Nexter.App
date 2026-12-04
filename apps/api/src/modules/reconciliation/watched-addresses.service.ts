import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { watchedAddresses, type Database } from '@nexter/db';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';

export type WatchedAddress = typeof watchedAddresses.$inferSelect;

@Injectable()
export class WatchedAddressesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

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
        set: { label, enabled: true, updatedAt: new Date() },
      })
      .returning();

    if (!row) throw new Error('Failed to register watched address');

    await this.audit.log(
      {
        userId,
        action: 'reconciliation.address_upserted',
        entityType: 'watched_address',
        entityId: row.id,
        before: existing
          ? { enabled: existing.enabled, label: existing.label }
          : null,
        after: { chain, address: normalized, label, enabled: true },
      },
      { strict: true },
    );

    return row;
  }
}
