export interface OnchainAvailabilityInput {
  enabled: boolean;
  chainCode: string;
  chainSupported: boolean;
  chainExecutionEnabled: boolean;
  hasContract: boolean;
  hasAssetAddress: boolean;
}

export interface OnchainAvailability {
  available: boolean;
  reason: string | null;
}

export function resolveOnchainAvailability(input: OnchainAvailabilityInput): OnchainAvailability {
  if (!input.enabled) {
    return { available: false, reason: 'Ончейн-свопы отключены на сервере' };
  }
  if (!input.chainSupported) {
    return {
      available: false,
      reason: `Сеть ${input.chainCode} не поддерживается для ончейн-свопов`,
    };
  }
  if (!input.hasContract) {
    return {
      available: false,
      reason: 'У токена не указан контракт — ончейн-своп невозможен',
    };
  }
  if (!input.hasAssetAddress) {
    return {
      available: false,
      reason:
        'Токен ещё не в swap-allowlist. Проверьте группу «Избранное», переключатель «Ончейн-свопы» и подождите до минуты.',
    };
  }
  if (!input.chainExecutionEnabled) {
    return {
      available: false,
      reason: 'On-chain исполнение для этой сети сейчас выключено.',
    };
  }
  return { available: true, reason: null };
}
