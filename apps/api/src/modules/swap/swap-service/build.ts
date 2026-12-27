import {
  BadRequestException,
  ConflictException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, eq, gt } from 'drizzle-orm';
import { swapEvents, swapOrders, type Database } from '@nexter/db';
import type { SwapBuildRequest, SwapBuildResponse } from '@nexter/contracts';
import type { AuthContext } from '../../auth/auth.types';
import { env } from '../../../shared/config/env';
import type { AuditService } from '../../../shared/audit/audit.service';
import { decimal } from '../../../shared/money/decimal';
import type { WatchedAddressesService } from '../../reconciliation/watched-addresses.service';
import type { SettingsService } from '../../settings/settings.service';
import type { EvmRpcService } from '../evm-rpc.service';
import { bufferedGasLimit, largestGasEstimate } from '../gas-limit';
import {
  KyberCalldataError,
  decodeKyberSwapCalldata,
  validateKyberSwapBuild,
  type DecodedKyberSwap,
} from '../kyber-calldata';
import type { KyberSwapClient } from '../kyber-swap.client';
import { executorAllowlist, routerAllowlist, selectorAllowlist } from '../swap-allowlists';
import { assertStepUp } from '../swap-step-up';
import { getSwapToken } from '../token-registry';
import { assertSwapEnabled, assertSwapWallet } from './access';
import type { SwapBuildFailureRecorder } from './build-failures';
import { assertSwapGasBalance } from './checks';
import type { SwapCloseGroups } from './close-groups';
import type { SwapOrderAccess } from './order-access';
import type { SwapProviderGuard } from './provider-guard';
import {
  MAX_CALLDATA_LENGTH,
  normalizeAddress,
  swapLimits,
  toBaseUnits,
  type SwapMeta,
} from './shared';
import { decodeSwapRecipient } from './validate';

export class SwapBuildOperations {
  constructor(
    private readonly db: Database,
    private readonly kyber: KyberSwapClient,
    private readonly rpc: EvmRpcService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly watched: WatchedAddressesService,
    private readonly logger: Logger,
    private readonly orderAccess: SwapOrderAccess,
    private readonly closeGroups: SwapCloseGroups,
    private readonly providerGuard: SwapProviderGuard,
    private readonly failures: SwapBuildFailureRecorder,
  ) {}

