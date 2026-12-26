import { describe, expect, it } from 'vitest';
import { assertBalanced, buySourceId, cashSourceId, sellSourceId } from './notion-import.control';

function posting(
  overrides: Partial<{ accountId: string; assetId: string; amount: string; usdValue: string }> = {},
) {
  return {
    transactionId: '',
    accountId: 'wallet',
    assetId: 'usdt',
    amount: '1',
    usdValue: '1',
    ...overrides,
  };
}

describe('notion-import control helpers', () => {
  it('builds stable notion source ids', () => {
    expect(buySourceId('101')).toBe('notion:order:101:buy');
    expect(sellSourceId('101')).toBe('notion:order:101:sell');
    expect(cashSourceId('d1')).toBe('notion:transaction:d1');
  });

  it('accepts balanced postings across assets', () => {
    expect(() =>
      assertBalanced([
        posting({ accountId: 'wallet', assetId: 'usdt', amount: '-100', usdValue: '-100' }),
        posting({ accountId: 'external', assetId: 'usdt', amount: '100', usdValue: '100' }),
        posting({ accountId: 'wallet', assetId: 'token', amount: '10', usdValue: '100' }),
        posting({ accountId: 'external', assetId: 'token', amount: '-10', usdValue: '-100' }),
      ]),
    ).not.toThrow();
  });

  it('rejects unbalanced postings', () => {
    expect(() =>
      assertBalanced([
        posting({ accountId: 'wallet', assetId: 'usdt', amount: '-1', usdValue: '-1' }),
      ]),
    ).toThrow('Imported ledger postings are not balanced');
  });

  it('enforces decimal precision and magnitude limits', () => {
    expect(() =>
      assertBalanced([posting({ amount: '0.0000000000000000001', usdValue: '0' })]),
    ).toThrow('Import amount supports at most 18 decimal places');
    expect(() => assertBalanced([posting({ usdValue: '0.000000001' })])).toThrow(
      'Import USD value supports at most 8 decimal places',
    );
    expect(() => assertBalanced([posting({ amount: '1000000000000000000' })])).toThrow(
      'Import posting is too large',
    );
  });
});
