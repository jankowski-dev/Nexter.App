import { ConflictException, NotFoundException } from '@nestjs/common';
import { and, eq, gt, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import {
  importRows,
  imports,
  lotConsumptions,
  lots,
  prices,
  tradeDetails,
  tradeGroups,
  transactions,
  type Database,
  type TradeGroupStatus,
} from '@nexter/db';
import type { AuditService } from '../../shared/audit/audit.service';
import { amountString, decimal, usdString } from '../../shared/money/decimal';
import { lockUser, type ImportMeta } from './notion-import.control';

export async function rollbackImport(
  deps: { db: Database; audit: AuditService },
  userId: string,
  importId: string,
  meta: ImportMeta,
): Promise<void> {
  await deps.db.transaction(async (tx) => {
    await lockUser(userId, tx);

    const [importRecord] = await tx
      .select()
      .from(imports)
      .where(and(eq(imports.id, importId), eq(imports.userId, userId)))
      .limit(1)
      .for('update');

    if (!importRecord) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Import not found' });
    }
    if (importRecord.status !== 'committed') {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'Only committed imports can be rolled back',
      });
    }
    if (!importRecord.committedAt) {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'Import has no commit timestamp',
      });
    }

    const [laterImport] = await tx
      .select({ id: imports.id })
      .from(imports)
      .where(
        and(
          eq(imports.userId, userId),
          ne(imports.id, importId),
          eq(imports.status, 'committed'),
          gt(imports.committedAt, importRecord.committedAt),
        ),
      )
      .limit(1);

    if (laterImport) {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'A later import exists; a compensating reversal is required',
      });
    }

    const [laterTransaction] = await tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          gt(transactions.createdAt, importRecord.committedAt),
          or(isNull(transactions.importId), ne(transactions.importId, importId)),
        ),
      )
      .limit(1);

    if (laterTransaction) {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'Later ledger activity exists; a compensating reversal is required',
      });
    }

    const imported = await tx
      .select()
      .from(transactions)
      .where(and(eq(transactions.userId, userId), eq(transactions.importId, importId)))
      .for('update');
    const ids = imported.map((row) => row.id);
    const createdGroupIds = [
      ...new Set(
        imported
          .filter((row) => row.subtype === 'buy')
          .map((row) => row.tradeGroupId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const updatedGroupIds = [
      ...new Set(
        imported
          .filter((row) => row.subtype === 'sell')
          .map((row) => row.tradeGroupId)
          .filter((id): id is string => typeof id === 'string' && !createdGroupIds.includes(id)),
      ),
    ];

    if (ids.length > 0) {
      const consumptions = await tx
        .select()
        .from(lotConsumptions)
        .where(inArray(lotConsumptions.disposalTransactionId, ids))
        .for('update');

      for (const consumption of consumptions) {
        const [lot] = await tx
          .select()
          .from(lots)
          .where(eq(lots.id, consumption.lotId))
          .limit(1)
          .for('update');

        if (!lot) continue;

        await tx
          .update(lots)
          .set({
            remainingAmount: amountString(decimal(lot.remainingAmount).plus(consumption.amount)),
            remainingCostBasisUsd: usdString(
              decimal(lot.remainingCostBasisUsd).plus(consumption.costBasisUsd),
            ),
          })
          .where(eq(lots.id, lot.id));
      }

      await tx.delete(lotConsumptions).where(inArray(lotConsumptions.disposalTransactionId, ids));

      await tx.delete(lots).where(inArray(lots.acquisitionTransactionId, ids));
      await tx.delete(tradeDetails).where(inArray(tradeDetails.transactionId, ids));
      await tx.delete(transactions).where(inArray(transactions.id, ids));
    }

    if (createdGroupIds.length > 0) {
      await tx.delete(tradeGroups).where(inArray(tradeGroups.id, createdGroupIds));
    }

    for (const groupId of updatedGroupIds) {
      const [totals] = await tx
        .select({
          total: sql<string>`coalesce(sum(${lots.amount}), 0)::text`,
          remaining: sql<string>`coalesce(sum(${lots.remainingAmount}), 0)::text`,
        })
        .from(lots)
        .where(eq(lots.tradeGroupId, groupId));

      const total = decimal(totals?.total ?? '0');
      const remaining = decimal(totals?.remaining ?? '0');
      const status = remaining.isZero() ? 'closed' : remaining.lt(total) ? 'partial' : 'open';

      await tx
        .update(tradeGroups)
        .set({
          status,
          closedAt: status === 'closed' ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(tradeGroups.id, groupId));
    }

    const orderRows = await tx
      .select()
      .from(importRows)
      .where(and(eq(importRows.importId, importId), eq(importRows.entityType, 'order')));
    const previousGroupStates = new Map<
      string,
      { status: TradeGroupStatus; closedAt: string | null }
    >();

    for (const row of orderRows) {
      const groupId = row.metadata.groupId;
      const previousGroupStatus = row.metadata.previousGroupStatus;

      if (typeof groupId === 'string' && typeof previousGroupStatus === 'string') {
        previousGroupStates.set(groupId, {
          status: previousGroupStatus as TradeGroupStatus,
          closedAt:
            typeof row.metadata.previousGroupClosedAt === 'string'
              ? row.metadata.previousGroupClosedAt
              : null,
        });
      }
    }

    for (const [groupId, state] of previousGroupStates) {
      if (createdGroupIds.includes(groupId)) continue;

      await tx
        .update(tradeGroups)
        .set({
          status: state.status,
          closedAt: state.closedAt ? new Date(state.closedAt) : null,
          updatedAt: new Date(),
        })
        .where(eq(tradeGroups.id, groupId));
    }

    await tx.delete(prices).where(eq(prices.importId, importId));

    await tx
      .update(importRows)
      .set({ status: 'rolled_back', transactionId: null })
      .where(
        and(eq(importRows.importId, importId), inArray(importRows.status, ['imported', 'updated'])),
      );

    await tx
      .update(imports)
      .set({ status: 'rolled_back', rolledBackAt: new Date() })
      .where(eq(imports.id, importId));

    await deps.audit.log(
      {
        userId,
        action: 'import.notion_rolled_back',
        entityType: 'import',
        entityId: importId,
        after: {
          transactions: ids.length,
          groupsDeleted: createdGroupIds.length,
          groupsRestored: previousGroupStates.size,
        },
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
      { executor: tx, strict: true },
    );
  });
}
