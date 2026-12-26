import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, desc, eq, gt, inArray, lt, ne, or } from 'drizzle-orm';
import { swapEvents, swapOrders, type Database } from '@nexter/db';
import type {
  SwapOrderDetail,
  SwapOrdersQuery,
  SwapOrdersResponse,
  SwapSubmitRequest,
} from '@nexter/contracts';
import type { AuthContext } from '../../auth/auth.types';
import type { AuditService } from '../../../shared/audit/audit.service';
import { decodeCursor, encodeCursor, isUuid, makePage } from '../../../shared/pagination/cursor';
import type { EvmRpcService } from '../evm-rpc.service';
import { routerAllowlist } from '../swap-allowlists';
import { assertStepUp } from '../swap-step-up';
import { assertSwapEnabled, assertSwapExecutionEnabled, assertSwapWallet } from './access';
import type { SwapCloseGroups } from './close-groups';
import type { SwapOrderAccess } from './order-access';
import type { SwapMeta } from './shared';
import { assertSwapCalldataAllowlisted } from './validate';

export class SwapOrderStateOperations {
  constructor(
    private readonly db: Database,
    private readonly rpc: EvmRpcService,
    private readonly audit: AuditService,
    private readonly orderAccess: SwapOrderAccess,
    private readonly closeGroups: SwapCloseGroups,
  ) {}

