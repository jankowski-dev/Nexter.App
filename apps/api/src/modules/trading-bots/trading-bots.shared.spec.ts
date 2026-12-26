import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  assertBudget,
  assertStaticLimit,
  iconForAudit,
  isUniqueViolation,
  parseStrategyParams,
  pctString,
  uniqueAssetIds,
} from './trading-bots.shared';

function badRequestResponse(fn: () => void): Record<string, unknown> {
  try {
    fn();
  } catch (error) {
    if (error instanceof BadRequestException) {
      return error.getResponse() as Record<string, unknown>;
    }
    throw error;
  }
  throw new Error('Expected BadRequestException');
}

describe('trading-bots shared validation helpers', () => {
  it('requires a budget of at least 100 USD in multiples of 100', () => {
    expect(() => assertBudget('100')).not.toThrow();
    expect(() => assertBudget('200.00')).not.toThrow();
    expect(badRequestResponse(() => assertBudget('99.99'))).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Budget must be at least 100 USD',
    });
    expect(badRequestResponse(() => assertBudget('150'))).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Budget must be a multiple of 100 USD',
    });
  });

  it('enforces single-token and ordered prices for static_limit', () => {
    expect(() => assertStaticLimit('momentum_breakout', {}, ['a', 'b'])).not.toThrow();
    expect(() =>
      assertStaticLimit(
        'static_limit',
        { buyPriceUsd: 2, stopPriceUsd: 1, takeProfitPriceUsd: 3 },
        ['a'],
      ),
    ).not.toThrow();
    expect(
      badRequestResponse(() =>
        assertStaticLimit(
          'static_limit',
          { buyPriceUsd: 2, stopPriceUsd: 1, takeProfitPriceUsd: 3 },
          ['a', 'b'],
        ),
      ),
    ).toMatchObject({
      code: 'BOT_STATIC_LIMIT_SINGLE_TOKEN',
      message: 'Static limit strategy requires exactly one token',
    });
    expect(
      badRequestResponse(() =>
        assertStaticLimit(
          'static_limit',
          { buyPriceUsd: 2, stopPriceUsd: 3, takeProfitPriceUsd: 4 },
          ['a'],
        ),
      ),
    ).toMatchObject({
      code: 'BOT_STATIC_LIMIT_PRICES',
      message: 'Static limit requires positive stop < buy < take prices',
    });
  });

  it('wraps strategy parameter validation errors with issues', () => {
    const schema = z.object({ thresholdPct: z.number() });
    const definition = {
      parseParams: (params: Record<string, unknown>) => schema.parse(params),
    };

    expect(parseStrategyParams(definition, { thresholdPct: 5 })).toEqual({ thresholdPct: 5 });
    const response = badRequestResponse(() =>
      parseStrategyParams(definition, { thresholdPct: 'bad' }),
    );
    expect(response).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: 'Invalid strategy parameters',
    });
    expect(Array.isArray(response.details)).toBe(true);
    expect((response.details as unknown[]).length).toBeGreaterThan(0);
  });

  it('keeps existing id, error and audit helper semantics', () => {
    expect(uniqueAssetIds(['b', 'a', 'b'])).toEqual(['b', 'a']);
    expect(isUniqueViolation({ code: '23505' })).toBe(true);
    expect(isUniqueViolation({ code: '23503' })).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(iconForAudit(undefined)).toBeUndefined();
    expect(iconForAudit(null)).toBeNull();
    expect(iconForAudit('')).toBeNull();
    expect(iconForAudit('custom')).toBe('custom');
    expect(pctString(12.5)).toBe('12.50');
    expect(pctString(0)).toBe('0.00');
  });
});
