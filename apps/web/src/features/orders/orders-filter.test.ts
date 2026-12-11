import { describe, expect, it } from 'vitest';
import { orderFilterOptions } from './orders-page';

describe('orderFilterOptions', () => {
  it('uses active, closed, losing, profitable in that order', () => {
    expect(orderFilterOptions.map((item) => item.value)).toEqual([
      'active',
      'closed',
      'losing',
      'profitable',
    ]);
  });
});
