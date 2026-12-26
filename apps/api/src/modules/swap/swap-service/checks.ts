import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import type { EvmRpcService } from '../evm-rpc.service';

export async function assertSwapGasBalance(
  rpc: EvmRpcService,
  input: {
    chain: string;
    wallet: string;
    tokenInNative: boolean;
    amountInBase: string;
    gasEstimate: string;
  },
): Promise<void> {
  let gasPrice: string | null;
  let nativeBalance: string | null;

  try {
    gasPrice = await rpc.getGasPrice(input.chain);
    nativeBalance = await rpc.getNativeBalance(input.chain, input.wallet);
  } catch {
    throw new ServiceUnavailableException({
      code: 'SWAP_PROVIDER_UNAVAILABLE',
      message: 'RPC is unavailable',
    });
  }

  if (gasPrice === null || nativeBalance === null) {
    throw new ServiceUnavailableException({
      code: 'SWAP_PROVIDER_UNAVAILABLE',
      message: 'RPC is unavailable',
    });
  }

  const gasCost = BigInt(input.gasEstimate) * BigInt(gasPrice);
  const required = input.tokenInNative ? BigInt(input.amountInBase) + gasCost : gasCost;

  if (BigInt(nativeBalance) < required) {
    throw new BadRequestException({
      code: 'SWAP_INSUFFICIENT_GAS_BALANCE',
      message: 'Native balance is below the gas requirement',
    });
  }
}
