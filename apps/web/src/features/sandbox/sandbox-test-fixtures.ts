import { SANDBOX_DEFAULT_PAPER_SETTINGS, SANDBOX_DEFAULT_SETTINGS } from './sandbox-defaults';
import type {
  SandboxReplayDetail,
  SandboxReplayPreflightResponse,
  SandboxReplayReportResponse,
  SandboxReplaySummary,
  SandboxRunReport,
} from '@nexter/contracts';

export const sandboxRunId = '11111111-1111-4111-8111-111111111111';
export const sandboxReplayId = '22222222-2222-4222-8222-222222222222';
export const sandboxTokenId = 'bsc:0x1111111111111111111111111111111111111111';
export const sandboxCreatedAt = '2026-11-24T00:00:00.000Z';
export const sandboxReplayFromTime = '2026-05-28T00:00:00.000Z';
export const sandboxReplayToTime = '2026-11-24T00:00:00.000Z';

export function sandboxRunReportFixture(
  overrides: Partial<SandboxRunReport> = {},
): SandboxRunReport {
  const base: { report: SandboxRunReport } = {
    report: {
      paperVersion: 'stage-1c',
      runId: sandboxRunId,
      seed: 7,
      configVersion: 'config-1',
      dataSnapshotId: 'snapshot-1',
      settingsVersion: 'settings-1',
      config: {
        runId: sandboxRunId,
        seed: 7,
        timeframe: '1h',
        tokenIds: [sandboxTokenId],
        initialCapitalUsd: '1000.00',
        feeBps: 25,
        slippageBps: 10,
        liquidityCapPct: 1,
        maxPendingBars: 1,
        cooldownHoursAfterStop: 24,
        counterfactualHorizonHours: 24,
      },
      period: {
        firstBar: Date.parse('2026-11-24T00:00:00.000Z'),
        lastBar: Date.parse('2026-11-24T05:00:00.000Z'),
        bars: 5,
        tokens: [sandboxTokenId],
      },
      metrics: {
        initialCapitalUsd: '1000.00',
        finalEquityUsd: '1042.00',
        totalReturnPct: '4.20',
        maxDrawdownPct: '3.52',
        peakEquityUsd: '1080.00',
        finalCashUsd: '426.00',
        finalPositionsValueUsd: '616.00',
        realizedPnlUsd: '8.74',
        unrealizedPnlUsd: '16.00',
        feesPaidUsd: '1.50',
        tradeCount: 2,
        wins: 1,
        losses: 1,
        winRatePct: '50.00',
        profitFactor: '2.10',
        averageWinUsd: '8.74',
        averageLossUsd: '-4.00',
        timeInMarketPct: '60.00',
        averageExposurePct: '35.00',
        perStrategy: [
          {
            strategyKey: 'trend_pullback',
            tradeCount: 2,
            wins: 1,
            losses: 1,
            realizedPnlUsd: '8.74',
            winRatePct: '50.00',
          },
        ],
        perToken: [
          {
            tokenId: sandboxTokenId,
            tradeCount: 2,
            wins: 1,
            losses: 1,
            realizedPnlUsd: '8.74',
            winRatePct: '50.00',
          },
        ],
      },
      equityCurve: [
        {
          clockTime: Date.parse('2026-11-24T00:00:00.000Z'),
          equityUsd: '1000.00',
          cashUsd: '1000.00',
          positionsValueUsd: '0.00',
          drawdownPct: '0.00',
        },
        {
          clockTime: Date.parse('2026-11-24T05:00:00.000Z'),
          equityUsd: '1042.00',
          cashUsd: '426.00',
          positionsValueUsd: '616.00',
          drawdownPct: '3.52',
        },
      ],
      positions: [
        {
          tokenId: sandboxTokenId,
          strategyKey: 'trend_pullback',
          strategyVersion: 1,
          amount: '146.31147619',
          avgCostUsd: '4.1000',
          marketPriceUsd: '4.2100',
          marketValueUsd: '616.00',
          openedAt: Date.parse(sandboxCreatedAt),
          stopLossPct: '3.00',
          takeProfitPct: null,
        },
      ],
      trades: [
        {
          tradeId: 'trade-1',
          tokenId: sandboxTokenId,
          strategyKey: 'trend_pullback',
          strategyVersion: 1,
          entryAt: Date.parse(sandboxCreatedAt),
          entryPriceUsd: '4.1000',
          entryAmount: '48.78048780',
          entryNotionalUsd: '200.00',
          entryFeeUsd: '0.50',
          entryCostBasisUsd: '200.50',
          entryIntentId: 'intent-1',
          exitAt: Date.parse('2026-11-24T05:00:00.000Z'),
          exitPriceUsd: '4.3000',
          exitAmount: '48.78048780',
          exitNotionalUsd: '209.76',
          exitFeeUsd: '0.52',
          exitReasonCode: 'TREND_PULLBACK_TRAIL',
          exitIntentId: 'intent-2',
          realizedPnlUsd: '8.74',
          status: 'closed',
        },
      ],
      intentJournal: [
        {
          intentId: 'intent-1',
          tokenId: sandboxTokenId,
          side: 'buy',
          strategyKey: 'trend_pullback',
          strategyVersion: 1,
          status: 'filled',
          requestedUsd: '200.00',
          requestedAmount: null,
          filledUsd: '200.00',
          filledAmount: '48.78048780',
          priceUsd: '4.1000',
          feeUsd: '0.50',
          reasonCode: 'RISK_PASSED',
          strategyReasonCode: 'TREND_PULLBACK_ENTRY',
          reasonText: 'Вход по откату.',
          decisionTime: Date.parse(sandboxCreatedAt),
          fillTime: Date.parse('2026-11-24T01:00:00.000Z'),
        },
      ],
      counterfactuals: [],
      eventCount: 12,
      eventHash: 'a'.repeat(64),
      ledgerEntries: 6,
      reconciliationOk: true,
      reconciliationChecks: ['event chain', 'ledger totals'],
      reportHash: 'd'.repeat(64),
    },
  };

  return { ...base.report, ...overrides };
}

