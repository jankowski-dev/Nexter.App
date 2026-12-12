import { describe, expect, it } from 'vitest';
import { MANUAL_OPERATION_INVALIDATION_KEYS } from './manual-operation-dialog';

describe('manual operation invalidation', () => {
  it('refreshes the journal after a manual operation', () => {
    expect(MANUAL_OPERATION_INVALIDATION_KEYS).toContain('journal');
  });
});
