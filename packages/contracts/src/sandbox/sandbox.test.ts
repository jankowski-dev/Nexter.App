import * as sandboxContracts from './sandbox';
import { describe, expect, it } from 'vitest';
import {
  parseSandboxTokenKey,
  SANDBOX_HISTORICAL_EXECUTION_MODE,
  sandboxCoverageQuerySchema,
  sandboxCoverageResponseSchema,
  sandboxCoverageSchema,
  sandboxPresetCreateRequestSchema,
  sandboxPresetListQuerySchema,
  sandboxPresetSchema,
  sandboxReplayCoverageSchema,
  sandboxReplayCreateRequestSchema,
  sandboxReplayDetailSchema,
  sandboxReplayListQuerySchema,
  sandboxReplayListResponseSchema,
  sandboxReplayPeriodSchema,
  sandboxReplayPreflightRequestSchema,
  sandboxReplayPreflightResponseSchema,
  sandboxReplayReportResponseSchema,
  sandboxReplayStatusSchema,
  sandboxReplaySummarySchema,
  sandboxStatusSchema,
  sandboxTokenCreateRequestSchema,
  sandboxTokenKeySchema,
  sandboxTokenRefreshResponseSchema,
  sandboxTokenSchema,
  sandboxTokenUpdateRequestSchema,
} from './sandbox';

const bscKey = 'bsc:0x1111111111111111111111111111111111111111';

describe('sandbox status', () => {
  it('parses the feature flag payload', () => {
    expect(sandboxStatusSchema.parse({ enabled: true, version: 'sandbox-stage-2' })).toEqual({
      enabled: true,
      version: 'sandbox-stage-2',
    });
    expect(sandboxStatusSchema.parse({ enabled: false, version: 'sandbox-stage-2' }).enabled).toBe(
      false,
    );
  });

  it('rejects a missing flag or version', () => {
    expect(sandboxStatusSchema.safeParse({ enabled: true }).success).toBe(false);
    expect(sandboxStatusSchema.safeParse({ version: 'v1' }).success).toBe(false);
    expect(sandboxStatusSchema.safeParse({ enabled: 'yes', version: 'v1' }).success).toBe(false);
  });
});

describe('sandbox token keys', () => {
  it('parses EVM and Binance provider keys', () => {
    expect(parseSandboxTokenKey(bscKey)).toEqual({
      chain: 'bsc',
      identifier: '0x1111111111111111111111111111111111111111',
      contractAddress: '0x1111111111111111111111111111111111111111',
      baseSymbol: null,
    });

    expect(parseSandboxTokenKey('ethereum:0xAbCdEf1111111111111111111111111111111111')).toEqual({
      chain: 'ethereum',
      identifier: '0xabcdef1111111111111111111111111111111111',
      contractAddress: '0xabcdef1111111111111111111111111111111111',
      baseSymbol: null,
    });

    expect(parseSandboxTokenKey('binance:BTCUSDT')).toEqual({
      chain: 'binance',
      identifier: 'BTCUSDT',
      contractAddress: null,
      baseSymbol: 'BTC',
    });
  });

  it.each([
    'solana:0x1111111111111111111111111111111111111111',
    'bsc:0x123',
    'binance:btcusdt',
    'binance:BTC',
    '',
    'bsc:',
  ])('rejects invalid key %s', (key) => {
    expect(parseSandboxTokenKey(key)).toBeNull();
    expect(sandboxTokenKeySchema.safeParse(key).success).toBe(false);
  });
});

