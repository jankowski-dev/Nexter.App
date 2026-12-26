import { BadRequestException, ConflictException } from '@nestjs/common';
import type { SwapOrder } from '@nexter/db';
import { decodeKyberSwapCalldata, type DecodedKyberSwap } from '../kyber-calldata';
import { executorAllowlist, selectorAllowlist } from '../swap-allowlists';
import { getSwapToken } from '../token-registry';

export async function decodeSwapRecipient(data: string): Promise<string | null> {
  try {
    return (await decodeKyberSwapCalldata(data)).dstReceiver;
  } catch {
    return null;
  }
}

export async function assertSwapCalldataAllowlisted(order: SwapOrder): Promise<void> {
  if (!order.calldata) {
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

  let decoded: DecodedKyberSwap;

  try {
    decoded = await decodeKyberSwapCalldata(order.calldata);
  } catch {
    throw new BadRequestException({
      code: 'SWAP_VALIDATION_FAILED',
      message: 'Stored calldata could not be decoded',
      details: { reason: 'SWAP_CALLDATA_INVALID' },
    });
  }

  if (!executorAllowlist(order.chain).includes(decoded.callTarget)) {
    throw new BadRequestException({
      code: 'SWAP_EXECUTOR_NOT_ALLOWED',
      message: 'Calldata executor is not in the current allowlist',
    });
  }

  if (!getSwapToken(order.chain, order.tokenIn) || !getSwapToken(order.chain, order.tokenOut)) {
    throw new BadRequestException({
      code: 'SWAP_TOKEN_NOT_ALLOWED',
      message: 'Stored token is not in the current registry',
    });
  }
}
