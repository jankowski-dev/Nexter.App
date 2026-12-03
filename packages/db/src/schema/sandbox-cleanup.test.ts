import { describe, expect, it } from 'vitest';
import * as schema from './index';

describe('sandbox factory schema surface', () => {
  it('keeps only the factory sandbox tables', () => {
    for (const name of [
      'sandboxRuns',
      'sandboxRunTokens',
      'sandboxEvents',
      'sandboxPositions',
      'sandboxTrades',
      'sandboxLedgerEntries',
      'sandboxEquityPoints',
      'sandboxIntents',
      'sandboxReports',
    ]) {
      expect(name in schema).toBe(false);
    }

    expect(schema.sandboxTokens).toBeDefined();
    expect(schema.sandboxCandles).toBeDefined();
    expect(schema.sandboxReplays).toBeDefined();
    expect(schema.strategyPresets).toBeDefined();
  });
});
