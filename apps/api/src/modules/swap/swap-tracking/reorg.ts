import type { Logger } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  swapEvents,
  swapOrderCloseGroups,
  swapOrders,
  type Database,
  type SwapOrder,
} from '@nexter/db';
import type { AuditService } from '../../../shared/audit/audit.service';
import { confirmationsForChain } from '../../../shared/config/env';
import { decimal, usdString } from '../../../shared/money/decimal';
import type { AccountsService } from '../../accounting/accounts.service';
import type { AssetsService } from '../../accounting/assets.service';
import type { LedgerService } from '../../accounting/ledger.service';
import type { EvmRpcService, RpcReceipt } from '../evm-rpc.service';
import { normalizeUsd } from '../swap-step-up';
import { getSwapToken, isCashEquivalentSymbol, nativeTokenForChain } from '../token-registry';
import { RECEIPT_MISSING_CODE, receiptMissingAttempts } from './shared';

export class SwapReorgOperations {
  constructor(
    private readonly db: Database,
    private readonly rpc: EvmRpcService,
    private readonly accounts: AccountsService,
    private readonly assets: AssetsService,
    private readonly ledger: LedgerService,
    private readonly audit: AuditService,
    private readonly logger: Logger,
  ) {}

  async safeAccount(order: SwapOrder): Promise<void> {
    try {
      await this.account(order);
    } catch (error) {
      this.logger.warn(
        `Swap ${order.id} accounting failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  async accountConfirmedOrder(orderId: string): Promise<void> {
    const [order] = await this.db
      .select()
      .from(swapOrders)
      .where(eq(swapOrders.id, orderId))
      .limit(1);

    if (!order) return;
    await this.account(order);
  }

  private async account(order: SwapOrder): Promise<void> {
    if (order.accountingTransactionId) return;

    const [current] = await this.db
      .select({
        accountingTransactionId: swapOrders.accountingTransactionId,
        reconciliationState: swapOrders.reconciliationState,
      })
      .from(swapOrders)
      .where(eq(swapOrders.id, order.id))
      .limit(1);

    if (
      !current ||
      current.accountingTransactionId ||
      ['ACTION_REQUIRED', 'MANUALLY_SETTLED', 'LEGACY'].includes(current.reconciliationState)
    ) {
      return;
    }

    if (order.status === 'CONFIRMED') {
      const latest = await this.rpc.getBlockNumber(order.chain);
      const receipt = order.txHash
        ? await this.rpc.getTransactionReceipt(order.chain, order.txHash)
        : null;

      if (latest === null) return;

      if (!receipt) {
        const missingAttempts = receiptMissingAttempts(order.errors);

        if (missingAttempts >= 2) {
          await this.revertConfirmed(order, null, latest, 'receipt_missing_after_retries');
          return;
        }

        this.logger.warn(
          `Swap ${order.id} confirmed receipt is unavailable on ${order.chain}; keeping state`,
        );
        await this.recordAccountingFailure(
          order,
          missingAttempts === 0
            ? RECEIPT_MISSING_CODE
            : `${RECEIPT_MISSING_CODE}_${missingAttempts + 1}`,
        );
        return;
      }

      const blockMismatch = order.blockNumber !== null && receipt.blockNumber !== order.blockNumber;

      if (
        !receipt.status ||
        latest - receipt.blockNumber + 1 < confirmationsForChain(order.chain) ||
        blockMismatch
      ) {
        await this.revertConfirmed(
          order,
          receipt,
          latest,
          blockMismatch ? 'reorg_block_mismatch' : undefined,
        );
        return;
      }
    }

    if (order.errors.length > 0 && Date.now() - order.updatedAt.getTime() < 60_000) {
      return;
    }

    const tokenIn = getSwapToken(order.chain, order.tokenIn);
    const tokenOut = getSwapToken(order.chain, order.tokenOut);

    if (!tokenIn || !tokenOut) {
      await this.recordAccountingFailure(order, 'SWAP_ACCOUNTING_TOKEN_MISSING');
      return;
    }

    if (!order.executedAmountIn || !order.executedAmountOut) {
      await this.recordAccountingFailure(order, 'SWAP_ACCOUNTING_EXECUTED_AMOUNT_MISSING');
      return;
    }

    const routeSummary = order.routeSummary as Record<string, unknown>;
    const amountInUsd = normalizeUsd(order.amountInUsd) ?? normalizeUsd(routeSummary.amountInUsd);
    const amountOutUsd = normalizeUsd(routeSummary.amountOutUsd);

    if (!amountInUsd) {
      await this.recordAccountingFailure(order, 'SWAP_ACCOUNTING_USD_MISSING');
      return;
    }

    if (!amountOutUsd && !isCashEquivalentSymbol(tokenOut.symbol)) {
      await this.recordAccountingFailure(order, 'SWAP_ACCOUNTING_USD_MISSING');
      return;
    }

    if (!order.txHash) {
      await this.recordAccountingFailure(order, 'SWAP_ACCOUNTING_TX_MISSING');
      return;
    }

    const assetIn = await this.assets.ensureForSwapToken(
      order.chain,
      tokenIn,
      this.db,
      order.userId,
    );
    const assetOut = await this.assets.ensureForSwapToken(
      order.chain,
      tokenOut,
      this.db,
      order.userId,
    );

    const feeWei = BigInt(order.networkFeeWei ?? '0');
    const feeUsd = order.networkFeeUsd;

    if (feeWei > 0n && (!feeUsd || decimal(feeUsd).lte(0))) {
      await this.recordAccountingFailure(order, 'SWAP_ACCOUNTING_GAS_USD_MISSING');
      return;
    }

    const gasToken = nativeTokenForChain(order.chain);
    const gasUnit = decimal('10').pow(String(gasToken.decimals));
    let fee: { feeAssetId: string; feeAmount: string; feeUsdValue: string } | undefined;
    let gasAssetId: string | null = null;

    if (feeWei > 0n && feeUsd && decimal(feeUsd).gt(0)) {
      const gasAsset = await this.assets.ensureForSwapToken(
        order.chain,
        gasToken,
        this.db,
        order.userId,
      );

      gasAssetId = gasAsset.id;
      fee = {
        feeAssetId: gasAsset.id,
        feeAmount: decimal(feeWei.toString()).div(gasUnit).toFixed(gasToken.decimals),
        feeUsdValue: feeUsd,
      };
    }

    let accountId: string | null = order.accountId;

    if (accountId) {
      accountId = (await this.accounts.requireWalletForChain(order.userId, accountId, order.chain))
        .id;
    } else {
      const wallets = await this.accounts.walletsForChain(order.userId, order.chain);
      const requiredIn = decimal(order.executedAmountIn);
      const requiredGas = decimal(feeWei.toString()).div(gasUnit);

      for (const wallet of wallets) {
        const inputBalance = await this.accounts.balance(wallet.id, assetIn.id);

        if (decimal(inputBalance).lt(requiredIn)) continue;

        if (gasAssetId && feeWei > 0n) {
          const gasBalance = await this.accounts.balance(wallet.id, gasAssetId);

          if (decimal(gasBalance).lt(requiredGas)) continue;
        }

        accountId = wallet.id;
        break;
      }

      if (!accountId && wallets.length === 1) {
        // A buy has already spent the input token by the time confirmation is
        // accounted, so the balance scan above can legitimately find nothing.
        // With a single wallet on the chain the destination is unambiguous.
        accountId = wallets[0]!.id;
      }

      if (!accountId) {
        await this.recordAccountingFailure(order, 'SWAP_ACCOUNTING_NO_FUNDED_ACCOUNT');
        return;
      }

      await this.db
        .update(swapOrders)
        .set({ accountId, updatedAt: new Date() })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, order.userId),
            isNull(swapOrders.accountId),
          ),
        );

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.accounting_account_selected',
          entityType: 'swap_order',
          entityId: order.id,
          after: { accountId },
        },
        { strict: true },
      );

      this.logger.log(`Swap ${order.id} accounting account selected: ${accountId}`);
    }

    const block = order.blockNumber
      ? await this.rpc.getBlock(order.chain, order.blockNumber)
      : null;
    const occurredAt = block
      ? new Date(block.timestamp * 1000).toISOString()
      : (order.confirmedAt ?? new Date()).toISOString();

    const inUsd = usdString(decimal(amountInUsd).mul(order.executedAmountIn).div(order.amountIn));
    const outUsd = amountOutUsd
      ? usdString(decimal(amountOutUsd).mul(order.executedAmountOut).div(order.amountOut))
      : null;
    // Cash-equivalent legs must derive USD from the actual on-chain amount;
    // quote-derived USD can differ by rounding and the ledger rejects it.
    const usdValueIn = assetIn.isCashEquivalent ? undefined : inUsd;
    const usdValueOut = assetOut.isCashEquivalent || !outUsd ? undefined : outUsd;
    const closeGroupRows = await this.db
      .select({ tradeGroupId: swapOrderCloseGroups.tradeGroupId })
      .from(swapOrderCloseGroups)
      .where(eq(swapOrderCloseGroups.orderId, order.id));

    if (closeGroupRows.some((row) => !row.tradeGroupId)) {
      await this.recordAccountingFailure(order, 'SWAP_ACCOUNTING_CLOSE_GROUP_NOT_FOUND');
      return;
    }

    const closeGroupIds = closeGroupRows
      .map((row) => row.tradeGroupId)
      .filter((id): id is string => Boolean(id));

    let result;

    try {
      result = await this.ledger.createManual(
        order.userId,
        {
          type: 'swap',
          accountId,
          assetInId: assetIn.id,
          amountIn: order.executedAmountIn,
          assetOutId: assetOut.id,
          amountOut: order.executedAmountOut,
          ...(usdValueIn ? { usdValueIn } : {}),
          ...(usdValueOut ? { usdValueOut } : {}),
          ...(closeGroupIds.length > 0 ? { closeGroupIds } : {}),
          stopLossPct: order.stopLossPct === null ? null : Number(order.stopLossPct),
          takeProfitPct: order.takeProfitPct === null ? null : Number(order.takeProfitPct),
          ...(fee ?? {}),
          occurredAt,
          notes: `KyberSwap ${tokenIn.symbol} -> ${tokenOut.symbol} (${order.txHash})`,
        },
        { userAgent: 'swap-tracker' },
        order.txHash,
        { source: 'kyberswap', sourceId: order.txHash },
      );
    } catch (error) {
      this.logger.warn(
        `Swap ${order.id} accounting failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      const code = this.accountingErrorCode(error);
      await this.recordAccountingFailure(order, code);
      return;
    }

    await this.db.transaction(async (dbtx) => {
      const [row] = await dbtx
        .update(swapOrders)
        .set({
          accountingTransactionId: result.transaction.id,
          tradeGroupId: result.transaction.tradeGroupId,
          errors: order.errors.filter((code) => !code.startsWith('SWAP_ACCOUNTING_')),
          reconciliationState: 'DONE',
          reconciliationError: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, order.userId),
            eq(swapOrders.status, 'CONFIRMED'),
            isNull(swapOrders.accountingTransactionId),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return;

      await dbtx.insert(swapEvents).values({
        orderId: order.id,
        type: 'accounted',
        payload: {
          transactionId: result.transaction.id,
          tradeGroupId: result.transaction.tradeGroupId,
          closeGroupIds,
        },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.order_accounted',
          entityType: 'swap_order',
          entityId: order.id,
          after: {
            transactionId: result.transaction.id,
            tradeGroupId: result.transaction.tradeGroupId,
            closeGroupIds,
            source: 'kyberswap',
          },
        },
        { executor: dbtx, strict: true },
      );
    });

    this.logger.log(
      `Swap ${order.id} accounted: transaction=${result.transaction.id} tradeGroup=${result.transaction.tradeGroupId ?? 'none'}`,
    );
  }

  private async revertConfirmed(
    order: SwapOrder,
    receipt: RpcReceipt | null,
    latestBlock: number | null,
    reason?: string,
  ): Promise<void> {
    const failed = receipt !== null && !receipt.status;
    const status = failed ? 'FAILED' : 'PENDING';
    const confirmations =
      receipt && latestBlock !== null ? Math.max(0, latestBlock - receipt.blockNumber + 1) : 0;

    await this.db.transaction(async (dbtx) => {
      const [row] = await dbtx
        .update(swapOrders)
        .set({
          status,
          confirmations,
          confirmedAt: null,
          blockNumber: null,
          executedAmountIn: null,
          executedAmountOut: null,
          networkFeeWei: null,
          networkFeeUsd: null,
          reconciliationState: failed ? 'FAILED' : 'PENDING',
          reconciliationError: failed ? 'receipt_failed_after_confirmation' : 'reorg',
          errors: order.errors.filter((code) => !code.startsWith(RECEIPT_MISSING_CODE)),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(swapOrders.id, order.id),
            eq(swapOrders.userId, order.userId),
            eq(swapOrders.status, 'CONFIRMED'),
            isNull(swapOrders.accountingTransactionId),
          ),
        )
        .returning({ id: swapOrders.id });

      if (!row) return;

      await dbtx.insert(swapEvents).values({
        orderId: order.id,
        type: failed ? 'failed' : 'reorg',
        payload: {
          reason: failed
            ? 'receipt_failed_after_confirmation'
            : (reason ?? 'reorg_below_confirmations'),
          blockNumber: receipt?.blockNumber ?? null,
          confirmations,
        },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: failed ? 'swap.order_failed' : 'swap.order_reorg',
          entityType: 'swap_order',
          entityId: order.id,
          before: { status: 'CONFIRMED' },
          after: { status, confirmations },
        },
        { executor: dbtx, strict: true },
      );
    });
  }

  private accountingErrorCode(error: unknown): string {
    if (error && typeof error === 'object') {
      const candidate = error as {
        response?: { code?: unknown };
        getResponse?: () => unknown;
        code?: unknown;
        message?: unknown;
      };
      const response =
        typeof candidate.getResponse === 'function' ? candidate.getResponse() : candidate.response;
      const responseCode =
        response && typeof response === 'object'
          ? (response as { code?: unknown }).code
          : undefined;

      if (responseCode === 'NEGATIVE_BALANCE') {
        return 'SWAP_ACCOUNTING_NEGATIVE_BALANCE';
      }
      if (responseCode === 'INSUFFICIENT_LOTS') {
        return 'SWAP_ACCOUNTING_INSUFFICIENT_LOTS';
      }
      if (typeof responseCode === 'string') return responseCode;
      if (typeof candidate.code === 'string' && candidate.code.startsWith('SWAP_')) {
        return candidate.code;
      }
    }

    return 'SWAP_ACCOUNTING_FAILED';
  }

  private async recordAccountingFailure(order: SwapOrder, code: string): Promise<void> {
    const bounded = code.replaceAll(/[^A-Z0-9_]/g, '_').slice(0, 64);
    const exists = order.errors.includes(bounded);

    if (!exists) {
      this.logger.warn(`Swap ${order.id} accounting failed: ${bounded}`);
    }

    await this.db.transaction(async (dbtx) => {
      await dbtx
        .update(swapOrders)
        .set({
          errors: exists ? order.errors : [...order.errors, bounded].slice(-20),
          updatedAt: new Date(),
        })
        .where(and(eq(swapOrders.id, order.id), eq(swapOrders.userId, order.userId)));

      if (exists) return;

      await dbtx.insert(swapEvents).values({
        orderId: order.id,
        type: 'accounting_failed',
        payload: { code: bounded },
      });

      await this.audit.log(
        {
          userId: order.userId,
          action: 'swap.accounting_failed',
          entityType: 'swap_order',
          entityId: order.id,
          after: { code: bounded },
        },
        { executor: dbtx, strict: true },
      );
    });
  }
}