  async signing(auth: AuthContext, orderId: string, meta: SwapMeta): Promise<SwapOrderDetail> {
    assertSwapEnabled();
    const userId = auth.user.id;
    const order = await this.orderAccess.requireOrder(userId, orderId);
    assertSwapExecutionEnabled(order.chain);

    if (!this.rpc.configuredFor(order.chain)) {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is not configured for this chain',
      });
    }

    try {
      await this.rpc.ensureChain(order.chain);
    } catch {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable for this chain',
      });
    }

    if (order.status !== 'READY') {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `Swap order is ${order.status}`,
      });
    }

    assertStepUp(auth, order);
    assertSwapWallet(order.walletAddress ?? undefined, true);
    await this.closeGroups.assertCloseGroupsUnchanged(order);

    if (
      !order.routerAddress ||
      !routerAllowlist(order.chain).includes(order.routerAddress.toLowerCase())
    ) {
      throw new BadRequestException({
        code: 'SWAP_ROUTER_NOT_ALLOWED',
        message: 'Router is not in the allowlist',
      });
    }

    if (!order.deadline || order.deadline <= Math.floor(Date.now() / 1000)) {
      throw new ConflictException({
        code: 'SWAP_DEADLINE_PASSED',
        message: 'Swap deadline has passed',
      });
    }

    await assertSwapCalldataAllowlisted(order);

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({ status: 'AWAITING_SIGNATURE', updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, userId),
            eq(swapOrders.status, 'READY'),
            gt(swapOrders.deadline, Math.floor(Date.now() / 1000)),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return null;

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'signing',
        payload: { walletAddress: order.walletAddress },
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_signing',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: order.status },
          after: { status: 'AWAITING_SIGNATURE', ...this.orderAccess.intentAudit(order.id) },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return row;
    });

    if (!updated) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap order is already being signed or no longer ready',
      });
    }

    return this.orderAccess.detail(userId, orderId, []);
  }

  async cancelSigning(
    auth: AuthContext,
    orderId: string,
    meta: SwapMeta,
  ): Promise<SwapOrderDetail> {
    const userId = auth.user.id;
    const order = await this.orderAccess.requireOrder(userId, orderId);

    if (order.status !== 'AWAITING_SIGNATURE') {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `Swap order is ${order.status}`,
      });
    }

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({ status: 'READY', updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, userId),
            eq(swapOrders.status, 'AWAITING_SIGNATURE'),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return null;

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'signing_cancelled',
        payload: {},
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_signing_cancelled',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: 'AWAITING_SIGNATURE' },
          after: { status: 'READY', ...this.orderAccess.intentAudit(order.id) },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return row;
    });

    if (!updated) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap order is no longer awaiting signature',
      });
    }

    return this.orderAccess.detail(userId, orderId, []);
  }

  async submit(
    auth: AuthContext,
    orderId: string,
    input: SwapSubmitRequest,
    meta: SwapMeta,
  ): Promise<SwapOrderDetail> {
    // Attaching a hash for an already-signed transaction is a recovery action,
    // not a new execution: keep it available during a kill switch/execution disable.
    const userId = auth.user.id;
    const order = await this.orderAccess.requireOrder(userId, orderId);

    if (!['BUILT', 'READY', 'AWAITING_SIGNATURE', 'EXPIRED', 'CANCELLED'].includes(order.status)) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `Swap order is ${order.status}`,
      });
    }

    if (['EXPIRED', 'CANCELLED'].includes(order.status) && !order.calldata) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `${order.status === 'CANCELLED' ? 'Cancelled' : 'Expired'} order has no signed build`,
      });
    }

    const txHash = input.txHash.toLowerCase();

    try {
      await this.db.transaction(async (tx) => {
        const [row] = await tx
          .update(swapOrders)
          .set({
            status: 'SUBMITTED',
            txHash,
            submittedAt: new Date(),
            updatedAt: new Date(),
            ...(order.status === 'CANCELLED' ? { cancelledAt: null } : {}),
          })
          .where(
            and(
              eq(swapOrders.id, orderId),
              eq(swapOrders.userId, userId),
              inArray(swapOrders.status, [
                'BUILT',
                'READY',
                'AWAITING_SIGNATURE',
                'EXPIRED',
                'CANCELLED',
              ]),
            ),
          )
          .returning({ id: swapOrders.id });

        if (!row) {
          throw new ConflictException({
            code: 'SWAP_STATE_INVALID',
            message: 'Swap order is no longer submittable',
          });
        }

        await tx.insert(swapEvents).values({
          orderId,
          type: 'submitted',
          payload: { txHash },
        });

        await this.audit.log(
          {
            userId,
            action: 'swap.order_submitted',
            entityType: 'swap_order',
            entityId: orderId,
            before: { status: order.status },
            after: { status: 'SUBMITTED', txHash, ...this.orderAccess.intentAudit(orderId) },
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
          { executor: tx, strict: true },
        );
      });
    } catch (error) {
      const candidate =
        typeof error === 'object' && error !== null
          ? (error as { code?: string; cause?: { code?: string } })
          : null;

      if (candidate?.code === '23505' || candidate?.cause?.code === '23505') {
        throw new ConflictException({
          code: 'CONFLICT',
          message: 'Transaction hash is already attached to another swap',
        });
      }
      throw error;
    }

    return this.orderAccess.detail(userId, orderId, []);
  }

  async cancel(userId: string, orderId: string, meta: SwapMeta): Promise<SwapOrderDetail> {
    const order = await this.orderAccess.requireOrder(userId, orderId);

    if (!['QUOTED', 'BUILT', 'APPROVAL_REQUIRED', 'READY'].includes(order.status)) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `Swap order is ${order.status}`,
      });
    }

    await this.db.transaction(async (tx) => {
      const [cancelled] = await tx
        .update(swapOrders)
        .set({ status: 'CANCELLED', cancelledAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, orderId),
            eq(swapOrders.userId, userId),
            inArray(swapOrders.status, ['QUOTED', 'BUILT', 'APPROVAL_REQUIRED', 'READY']),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!cancelled) {
        throw new ConflictException({
          code: 'SWAP_STATE_INVALID',
          message: 'Swap order is no longer cancellable',
        });
      }

      await tx.insert(swapEvents).values({
        orderId,
        type: 'cancelled',
        payload: { previousStatus: order.status },
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_cancelled',
          entityType: 'swap_order',
          entityId: orderId,
          before: { status: order.status },
          after: { status: 'CANCELLED' },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
    });

    return this.orderAccess.detail(userId, orderId, []);
  }

  async list(userId: string, query: SwapOrdersQuery): Promise<SwapOrdersResponse> {
    const conditions = [eq(swapOrders.userId, userId)];

    if (query.status) conditions.push(eq(swapOrders.status, query.status));
    if (query.reconciliationState) {
      conditions.push(eq(swapOrders.reconciliationState, query.reconciliationState));
    }
    conditions.push(
      or(ne(swapOrders.status, 'QUOTED'), gt(swapOrders.quoteExpiresAt, new Date()))!,
    );
    if (query.cursor) {
      const cursor = decodeCursor<{ createdAt: string; id: string }>(query.cursor);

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
          lt(swapOrders.createdAt, cursorDate),
          and(eq(swapOrders.createdAt, cursorDate), lt(swapOrders.id, cursor.id)),
        )!,
      );
    }

    const rows = await this.db
      .select()
      .from(swapOrders)
      .where(and(...conditions))
      .orderBy(desc(swapOrders.createdAt), desc(swapOrders.id))
      .limit(query.limit + 1);
    const page = makePage(rows, query.limit, (row) =>
      encodeCursor({ createdAt: row.createdAt.toISOString(), id: row.id }),
    );

    return {
      data: page.data.map((row) => this.orderAccess.summary(row)),
      page: { nextCursor: page.nextCursor, hasMore: page.hasMore },
    };
  }

  async get(userId: string, orderId: string): Promise<SwapOrderDetail> {
    return this.orderAccess.detail(userId, orderId, []);
  }
}
