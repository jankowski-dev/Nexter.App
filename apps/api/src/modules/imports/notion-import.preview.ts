import { ConflictException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { importRows, imports, type Database } from '@nexter/db';
import type { ImportRowStatus, ImportSummary, NotionImportRequest } from '@nexter/contracts';
import type { AuditService } from '../../shared/audit/audit.service';
import { NOTION, detectExisting, lockUser, type ImportMeta } from './notion-import.control';
import { parseNotionExport, payloadHash } from './notion-import.parser';

interface ImportRowSeed {
  entityType: 'source' | 'order' | 'transaction';
  sourceId: string;
  data: Record<string, unknown>;
  status: ImportRowStatus;
  error: string | null;
}

export async function previewImport(
  deps: { db: Database; audit: AuditService },
  userId: string,
  payload: NotionImportRequest,
  meta: ImportMeta,
): Promise<string> {
  const parsed = parseNotionExport(payload);
  const hash = payloadHash({
    source: payload.source,
    orders: payload.orders,
    transactions: payload.transactions,
  });

  return deps.db.transaction(async (tx) => {
    await lockUser(userId, tx);

    const [existing] = await tx
      .select()
      .from(imports)
      .where(
        and(eq(imports.userId, userId), eq(imports.source, NOTION), eq(imports.sourceHash, hash)),
      )
      .limit(1)
      .for('update');

    if (existing?.status === 'committed') {
      throw new ConflictException({
        code: 'CONFLICT',
        message: 'This Notion export has already been committed',
      });
    }

    const detection = await detectExisting(userId, parsed.parsed, tx);
    const summary: ImportSummary = {
      ...parsed.parsed.summary,
      counts: {
        ...parsed.parsed.summary.counts,
        newOrders: detection.newOrders,
        updatedOrders: detection.updatedOrders,
        skippedOrders: detection.skippedOrders,
        newTransactions: detection.newTransactions,
        skippedTransactions: detection.skippedTransactions,
        newAssets: detection.newAssets,
        reusedAssets: detection.reusedAssets,
      },
      warnings: [...parsed.parsed.summary.warnings, ...detection.warnings],
      errors: [...parsed.parsed.summary.errors, ...detection.errors],
    };

    const rowSeeds: ImportRowSeed[] = [
      ...parsed.parsed.source.map((row) => ({
        entityType: 'source' as const,
        sourceId: row.sourceId,
        data: row as unknown as Record<string, unknown>,
        status: 'pending' as const,
        error: null,
      })),
      ...parsed.parsed.orders.map((row) => {
        const decision = detection.orderDecisions.get(row.sourceId) ?? {
          status: 'pending',
          error: null,
        };

        return {
          entityType: 'order' as const,
          sourceId: row.sourceId,
          data: row as unknown as Record<string, unknown>,
          status: decision.status,
          error: decision.error,
        };
      }),
      ...parsed.parsed.transactions.map((row) => {
        const decision = detection.transactionDecisions.get(row.sourceId) ?? {
          status: 'pending',
          error: null,
        };

        return {
          entityType: 'transaction' as const,
          sourceId: row.sourceId,
          data: row as unknown as Record<string, unknown>,
          status: decision.status,
          error: decision.error,
        };
      }),
    ];

    let id: string;
    let action: string;

    if (existing) {
      await tx.delete(importRows).where(eq(importRows.importId, existing.id));
      await tx
        .update(imports)
        .set({
          status: 'preview',
          fileName: payload.fileName ?? null,
          summary,
          committedAt: null,
          rolledBackAt: null,
        })
        .where(eq(imports.id, existing.id));
      id = existing.id;
      action = 'import.notion_preview_refreshed';
    } else {
      const [created] = await tx
        .insert(imports)
        .values({
          userId,
          source: NOTION,
          status: 'preview',
          sourceHash: hash,
          fileName: payload.fileName ?? null,
          summary,
        })
        .returning({ id: imports.id });

      if (!created) throw new Error('Failed to create import preview');
      id = created.id;
      action = 'import.notion_previewed';
    }

    await tx.insert(importRows).values(
      rowSeeds.map((row) => ({
        importId: id,
        entityType: row.entityType,
        sourceId: row.sourceId,
        sourceHash: payloadHash(row.data),
        status: row.status,
        data: row.data,
        error: row.error,
      })),
    );

    await deps.audit.log(
      {
        userId,
        action,
        entityType: 'import',
        entityId: id,
        after: summary,
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
      { executor: tx, strict: true },
    );

    return id;
  });
}
