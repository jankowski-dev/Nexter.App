import { describe, expect, it } from 'vitest';
import { resolveOnchainAvailability } from './trade-availability';

const available = {
  enabled: true,
  chainCode: 'bsc',
  chainSupported: true,
  chainExecutionEnabled: true,
  hasContract: true,
  hasAssetAddress: true,
};

describe('resolveOnchainAvailability', () => {
  it('returns available when server, chain, token and execution flags are enabled', () => {
    expect(resolveOnchainAvailability(available)).toEqual({ available: true, reason: null });
  });

  it('explains disabled server, unsupported chain, missing contract and allowlist', () => {
    expect(resolveOnchainAvailability({ ...available, enabled: false })).toEqual({
      available: false,
      reason: 'Ончейн-свопы отключены на сервере',
    });
    expect(resolveOnchainAvailability({ ...available, chainSupported: false })).toEqual({
      available: false,
      reason: 'Сеть bsc не поддерживается для ончейн-свопов',
    });
    expect(resolveOnchainAvailability({ ...available, hasContract: false })).toEqual({
      available: false,
      reason: 'У токена не указан контракт — ончейн-своп невозможен',
    });
    expect(resolveOnchainAvailability({ ...available, hasAssetAddress: false })).toEqual({
      available: false,
      reason:
        'Токен ещё не в swap-allowlist. Проверьте группу «Избранное», переключатель «Ончейн-свопы» и подождите до минуты.',
    });
  });

  it('explains per-chain execution being disabled', () => {
    expect(resolveOnchainAvailability({ ...available, chainExecutionEnabled: false })).toEqual({
      available: false,
      reason: 'On-chain исполнение для этой сети сейчас выключено.',
    });
  });
});
