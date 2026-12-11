import { describe, expect, it } from 'vitest';
import type { Transaction } from '@nexter/contracts';
import { countOrderLegs } from './trade-group-drawer';

const assetId = '6f5d5a26-1f0b-4c3b-bf2f-1a7f5e8d9c01';
const otherAssetId = '7a6e6b37-2a1c-4d4c-8a3f-2b8f6f9e0d02';

function leg(subtype: Transaction['subtype'], postings: Array<[string, string]>) {
  return {
    subtype,
    postings: postings.map(([postingAssetId, amount]) => ({
      assetId: postingAssetId,
      amount,
    })),
  };
}

describe('countOrderLegs', () => {
  it('counts buys and sells by the order asset movement, including swaps', () => {
    const legs = [
      leg('buy', [[assetId, '10']]),
      leg('sell', [[assetId, '-4']]),
      leg('swap', [
        [assetId, '-6'],
        [otherAssetId, '5'],
      ]),
      leg('swap', [
        [assetId, '2'],
        [otherAssetId, '-5'],
      ]),
    ] as unknown as Transaction[];

    expect(countOrderLegs(legs, assetId)).toEqual({ buys: 2, sells: 2 });
  });
});