describe('sandbox token contracts', () => {
  it('parses a token row', () => {
    const parsed = sandboxTokenSchema.parse({
      id: '11111111-1111-4111-8111-111111111111',
      tokenKey: bscKey,
      symbol: 'CAKE',
      name: 'PancakeSwap',
      chain: 'bsc',
      contractAddress: '0x1111111111111111111111111111111111111111',
      coingeckoId: 'pancakeswap-token',
      enabled: true,
      createdAt: '2026-11-24T00:00:00.000Z',
      updatedAt: '2026-11-24T00:00:00.000Z',
    });

    expect(parsed.tokenKey).toBe(bscKey);
    expect(parsed.contractAddress).not.toBeNull();
  });

  it('trims create fields and accepts an EVM key without a repeated contract address', () => {
    const parsed = sandboxTokenCreateRequestSchema.parse({
      tokenKey: `  ${bscKey}  `,
      symbol: '  cake ',
      name: ' PancakeSwap ',
      coingeckoId: 'pancakeswap-token',
    });

    expect(parsed).toEqual({
      tokenKey: bscKey,
      symbol: 'cake',
      name: 'PancakeSwap',
      coingeckoId: 'pancakeswap-token',
    });
  });

  it('rejects an EVM contract address that does not match the key', () => {
    expect(
      sandboxTokenCreateRequestSchema.safeParse({
        tokenKey: bscKey,
        symbol: 'CAKE',
        name: 'PancakeSwap',
        contractAddress: '0x2222222222222222222222222222222222222222',
      }).success,
    ).toBe(false);
  });

  it('rejects a contract address on a Binance pair', () => {
    expect(
      sandboxTokenCreateRequestSchema.safeParse({
        tokenKey: 'binance:BTCUSDT',
        symbol: 'BTC',
        name: 'Bitcoin',
        contractAddress: bscKey.slice(4),
      }).success,
    ).toBe(false);
  });

  it.each([{ symbol: '' }, { name: 'x'.repeat(81) }, { coingeckoId: 'Not A Slug' }])(
    'rejects invalid create payload %j',
    (patch) => {
      expect(
        sandboxTokenCreateRequestSchema.safeParse({
          tokenKey: bscKey,
          symbol: 'CAKE',
          name: 'PancakeSwap',
          ...patch,
        }).success,
      ).toBe(false);
    },
  );

  it('requires at least one patch field and rejects an immutable tokenKey', () => {
    expect(sandboxTokenUpdateRequestSchema.safeParse({}).success).toBe(false);

    expect(
      sandboxTokenUpdateRequestSchema.safeParse({
        enabled: false,
        tokenKey: 'ethereum:0x2222222222222222222222222222222222222222',
      }).success,
    ).toBe(false);
    expect(sandboxTokenUpdateRequestSchema.safeParse({ chain: 'ethereum' }).success).toBe(false);
    expect(sandboxTokenUpdateRequestSchema.parse({ enabled: false })).toEqual({ enabled: false });
    expect(sandboxTokenUpdateRequestSchema.parse({ coingeckoId: null })).toEqual({
      coingeckoId: null,
    });
  });
});

describe('sandbox coverage contracts', () => {
  const coverage = {
    tokenKey: bscKey,
    timeframe: '1h',
    available: 4320,
    required: 4320,
    firstOpenTime: '2026-05-28T00:00:00.000Z',
    lastOpenTime: '2026-11-24T00:00:00.000Z',
    gaps: 0,
    synthetic: false,
    stale: false,
    status: 'ok',
    warning: null,
  };

  it('parses a full coverage row', () => {
    expect(sandboxCoverageSchema.parse(coverage)).toEqual(coverage);
  });

  it('rejects negative counts and unknown statuses', () => {
    expect(sandboxCoverageSchema.safeParse({ ...coverage, available: -1 }).success).toBe(false);
    expect(sandboxCoverageSchema.safeParse({ ...coverage, status: 'ready' }).success).toBe(false);
    expect(sandboxCoverageSchema.safeParse({ ...coverage, timeframe: '4h' }).success).toBe(false);
  });

  it('parses coverage responses and the optional token filter', () => {
    expect(sandboxCoverageResponseSchema.parse({ tokens: [coverage] }).tokens).toHaveLength(1);
    expect(sandboxCoverageQuerySchema.parse({})).toEqual({});
    expect(sandboxCoverageQuerySchema.parse({ tokenKey: bscKey })).toEqual({ tokenKey: bscKey });
    expect(sandboxCoverageQuerySchema.safeParse({ tokenKey: 'BTC' }).success).toBe(false);
  });

  it('parses a refresh response', () => {
    expect(
      sandboxTokenRefreshResponseSchema.parse({
        token: {
          id: '11111111-1111-4111-8111-111111111111',
          tokenKey: bscKey,
          symbol: 'CAKE',
          name: 'PancakeSwap',
          chain: 'bsc',
          contractAddress: '0x1111111111111111111111111111111111111111',
          coingeckoId: null,
          enabled: true,
          createdAt: '2026-11-24T00:00:00.000Z',
          updatedAt: '2026-11-24T00:00:00.000Z',
        },
        coverage,
        fetched: 4320,
      }).fetched,
    ).toBe(4320);
  });
});

