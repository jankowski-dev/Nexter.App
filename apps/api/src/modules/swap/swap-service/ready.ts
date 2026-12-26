import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, eq, gt, inArray } from 'drizzle-orm';
import { swapEvents, swapOrders, type Database } from '@nexter/db';
import type { SwapBuildResponse } from '@nexter/contracts';
import type { AuthContext } from '../../auth/auth.types';
import type { AuditService } from '../../../shared/audit/audit.service';
import { decimal } from '../../../shared/money/decimal';
import type { SettingsService } from '../../settings/settings.service';
import type { EvmRpcService } from '../evm-rpc.service';
import { bufferedGasLimit } from '../gas-limit';
import { decodeKyberSwapCalldata, validateKyberSwapBuild } from '../kyber-calldata';
import { executorAllowlist, routerAllowlist, selectorAllowlist } from '../swap-allowlists';
import { assertStepUp } from '../swap-step-up';
import { getSwapToken } from '../token-registry';
import { assertSwapEnabled, assertSwapWallet } from './access';
import { assertSwapGasBalance } from './checks';
import type { SwapCloseGroups } from './close-groups';
import type { SwapOrderAccess } from './order-access';
import { swapLimits, toBaseUnits, type SwapMeta } from './shared';

export class SwapReadyOperations {
  constructor(
    private readonly db: Database,
    private readonly rpc: EvmRpcService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly orderAccess: SwapOrderAccess,
    private readonly closeGroups: SwapCloseGroups,
  ) {}

