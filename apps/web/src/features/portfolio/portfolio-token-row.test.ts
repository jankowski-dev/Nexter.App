import { describe, expect, it } from 'vitest';
import { orderPnlSplit } from './portfolio-token-row';

describe('orderPnlSplit', () => {
  it('uses absolute positive and negative P&L for the bar share', () => {
    expect(orderPnlSplit('80', '20')).toEqual({ positiveShare: 80, negativeShare: 20 });
    expect(orderPnlSplit('0', '0')).toEqual({ positiveShare: 0, negativeShare: 0 });
  });
});