describe('sandbox historical replay contracts', () => {
  const fromTime = '2025-12-11T00:00:00.000Z';
  const toTime = '2026-01-10T00:00:00.000Z';
  const createdAt = '2026-01-10T00:01:00.000Z';
  const hash = 'a'.repeat(64);

  const summary = {
    id: '11111111-1111-4111-8111-111111111111',
    name: '30 дней',
    status: 'queued',
    tokenKeys: [bscKey],
    periodDays: 30,
    fromTime,
    toTime,
    initialCapitalUsd: '1000.00',
    finalEquityUsd: null,
    returnPct: null,
    maxDrawdownPct: null,
    reportHash: null,
    strategyKey: null,
    strategyVersion: null,
    presetId: null,
    verdict: 'none',
    favorite: false,
    notes: null,
    error: null,
    queuedAt: createdAt,
    startedAt: null,
    finishedAt: null,
    archivedAt: null,
    createdAt,
    updatedAt: createdAt,
  };

  it('accepts only the replay statuses and periods', () => {
    for (const status of ['queued', 'running', 'completed', 'failed', 'cancelled']) {
      expect(sandboxReplayStatusSchema.parse(status)).toBe(status);
    }
    expect(sandboxReplayStatusSchema.safeParse('archived').success).toBe(false);

    for (const period of [30, 90, 180]) {
      expect(sandboxReplayPeriodSchema.parse(period)).toBe(period);
    }
    expect(sandboxReplayPeriodSchema.safeParse(60).success).toBe(false);
    expect(sandboxReplayPeriodSchema.safeParse('30').success).toBe(false);
  });

  it('requires a strategy for every replay create request', () => {
    const base = {
      name: 'Прогон',
      tokenKeys: [bscKey],
      periodDays: 30,
      initialCapitalUsd: '1000.00',
    };
    expect(sandboxReplayCreateRequestSchema.safeParse(base).success).toBe(false);
    expect(
      sandboxReplayCreateRequestSchema.parse({
        ...base,
        strategyKey: 'momentum_breakout',
      }).strategyKey,
    ).toBe('momentum_breakout');
  });

  it('validates the create request and defaults allowPartial', () => {
    const parsed = sandboxReplayCreateRequestSchema.parse({
      name: 'Первый прогон',
      tokenKeys: [bscKey],
      periodDays: 90,
      initialCapitalUsd: '1000.00',
      strategyKey: 'momentum_breakout',
    });
    expect(parsed).toEqual({
      name: 'Первый прогон',
      tokenKeys: [bscKey],
      periodDays: 90,
      initialCapitalUsd: '1000.00',
      strategyKey: 'momentum_breakout',
      allowPartial: false,
    });

    expect(
      sandboxReplayCreateRequestSchema.safeParse({
        name: 'Прогон',
        tokenKeys: [bscKey],
        periodDays: 60,
        initialCapitalUsd: '1000.00',
      }).success,
    ).toBe(false);
    expect(
      sandboxReplayCreateRequestSchema.safeParse({
        name: 'Прогон',
        tokenKeys: [bscKey, bscKey, bscKey, bscKey],
        periodDays: 30,
        initialCapitalUsd: '1000.00',
      }).success,
    ).toBe(false);
    expect(
      sandboxReplayCreateRequestSchema.safeParse({
        name: 'Прогон',
        tokenKeys: [],
        periodDays: 30,
        initialCapitalUsd: '1000.00',
      }).success,
    ).toBe(false);
    expect(
      sandboxReplayCreateRequestSchema.safeParse({
        name: 'Прогон',
        tokenKeys: [bscKey],
        periodDays: 30,
        initialCapitalUsd: '0',
      }).success,
    ).toBe(false);
    expect(
      sandboxReplayCreateRequestSchema.safeParse({
        name: 'Прогон',
        tokenKeys: ['solana:0x1111111111111111111111111111111111111111'],
        periodDays: 30,
        initialCapitalUsd: '1000.00',
      }).success,
    ).toBe(false);
    expect(
      sandboxReplayCreateRequestSchema.safeParse({
        name: 'Прогон',
        tokenKeys: [bscKey],
        periodDays: 30,
        initialCapitalUsd: '1000.00',
        unexpected: true,
      }).success,
    ).toBe(false);

    expect(
      sandboxReplayCreateRequestSchema.safeParse({
        name: 'Прогон',
        tokenKeys: [bscKey, bscKey],
        periodDays: 30,
        initialCapitalUsd: '1000.00',
      }).success,
    ).toBe(false);
    expect(
      sandboxReplayCreateRequestSchema.safeParse({
        name: 'Прогон',
        tokenKeys: [bscKey],
        periodDays: 30,
        initialCapitalUsd: '1000.00',
        strategyKey: 'momentum_breakout',
        seed: 2_147_483_647,
      }).success,
    ).toBe(true);

    for (const seed of [-1, 2_147_483_648, 1.5]) {
      expect(
        sandboxReplayCreateRequestSchema.safeParse({
          name: 'Прогон',
          tokenKeys: [bscKey],
          periodDays: 30,
          initialCapitalUsd: '1000.00',
          seed,
        }).success,
      ).toBe(false);
    }
  });

  it('validates the preflight request and coverage payload', () => {
    expect(
      sandboxReplayPreflightRequestSchema.parse({
        tokenKeys: [bscKey],
        periodDays: 30,
      }),
    ).toEqual({ tokenKeys: [bscKey], periodDays: 30, allowPartial: false });
    expect(
      sandboxReplayPreflightRequestSchema.safeParse({
        tokenKeys: [bscKey, bscKey],
        periodDays: 30,
      }).success,
    ).toBe(false);

    const coverage = {
      tokenKey: bscKey,
      fromTime,
      toTime,
      available: 700,
      required: 720,
      prefixBars: 100,
      gaps: 20,
      synthetic: false,
      stale: false,
      status: 'partial',
      warning: 'Доступно 700 из 720 часовых свечей.',
    };
    expect(sandboxReplayCoverageSchema.parse(coverage)).toEqual(coverage);

    const preflight = {
      fromTime,
      toTime,
      status: 'partial',
      warnings: ['Доступно 700 из 720 часовых свечей.'],
      coverage: [coverage],
    };
    expect(sandboxReplayPreflightResponseSchema.parse(preflight)).toEqual(preflight);
  });

  it('parses the list query, summary, detail and list response', () => {
    expect(sandboxReplayListQuerySchema.parse({})).toEqual({
      includeArchived: false,
      limit: 50,
      offset: 0,
    });
    expect(
      sandboxReplayListQuerySchema.parse({
        status: 'completed',
        includeArchived: 'true',
        limit: '10',
        offset: '20',
      }),
    ).toEqual({
      status: 'completed',
      includeArchived: true,
      limit: 10,
      offset: 20,
    });

    const parsed = sandboxReplaySummarySchema.parse(summary);
    expect(parsed.status).toBe('queued');
    expect(parsed.finalEquityUsd).toBeNull();

    const detail = sandboxReplayDetailSchema.parse({
      ...summary,
      settings: {
        timeframe: '1h',
        maxPositions: 3,
        maxTokenExposurePct: 40,
        maxStrategyExposurePct: 40,
        cashBufferPct: 20,
        dailyLossLimitPct: 5,
        maxDrawdownPct: 25,
        perTradeRiskPct: 2,
        minOrderUsd: '10.00',
        liquidityCapPct: 25,
        defaultStopPct: 8,
        regime: {
          fastHours: 6,
          slowHours: 24,
          longHours: 72,
          atrPeriod: 14,
          rangeWindowHours: 24,
          liquidityWindowHours: 24,
          trendSpreadPct: 1,
          trendMaxAtrPct: 5,
          rangeSpreadPct: 1,
          rangeMaxAtrPct: 4,
          crashDrawdownPct: 12,
          crashAtrPct: 3,
          recoveryConfirmBars: 3,
          regimeDwellBars: 2,
          minLiquidityUsd: '25000.00',
        },
        strategies: {
          trendPullback: {
            fastPeriod: 9,
            slowPeriod: 21,
            pullbackPct: 1,
            atrStopMult: 2,
            trailActivationPct: 4,
            trailPct: 2,
          },
          rangeReversion: { lookback: 24, bandAtrMult: 2, stopAtrMult: 2 },
          recovery: { fastPeriod: 9, confirmBars: 3, stopPct: 5, riskWeight: 0.5 },
        },
      },
      paper: {
        feeBps: 25,
        slippageBps: 10,
        liquidityCapPct: 25,
        maxPendingBars: 2,
        cooldownHoursAfterStop: 24,
        counterfactualHorizonHours: 24,
      },
      seed: 7,
      strategyParams: null,
      eventCount: 10,
      eventHash: hash,
      dataSnapshotId: 'snap-1',
      candleSnapshotHash: hash,
    });
    expect(detail.seed).toBe(7);
    expect(detail.eventHash).toBe(hash);

    const list = sandboxReplayListResponseSchema.parse({
      replays: [summary],
      total: 1,
      limit: 50,
      offset: 0,
    });
    expect(list.replays).toHaveLength(1);

    expect(
      sandboxReplaySummarySchema.safeParse({ ...summary, reportHash: 'not-a-hash' }).success,
    ).toBe(false);
    expect(sandboxReplaySummarySchema.safeParse({ ...summary, status: 'archived' }).success).toBe(
      false,
    );
  });

  it('labels the replay report as historical paper', () => {
    expect(SANDBOX_HISTORICAL_EXECUTION_MODE).toBe('historical-paper');
    expect(
      sandboxReplayReportResponseSchema.safeParse({
        executionMode: 'live-paper',
        report: null,
        notes: [],
      }).success,
    ).toBe(false);
  });
});