  async ready(auth: AuthContext, orderId: string, meta: SwapMeta): Promise<SwapBuildResponse> {
    assertSwapEnabled();
    const userId = auth.user.id;
    const order = await this.orderAccess.requireOrder(userId, orderId);

    if (!['APPROVAL_REQUIRED', 'BUILT', 'READY'].includes(order.status)) {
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

    if (!order.calldata || order.transactionValue === null) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap order has no stored build',
      });
    }

    const tokenIn = getSwapToken(order.chain, order.tokenIn);
    const tokenOut = getSwapToken(order.chain, order.tokenOut);
    const routeSummary = order.routeSummary as Record<string, unknown>;
    const amountIn = typeof routeSummary.amountIn === 'string' ? routeSummary.amountIn : null;

    if (!tokenIn || !tokenOut || !amountIn || !/^\d+$/.test(amountIn)) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Stored swap order is incomplete',
      });
    }

    if (!order.calldata || !order.walletAddress || !order.routerAddress) {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap order has no stored calldata',
      });
    }

    if (!selectorAllowlist().includes(order.calldata.slice(0, 10).toLowerCase())) {
      throw new BadRequestException({
        code: 'SWAP_SELECTOR_NOT_ALLOWED',
        message: 'Calldata selector is not in the current allowlist',
      });
    }

    let decoded;

    try {
      decoded = await decodeKyberSwapCalldata(order.calldata);
    } catch {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Stored calldata could not be decoded',
        details: { reason: 'SWAP_CALLDATA_INVALID' },
      });
    }

    const calldataChecks = validateKyberSwapBuild(decoded, {
      wallet: order.walletAddress,
      tokenIn: tokenIn.address,
      tokenOut: tokenOut.address,
      nativeIn: tokenIn.native,
      amountInBase: amountIn,
      minOutBase: toBaseUnits(order.minOut, tokenOut.decimals).toString(),
      quotedAmountOut:
        order.builtAmountOut ?? toBaseUnits(order.amountOut, tokenOut.decimals).toString(),
      routerAddress: order.routerAddress,
      executorAllowlist: executorAllowlist(order.chain),
      deadline: order.deadline,
    });
    const calldataIssue = calldataChecks.issues[0];

    if (calldataIssue) {
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: calldataIssue.detail,
        details: { reason: calldataIssue.code },
      });
    }

    if (!order.gasUsd) {
      throw new BadRequestException({
        code: 'SWAP_GAS_MISSING',
        message: 'Stored swap order has no gas cost',
      });
    }

    const readyRuntime = await this.settings.getRuntime();
    const readyLimits = swapLimits(readyRuntime);
    if (decimal(order.gasUsd).gt(decimal(String(readyLimits.maxGasUsd)))) {
      throw new BadRequestException({
        code: 'SWAP_GAS_TOO_HIGH',
        message: 'Gas cost exceeds the configured cap',
      });
    }

    const wallet = order.walletAddress as string;

    let balance: string | null;

    try {
      balance = tokenIn.native
        ? await this.rpc.getNativeBalance(order.chain, wallet)
        : await this.rpc.getErc20Balance(order.chain, tokenIn.address, wallet);
    } catch {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    if (balance === null) {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    if (BigInt(balance) < BigInt(amountIn)) {
      throw new BadRequestException({
        code: 'SWAP_INSUFFICIENT_BALANCE',
        message: 'Wallet balance is below the input amount',
      });
    }

    let allowance: string | null = null;

    if (!tokenIn.native) {
      try {
        allowance = await this.rpc.getErc20Allowance(
          order.chain,
          tokenIn.address,
          wallet,
          order.routerAddress,
        );
      } catch {
        throw new ServiceUnavailableException({
          code: 'SWAP_PROVIDER_UNAVAILABLE',
          message: 'RPC is unavailable',
        });
      }

      if (allowance === null) {
        throw new ServiceUnavailableException({
          code: 'SWAP_PROVIDER_UNAVAILABLE',
          message: 'RPC is unavailable',
        });
      }

      if (BigInt(allowance) < BigInt(amountIn)) {
        throw new ConflictException({
          code: 'SWAP_APPROVAL_REQUIRED',
          message: 'Token allowance is still insufficient',
        });
      }
    }

    let simulation: Awaited<ReturnType<EvmRpcService['simulate']>>;

    try {
      simulation = await this.rpc.simulate({
        chain: order.chain,
        from: wallet,
        to: order.routerAddress,
        data: order.calldata,
        value: order.transactionValue,
      });
    } catch {
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    if (!simulation.success) {
      throw new BadRequestException({
        code: 'SWAP_SIMULATION_FAILED',
        message: 'Swap simulation failed',
        details: { revertReason: simulation.revertReason },
      });
    }

    const readyGasLimit = bufferedGasLimit([order.gasEstimate, simulation.gasEstimate]);

    if (!readyGasLimit) {
      throw new BadRequestException({
        code: 'SWAP_GAS_MISSING',
        message: 'Gas estimate is missing',
      });
    }

    await assertSwapGasBalance(this.rpc, {
      chain: order.chain,
      wallet,
      tokenInNative: tokenIn.native,
      amountInBase: amountIn,
      gasEstimate: readyGasLimit,
    });

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({ status: 'READY', updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, userId),
            inArray(swapOrders.status, ['APPROVAL_REQUIRED', 'BUILT', 'READY']),
            gt(swapOrders.deadline, Math.floor(Date.now() / 1000)),
          ),
        )
        .returning();

      if (!row) return null;

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'ready',
        payload: {
          allowance,
          gasLimit: readyGasLimit,
          simulation: { success: true, gasEstimate: simulation.gasEstimate },
        },
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_ready',
          entityType: 'swap_order',
          entityId: order.id,
          after: { status: 'READY', allowance, ...this.orderAccess.intentAudit(order.id) },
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
        message: 'Swap order is no longer ready',
      });
    }

    return {
      ...(await this.orderAccess.detail(userId, updated.id, [])),
      approvalRequired: false,
      allowance,
      simulation,
      gasLimit: readyGasLimit,
      validation: [
        { check: 'balance', passed: true, detail: null },
        { check: 'allowance', passed: true, detail: null },
        { check: 'simulation', passed: true, detail: null },
      ],
    };
  }
}
