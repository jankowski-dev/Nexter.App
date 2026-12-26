import type { Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { swapEvents, swapOrders, type Database, type SwapOrder } from '@nexter/db';
import { AuditService } from '../../../shared/audit/audit.service';
import type { SwapMeta } from './shared';

export class SwapBuildFailureRecorder {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    private readonly logger: Logger,
  ) {}

  async recordBuildFailure(order: SwapOrder, code: string, meta: SwapMeta): Promise<void> {
    const bounded = code.replaceAll(/[^A-Z0-9_]/g, '_').slice(0, 64);
    this.logger.warn(`Swap ${order.id} build failed: ${bounded}`);

    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({
          errors: [...order.errors, bounded].slice(-20),
          updatedAt: new Date(),
        })
        .where(and(eq(swapOrders.id, order.id), eq(swapOrders.userId, order.userId)))
        .returning({ id: swapOrders.id });

      if (!row) return;

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'build_failed',
        payload: { code: bounded },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.build_failed',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: order.status },
          after: { status: order.status, code: bounded },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
    });
  }
}