describe('strategy factory preset contracts', () => {
  it('validates preset create, list and response shapes', () => {
    expect(
      sandboxPresetCreateRequestSchema.safeParse({
        name: 'Momentum BSC',
        strategyKey: 'momentum_breakout',
        params: { fastPeriod: 5 },
      }).success,
    ).toBe(true);
    expect(
      sandboxPresetCreateRequestSchema.safeParse({ name: '', strategyKey: 'momentum_breakout' })
        .success,
    ).toBe(false);
    expect(
      sandboxPresetCreateRequestSchema.safeParse({
        name: 'x',
        strategyKey: 'momentum_breakout',
        extra: true,
      }).success,
    ).toBe(false);
    expect(sandboxPresetListQuerySchema.parse({ includeArchived: 'true' }).includeArchived).toBe(
      true,
    );

    expect(
      sandboxPresetSchema.safeParse({
        id: '11111111-1111-4111-8111-111111111111',
        strategyKey: 'momentum_breakout',
        strategyVersion: 1,
        name: 'Momentum BSC',
        params: { fastPeriod: 5 },
        status: 'draft',
        sourceRunId: null,
        promotedAt: null,
        createdAt: '2026-12-03T00:00:00.000Z',
        updatedAt: '2026-12-03T00:00:00.000Z',
      }).success,
    ).toBe(true);
  });
});

describe('sandbox factory contract surface', () => {
  it('does not export live-run or overview contracts', () => {
    for (const name of [
      'sandboxRunCreateRequestSchema',
      'sandboxRunUpdateRequestSchema',
      'sandboxRunStartRequestSchema',
      'sandboxRunStatusSchema',
      'sandboxRunSchema',
      'sandboxRunSummarySchema',
      'sandboxRunDetailSchema',
      'sandboxOverviewSchema',
      'sandboxReportResponseSchema',
    ]) {
      expect(name in sandboxContracts).toBe(false);
    }
  });
});