  async build(
    auth: AuthContext,
    input: SwapBuildRequest,
    meta: SwapMeta,
  ): Promise<SwapBuildResponse> {
    const userId = auth.user.id;
    assertSwapEnabled();
    assertSwapWallet(input.walletAddress, true);

    const order = await this.orderAccess.requireOrder(userId, input.orderId);
    await this.orderAccess.expireIfNeeded(order);

    if (order.status !== 'QUOTED') {
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: `Swap order is ${order.status}`,
      });
    }

    await this.closeGroups.assertCloseGroupsUnchanged(order);

    assertStepUp(auth, order);

    const selectors = selectorAllowlist();
    if (selectors.length === 0) {
      throw new ServiceUnavailableException({
        code: 'SWAP_SELECTOR_NOT_CONFIGURED',
        message: 'Swap calldata selector allowlist is not configured',
      });
    }

    const wallet = normalizeAddress(input.walletAddress);
    const builtBlockNumber = await this.rpc.getBlockNumber(order.chain);

    if (builtBlockNumber === null) {
      await this.failures.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    await this.watched.ensure(userId, order.chain, wallet, 'KyberSwap wallet');
    const deadline = Math.floor(Date.now() / 1000) + env.SWAP_BUILD_DEADLINE_SECONDS;

    let built;

    const buildInput = {
      chain: order.chain,
      routeSummary: order.routeSummary as Record<string, unknown>,
      sender: wallet,
      recipient: wallet,
      slippageBps: order.slippageBps,
      deadline,
    };

    this.providerGuard.assertProviderCooldown();
    try {
      built = await this.kyber.buildRoute(buildInput);
      this.providerGuard.clearProviderCooldown();
    } catch (error) {
      this.providerGuard.noteProviderError(error);
      await this.failures.recordBuildFailure(order, 'SWAP_PROVIDER_ERROR', meta);
      throw this.providerGuard.providerError(error, 'SWAP_BUILD_FAILED');
    }

    // Kyber occasionally returns calldata with a different (or zero) recipient.
    // Keep the fail-closed check, but ask for one fresh build before rejecting it.
    const recipient = await decodeSwapRecipient(built.data);
    if (recipient && recipient !== wallet) {
      this.logger.warn(
        `Swap ${order.id} recipient mismatch: calldata=${recipient} expected=${wallet}; retrying build once`,
      );
      try {
        const retryBuilt = await this.kyber.buildRoute(buildInput);
        const retryRecipient = await decodeSwapRecipient(retryBuilt.data);
        if (retryRecipient === wallet) {
          built = retryBuilt;
          this.logger.warn(`Swap ${order.id} recipient mismatch retry succeeded`);
        } else {
          this.logger.warn(
            `Swap ${order.id} recipient mismatch after retry: calldata=${retryRecipient ?? 'undecodable'} expected=${wallet}`,
          );
        }
      } catch (error) {
        this.logger.warn(
          `Swap ${order.id} recipient mismatch retry failed: ${
            error instanceof Error ? error.message : 'unknown error'
          }`,
        );
      }
    }

    const validation: SwapBuildResponse['validation'] = [];
    const fail = async (check: string, code: string, detail: string): Promise<never> => {
      validation.push({ check, passed: false, detail });
      await this.failures.recordBuildFailure(order, code, meta);
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: `${check}: ${detail}`,
        details: { reason: code },
      });
    };
    const pass = (check: string, detail: string | null = null) =>
      validation.push({ check, passed: true, detail });

    if (!routerAllowlist(order.chain).includes(normalizeAddress(built.routerAddress))) {
      await fail('router', 'SWAP_ROUTER_NOT_ALLOWED', 'Router is not in the allowlist');
    }
    pass('router');

    if (!/^0x[0-9a-fA-F]*$/.test(built.data) || built.data.length < 10) {
      await fail('calldata', 'SWAP_CALLDATA_INVALID', 'Calldata is not valid hex');
    }
    if (built.data.length > MAX_CALLDATA_LENGTH) {
      await fail('calldata-length', 'SWAP_CALLDATA_TOO_LARGE', 'Calldata is too large');
    }
    if (!selectors.includes(built.data.slice(0, 10).toLowerCase())) {
      await fail(
        'selector',
        'SWAP_SELECTOR_NOT_ALLOWED',
        'Calldata selector is not in the allowlist',
      );
    }
    pass('calldata');

    const routeSummary = order.routeSummary as Record<string, unknown>;
    const quotedAmountIn = typeof routeSummary.amountIn === 'string' ? routeSummary.amountIn : null;

    if (!quotedAmountIn || !/^\d+$/.test(quotedAmountIn)) {
      await this.failures.recordBuildFailure(order, 'SWAP_AMOUNT_INVALID', meta);
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Stored route is missing a valid amountIn',
        details: { reason: 'SWAP_AMOUNT_INVALID' },
      });
    }
    if (built.amountIn !== quotedAmountIn) {
      await fail('amountIn', 'SWAP_AMOUNT_MISMATCH', 'Built amountIn does not match the quote');
    }
    pass('amountIn');

    if (!/^\d+$/.test(built.amountOut) || built.amountOut.length > 36) {
      await fail('amountOut', 'SWAP_AMOUNT_INVALID', 'Built amountOut is not a bounded integer');
    }
    if (!/^\d+$/.test(built.transactionValue) || built.transactionValue.length > 78) {
      await fail(
        'transactionValue',
        'SWAP_TX_VALUE_INVALID',
        'Transaction value is not a bounded integer',
      );
    }

    const tokenOut = getSwapToken(order.chain, order.tokenOut);
    const tokenIn = getSwapToken(order.chain, order.tokenIn);

    if (!tokenOut || !tokenIn) {
      await this.failures.recordBuildFailure(order, 'SWAP_TOKEN_NOT_ALLOWED', meta);
      throw new BadRequestException({
        code: 'SWAP_VALIDATION_FAILED',
        message: 'Stored token is not in the current registry',
        details: { reason: 'SWAP_TOKEN_NOT_ALLOWED' },
      });
    }

    const minOutBase = toBaseUnits(order.minOut, tokenOut.decimals);
    if (BigInt(built.amountOut) < BigInt(minOutBase)) {
      await fail('minOut', 'SWAP_MIN_OUT', 'Built output is below the quoted minimum');
    }
    pass('minOut');

    const expectedValue = tokenIn.native ? quotedAmountIn : '0';
    if (BigInt(built.transactionValue) !== BigInt(expectedValue)) {
      await fail(
        'transactionValue',
        'SWAP_TX_VALUE_MISMATCH',
        'Transaction value does not match the expected native amount',
      );
    }
    pass('transactionValue');

    const decoded = await (async (): Promise<DecodedKyberSwap> => {
      try {
        return await decodeKyberSwapCalldata(built.data);
      } catch (error) {
        const code = error instanceof KyberCalldataError ? error.code : 'SWAP_CALLDATA_INVALID';
        return await fail(
          'calldata-decode',
          code,
          'Calldata could not be decoded against the Kyber router ABI',
        );
      }
    })();
    pass('calldata-decode');

    const calldataValidation = validateKyberSwapBuild(decoded, {
      wallet,
      tokenIn: tokenIn.address,
      tokenOut: tokenOut.address,
      nativeIn: tokenIn.native,
      amountInBase: quotedAmountIn,
      minOutBase: minOutBase.toString(),
      quotedAmountOut: built.amountOut,
      routerAddress: built.routerAddress,
      executorAllowlist: executorAllowlist(order.chain),
      deadline,
    });

    for (const item of calldataValidation.issues) {
      if (item.code === 'SWAP_MIN_OUT_MISMATCH') {
        this.logger.warn(
          `Swap ${order.id} minOut mismatch: calldata=${decoded.minReturnAmount} orderMin=${minOutBase.toString()} builtOut=${built.amountOut}`,
        );
      }
      await fail(item.check, item.code, item.detail);
    }

    for (const check of calldataValidation.passedChecks) {
      pass(check);
    }

    pass(
      'calldata.deadline',
      calldataValidation.deadlineSource === 'server' ? 'server-enforced (nested route)' : null,
    );

    let balance: string | null;

    try {
      balance = tokenIn.native
        ? await this.rpc.getNativeBalance(order.chain, wallet)
        : await this.rpc.getErc20Balance(order.chain, tokenIn.address, wallet);
    } catch {
      await this.failures.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    if (balance === null) {
      await this.failures.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
      throw new ServiceUnavailableException({
        code: 'SWAP_PROVIDER_UNAVAILABLE',
        message: 'RPC is unavailable',
      });
    }

    if (BigInt(balance) < BigInt(quotedAmountIn)) {
      await this.failures.recordBuildFailure(order, 'SWAP_INSUFFICIENT_BALANCE', meta);
      throw new BadRequestException({
        code: 'SWAP_INSUFFICIENT_BALANCE',
        message: 'Wallet balance is below the input amount',
      });
    }
    pass('balance');

    let allowance: string | null = null;
    let approvalRequired = false;

    if (!tokenIn.native) {
      try {
        allowance = await this.rpc.getErc20Allowance(
          order.chain,
          tokenIn.address,
          wallet,
          built.routerAddress,
        );
      } catch {
        await this.failures.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
        throw new ServiceUnavailableException({
          code: 'SWAP_PROVIDER_UNAVAILABLE',
          message: 'RPC is unavailable',
        });
      }

      if (allowance === null) {
        await this.failures.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
        throw new ServiceUnavailableException({
          code: 'SWAP_PROVIDER_UNAVAILABLE',
          message: 'RPC is unavailable',
        });
      }

      approvalRequired = BigInt(allowance) < BigInt(quotedAmountIn);

      if (approvalRequired) {
        validation.push({ check: 'allowance', passed: false, detail: 'approval required' });
        validation.push({
          check: 'simulation',
          passed: false,
          detail: 'skipped until approval',
        });
      } else {
        pass('allowance');
      }
    } else {
      pass('allowance', 'native input');
    }

    let simulation: Awaited<ReturnType<EvmRpcService['simulate']>> | null = null;

    if (!approvalRequired) {
      try {
        simulation = await this.rpc.simulate({
          chain: order.chain,
          from: wallet,
          to: built.routerAddress,
          data: built.data,
          value: built.transactionValue,
        });
      } catch {
        await this.failures.recordBuildFailure(order, 'SWAP_RPC_UNAVAILABLE', meta);
        throw new ServiceUnavailableException({
          code: 'SWAP_PROVIDER_UNAVAILABLE',
          message: 'RPC is unavailable',
        });
      }

      if (!simulation.success) {
        await this.failures.recordBuildFailure(order, 'SWAP_SIMULATION_FAILED', meta);
        throw new BadRequestException({
          code: 'SWAP_SIMULATION_FAILED',
          message: 'Swap simulation failed',
          details: { revertReason: simulation.revertReason },
        });
      }

      validation.push({ check: 'simulation', passed: true, detail: null });
    }

    // Kyber's `gas` can be below the RPC estimate; use the larger value plus a
    // buffer so the nested router call cannot fail under EIP-150 gas forwarding.
    const rawGasEstimate = largestGasEstimate([built.gas, simulation?.gasEstimate]);
    const gasEstimate = bufferedGasLimit([built.gas, simulation?.gasEstimate]);
    if (gasEstimate && (!/^\d+$/.test(gasEstimate) || gasEstimate.length > 24)) {
      await fail('gas', 'SWAP_GAS_INVALID', 'Gas estimate is not a bounded integer');
    }

    if (gasEstimate) {
      try {
        await assertSwapGasBalance(this.rpc, {
          chain: order.chain,
          wallet,
          tokenInNative: tokenIn.native,
          amountInBase: quotedAmountIn,
          gasEstimate,
        });
      } catch (error) {
        await this.failures.recordBuildFailure(
          order,
          error instanceof BadRequestException
            ? 'SWAP_INSUFFICIENT_GAS_BALANCE'
            : 'SWAP_RPC_UNAVAILABLE',
          meta,
        );
        throw error;
      }
      pass('gasBalance');
    } else {
      validation.push({
        check: 'gasBalance',
        passed: false,
        detail: 'not checked: no gas estimate',
      });
    }

    const providerGasUsd =
      built.gasUsd &&
      /^\d+(?:\.\d+)?$/.test(built.gasUsd) &&
      built.gasUsd.length <= 32 &&
      decimal(built.gasUsd).gt(0)
        ? built.gasUsd
        : null;
    let gasUsd = providerGasUsd ?? order.gasUsd;

    if (!gasUsd) {
      await fail('gas', 'SWAP_GAS_MISSING', 'Provider did not return a gas cost');
    }

    // `gasUsd` was quoted for the raw estimate; keep the same per-gas price now
    // that the stored `gasEstimate` is the buffered transaction limit. This
    // preserves the tracker's `gasUsd * gasUsed / gasEstimate` network fee.
    if (gasEstimate !== null && rawGasEstimate !== null && rawGasEstimate !== gasEstimate) {
      gasUsd = decimal(gasUsd!).mul(gasEstimate).div(rawGasEstimate).toFixed(8);
    }

    const gasRuntime = await this.settings.getRuntime();
    const gasLimits = swapLimits(gasRuntime);
    if (decimal(gasUsd!).gt(decimal(String(gasLimits.maxGasUsd)))) {
      await fail('gas', 'SWAP_GAS_TOO_HIGH', 'Gas cost exceeds the configured cap');
    }

    if (order.quoteExpiresAt.getTime() <= Date.now()) {
      await this.orderAccess.expireIfNeeded(order);
      throw new ConflictException({
        code: 'SWAP_STATE_INVALID',
        message: 'Swap quote expired during build',
      });
    }

    const builtStatus = approvalRequired ? 'APPROVAL_REQUIRED' : 'BUILT';

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(swapOrders)
        .set({
          walletAddress: wallet,
          routerAddress: normalizeAddress(built.routerAddress),
          calldata: built.data,
          transactionValue: built.transactionValue,
          builtAmountOut: built.amountOut,
          gasEstimate,
          gasUsd,
          deadline,
          status: builtStatus,
          errors: [],
          builtAt: new Date(),
          builtBlockNumber,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, userId),
            eq(swapOrders.status, 'QUOTED'),
            gt(swapOrders.quoteExpiresAt, new Date()),
          ),
        )
        .returning();

      if (!row) {
        throw new ConflictException({
          code: 'SWAP_STATE_INVALID',
          message: 'Swap order is no longer buildable',
        });
      }

      await tx.insert(swapEvents).values({
        orderId: order.id,
        type: 'built',
        payload: {
          routerAddress: row.routerAddress,
          gasEstimate: row.gasEstimate,
          deadline: row.deadline,
          approvalRequired,
          allowance,
          calldata: {
            functionName: decoded.functionName,
            executor: decoded.callTarget,
            recipient: decoded.dstReceiver,
            minReturnAmount: decoded.minReturnAmount,
            deadlineSource: calldataValidation.deadlineSource,
            embeddedDeadline: decoded.simpleDeadline,
          },
          simulation: simulation
            ? { success: true, gasEstimate: simulation.gasEstimate }
            : { success: false, skipped: true, reason: 'approval_required' },
        },
      });

      await this.audit.log(
        {
          userId,
          action: 'swap.order_built',
          entityType: 'swap_order',
          entityId: order.id,
          after: {
            routerAddress: row.routerAddress,
            gasEstimate: row.gasEstimate,
            status: builtStatus,
            approvalRequired,
            allowance,
            calldataRecipient: decoded.dstReceiver,
            calldataMinOut: decoded.minReturnAmount,
            deadlineSource: calldataValidation.deadlineSource,
            ...this.orderAccess.intentAudit(order.id),
          },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return row;
    });

    return {
      ...(await this.orderAccess.detail(userId, updated.id, [])),
      approvalRequired,
      allowance,
      simulation,
      gasLimit: gasEstimate,
      validation,
    };
  }
}