export function sandboxReplaySummaryFixture(
  overrides: Partial<SandboxReplaySummary> = {},
): SandboxReplaySummary {
  return {
    id: sandboxReplayId,
    name: 'Прогон 180 дней',
    status: 'completed',
    tokenKeys: [sandboxTokenId],
    periodDays: 180,
    fromTime: sandboxReplayFromTime,
    toTime: sandboxReplayToTime,
    initialCapitalUsd: '1000.00',
    finalEquityUsd: '1042.00',
    returnPct: '4.20',
    maxDrawdownPct: '3.5200',
    reportHash: 'd'.repeat(64),
    strategyKey: null,
    strategyVersion: null,
    presetId: null,
    verdict: 'none',
    favorite: false,
    notes: null,
    error: null,
    queuedAt: sandboxCreatedAt,
    startedAt: sandboxCreatedAt,
    finishedAt: '2026-11-24T00:02:00.000Z',
    archivedAt: null,
    createdAt: sandboxCreatedAt,
    updatedAt: sandboxCreatedAt,
    ...overrides,
  };
}

export function sandboxReplayDetailFixture(
  overrides: Partial<SandboxReplayDetail> = {},
): SandboxReplayDetail {
  return {
    ...sandboxReplaySummaryFixture(),
    settings: SANDBOX_DEFAULT_SETTINGS,
    paper: SANDBOX_DEFAULT_PAPER_SETTINGS,
    strategyParams: null,
    seed: 7,
    eventCount: 120,
    eventHash: 'e'.repeat(64),
    dataSnapshotId: 'snapshot-replay-1',
    candleSnapshotHash: 'f'.repeat(64),
    ...overrides,
  };
}

export function sandboxReplayPreflightFixture(
  overrides: Partial<SandboxReplayPreflightResponse> = {},
): SandboxReplayPreflightResponse {
  return {
    fromTime: sandboxReplayFromTime,
    toTime: sandboxReplayToTime,
    status: 'ok',
    warnings: [],
    coverage: [
      {
        tokenKey: sandboxTokenId,
        fromTime: sandboxReplayFromTime,
        toTime: sandboxReplayToTime,
        available: 4320,
        required: 4320,
        prefixBars: 0,
        gaps: 0,
        synthetic: false,
        stale: false,
        status: 'ok',
        warning: null,
      },
    ],
    ...overrides,
  };
}

export function sandboxReplayReportResponseFixture(
  overrides: Partial<SandboxReplayReportResponse> = {},
): SandboxReplayReportResponse {
  const report = sandboxRunReportFixture();
  return {
    executionMode: 'historical-paper',
    report: {
      ...report,
      runId: sandboxReplayId,
      dataSnapshotId: 'snapshot-replay-1',
      eventCount: 120,
      eventHash: 'e'.repeat(64),
      config: { ...report.config, runId: sandboxReplayId },
      counterfactuals: [
        {
          tokenId: sandboxTokenId,
          decisionTime: Date.parse(sandboxCreatedAt),
          reasonCode: 'STRATEGY_NO_SIGNAL',
          entryAt: null,
          entryPriceUsd: null,
          exitAt: null,
          exitPriceUsd: null,
          returnPct: null,
          outcome: 'neutral',
          hindsight: true,
          usedForDecisions: false,
        },
        {
          tokenId: sandboxTokenId,
          decisionTime: Date.parse('2026-11-24T01:00:00.000Z'),
          reasonCode: 'RISK_BLOCKED',
          entryAt: Date.parse('2026-11-24T01:00:00.000Z'),
          entryPriceUsd: '4.1000',
          exitAt: Date.parse('2026-11-24T03:00:00.000Z'),
          exitPriceUsd: '4.3050',
          returnPct: '5.00',
          outcome: 'missed_opportunity',
          hindsight: true,
          usedForDecisions: false,
        },
      ],
    },
    notes: [
      'Historical-paper replay over 1h closed candles only.',
      'The full hash-chained event journal is not persisted for replays.',
    ],
    identity: {
      reportHash: report.reportHash,
      eventHash: 'e'.repeat(64),
      eventCount: 120,
      dataSnapshotId: 'snapshot-replay-1',
      candleSnapshotHash: 'c'.repeat(64),
      configVersion: report.configVersion,
      settingsVersion: report.settingsVersion,
      seed: report.seed,
    },
    ...overrides,
  };
}
