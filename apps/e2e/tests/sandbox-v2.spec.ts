import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { generateSync } from 'otplib';
import { Client } from 'pg';

const setupToken = process.env.SETUP_TOKEN ?? '';
const password = 'correct horse battery staple';

test.skip(
  process.env.NEXTER_TEST_DB !== '1',
  'Set NEXTER_TEST_DB=1 and use a dedicated test database; this suite truncates auth tables.',
);

test.beforeAll(async () => {
  if (process.env.NEXTER_TEST_DB !== '1') return;
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      'truncate table prices, market_quotes, audit_log, sessions, settings, rate_limits, users restart identity cascade',
    );
  } finally {
    await client.end();
  }
});

async function setupOwner(page: Page): Promise<void> {
  const email = `playwright-sandbox-v2-${Date.now()}@example.com`;
  await page.goto('/setup');
  await page.getByLabel('Токен настройки').fill(setupToken);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль (минимум 12 символов)').fill(password);
  await page.getByLabel('Повторите пароль').fill(password);
  await page.getByRole('button', { name: 'Создать владельца' }).click();
  await page.getByRole('button', { name: 'Я сохранил коды — продолжить' }).click();
  const secret = (await page.locator('code').textContent())?.trim() ?? '';
  await page.getByLabel('Код из приложения').fill(generateSync({ secret }));
  await page.getByRole('button', { name: 'Включить 2FA' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

const BTC_KEY = 'binance:BTCUSDT';
const POP_KEY = 'bsc:0x1111111111111111111111111111111111111111';
const DOGE_KEY = 'binance:DOGEUSDT';
const XNY_KEY = 'bsc:0x9999999999999999999999999999999999999999';

const COMPLETED_ID = '22222222-2222-4222-8222-222222222222';
const QUEUED_ID = '33333333-3333-4333-8333-333333333333';
const FAILED_ID = '44444444-4444-4444-8444-444444444444';
const ARCHIVED_ID = '55555555-5555-4555-8555-555555555555';
const CREATED_ID = '88888888-8888-4888-8888-888888888888';
const PRESET_ACTIVE_ID = '66666666-6666-4666-8666-666666666666';
const PRESET_ARCHIVED_ID = '77777777-7777-4777-8777-777777777777';
const PRESET_CREATED_ID = '12121212-1212-4121-8121-121212121212';

const DEFAULT_SETTINGS = {
  timeframe: '1h',
  maxPositions: 5,
  maxTokenExposurePct: 20,
  maxStrategyExposurePct: 40,
  cashBufferPct: 10,
  dailyLossLimitPct: 2,
  maxDrawdownPct: 15,
  perTradeRiskPct: 1,
  minOrderUsd: '10',
  liquidityCapPct: 1,
  defaultStopPct: 3,
  regime: {
    fastHours: 24,
    slowHours: 168,
    longHours: 720,
    atrPeriod: 14,
    rangeWindowHours: 72,
    liquidityWindowHours: 24,
    trendSpreadPct: 0.5,
    trendMaxAtrPct: 8,
    rangeSpreadPct: 0.75,
    rangeMaxAtrPct: 3.5,
    crashDrawdownPct: 12,
    crashAtrPct: 10,
    recoveryConfirmBars: 3,
    regimeDwellBars: 3,
    minLiquidityUsd: '50000',
  },
  strategies: {
    trendPullback: {
      fastPeriod: 24,
      slowPeriod: 168,
      pullbackPct: 2,
      atrStopMult: 2.5,
      trailActivationPct: 5,
      trailPct: 5,
    },
    rangeReversion: { lookback: 72, bandAtrMult: 1.5, stopAtrMult: 2 },
    recovery: { fastPeriod: 24, confirmBars: 3, stopPct: 3, riskWeight: 0.5 },
  },
};

const DEFAULT_PAPER = {
  feeBps: 25,
  slippageBps: 10,
  liquidityCapPct: 1,
  maxPendingBars: 1,
  cooldownHoursAfterStop: 24,
  counterfactualHorizonHours: 24,
};

const STRATEGIES = [
  {
    key: 'momentum_breakout',
    name: 'Импульсный пробой',
    description: 'Покупает импульс после консолидации.',
    guide: 'Стратегия входит при пробое импульса.',
    bestFor: 'Трендовые участки.',
    risks: 'Ложные пробои в боковике.',
    icon: 'rocket',
    kind: 'system',
    defaultParams: {
      fastPeriod: 5,
      slowPeriod: 20,
      minChange24hPct: 1,
      takeProfitPct: 5,
      stopLossPct: 3,
    },
    paramFields: [
      { key: 'fastPeriod', label: 'Быстрая SMA', unit: 'бар', min: 1, max: 100, integer: true },
      { key: 'slowPeriod', label: 'Медленная SMA', unit: 'бар', min: 2, max: 200, integer: true },
      { key: 'minChange24hPct', label: 'Мин. импульс 24ч', unit: '%', min: 0, max: 50 },
      { key: 'takeProfitPct', label: 'Тейк-профит', unit: '%', min: 0, max: 100 },
      { key: 'stopLossPct', label: 'Стоп-лосс', unit: '%', min: 0.1, max: 100 },
    ],
  },
  {
    key: 'dca_dip',
    name: 'Докупка на просадке',
    description: 'Усредняет позицию по шагам.',
    guide: 'Покупает на просадке от якоря.',
    bestFor: 'Боковое движение.',
    risks: 'Затяжной тренд вниз.',
    icon: 'layers',
    kind: 'system',
    defaultParams: {
      anchorLookback: 24,
      dipPct: 2.5,
      maxAdds: 3,
      takeProfitPct: 6,
      stopLossPct: 8,
    },
    paramFields: [
      { key: 'anchorLookback', label: 'Окно якоря', unit: 'бар', min: 1, max: 200, integer: true },
      { key: 'dipPct', label: 'Просадка для покупки', unit: '%', min: 0, max: 50 },
      { key: 'maxAdds', label: 'Макс. докупок', min: 1, max: 10, integer: true },
      { key: 'takeProfitPct', label: 'Тейк-профит', unit: '%', min: 0, max: 100 },
      { key: 'stopLossPct', label: 'Стоп-лосс', unit: '%', min: 0.1, max: 100 },
    ],
  },
];

const COVERAGE = {
  btc: {
    tokenKey: BTC_KEY,
    timeframe: '1h',
    available: 6480,
    required: 6480,
    firstOpenTime: '2026-01-01T00:00:00.000Z',
    lastOpenTime: '2026-12-20T12:00:00.000Z',
    gaps: 0,
    synthetic: false,
    stale: false,
    status: 'ok',
    warning: null,
  },
  pop: {
    tokenKey: POP_KEY,
    timeframe: '1h',
    available: 5520,
    required: 6480,
    firstOpenTime: '2026-05-01T00:00:00.000Z',
    lastOpenTime: '2026-12-20T12:00:00.000Z',
    gaps: 0,
    synthetic: false,
    stale: false,
    status: 'partial',
    warning: 'POP: доступно 50 дн. вместо 90 — окно будет сокращено',
  },
  doge: {
    tokenKey: DOGE_KEY,
    timeframe: '1h',
    available: 6480,
    required: 6480,
    firstOpenTime: '2026-01-01T00:00:00.000Z',
    lastOpenTime: '2026-12-20T12:00:00.000Z',
    gaps: 0,
    synthetic: false,
    stale: false,
    status: 'ok',
    warning: null,
  },
};

function replaySummary(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    tokenKeys: [BTC_KEY],
    periodDays: 90,
    fromTime: '2026-09-21T12:00:00.000Z',
    toTime: '2026-12-20T12:00:00.000Z',
    initialCapitalUsd: '1000.00',
    finalEquityUsd: null,
    returnPct: null,
    maxDrawdownPct: null,
    reportHash: null,
    strategyKey: 'momentum_breakout',
    strategyVersion: 1,
    presetId: null,
    verdict: 'none',
    favorite: false,
    notes: null,
    error: null,
    queuedAt: '2026-12-19T18:00:00.000Z',
    startedAt: null,
    finishedAt: null,
    archivedAt: null,
    createdAt: '2026-12-19T18:00:00.000Z',
    updatedAt: '2026-12-19T18:00:00.000Z',
    ...overrides,
  };
}

function buildReportResponse() {
  const report = {
    paperVersion: 'stage-1c',
    runId: COMPLETED_ID,
    seed: 20261219,
    configVersion: 'config-1',
    dataSnapshotId: 'snapshot-replay-1',
    settingsVersion: 'settings-1',
    config: {
      runId: COMPLETED_ID,
      seed: 20261219,
      timeframe: '1h',
      tokenIds: [BTC_KEY],
      initialCapitalUsd: '1000.00',
      feeBps: 25,
      slippageBps: 10,
      liquidityCapPct: 1,
      maxPendingBars: 1,
      cooldownHoursAfterStop: 24,
      counterfactualHorizonHours: 24,
    },
    period: {
      firstBar: Date.parse('2026-09-21T12:00:00.000Z'),
      lastBar: Date.parse('2026-12-20T12:00:00.000Z'),
      bars: 2160,
      tokens: [BTC_KEY],
    },
    metrics: {
      initialCapitalUsd: '1000.00',
      finalEquityUsd: '1125.00',
      totalReturnPct: '12.50',
      maxDrawdownPct: '4.20',
      peakEquityUsd: '1180.00',
      finalCashUsd: '425.00',
      finalPositionsValueUsd: '700.00',
      realizedPnlUsd: '125.00',
      unrealizedPnlUsd: '0.00',
      feesPaidUsd: '12.50',
      tradeCount: 14,
      wins: 9,
      losses: 5,
      winRatePct: '64.29',
      profitFactor: '2.10',
      averageWinUsd: '35.06',
      averageLossUsd: '-15.00',
      timeInMarketPct: '43.20',
      averageExposurePct: '31.40',
      perStrategy: [
        {
          strategyKey: 'momentum_breakout',
          tradeCount: 14,
          wins: 9,
          losses: 5,
          realizedPnlUsd: '125.00',
          winRatePct: '64.29',
        },
      ],
      perToken: [
        {
          tokenId: BTC_KEY,
          tradeCount: 14,
          wins: 9,
          losses: 5,
          realizedPnlUsd: '125.00',
          winRatePct: '64.29',
        },
      ],
    },
    equityCurve: [
      {
        clockTime: Date.parse('2026-09-21T12:00:00.000Z'),
        equityUsd: '1000.00',
        cashUsd: '1000.00',
        positionsValueUsd: '0.00',
        drawdownPct: '0.00',
      },
      {
        clockTime: Date.parse('2026-10-20T12:00:00.000Z'),
        equityUsd: '1048.00',
        cashUsd: '620.00',
        positionsValueUsd: '428.00',
        drawdownPct: '1.80',
      },
      {
        clockTime: Date.parse('2026-11-20T12:00:00.000Z'),
        equityUsd: '1086.00',
        cashUsd: '510.00',
        positionsValueUsd: '576.00',
        drawdownPct: '0.00',
      },
      {
        clockTime: Date.parse('2026-12-20T12:00:00.000Z'),
        equityUsd: '1125.00',
        cashUsd: '425.00',
        positionsValueUsd: '700.00',
        drawdownPct: '0.00',
      },
    ],
    positions: [
      {
        tokenId: BTC_KEY,
        strategyKey: 'momentum_breakout',
        strategyVersion: 1,
        amount: '0.007572',
        avgCostUsd: '92380.00',
        marketPriceUsd: '92400.00',
        marketValueUsd: '700.00',
        openedAt: Date.parse('2026-12-17T10:00:00.000Z'),
        stopLossPct: '3.00',
        takeProfitPct: '5.00',
      },
    ],
    trades: [
      {
        tradeId: 'trade-1',
        tokenId: BTC_KEY,
        strategyKey: 'momentum_breakout',
        strategyVersion: 1,
        entryAt: Date.parse('2026-12-02T10:00:00.000Z'),
        entryPriceUsd: '90120.00',
        entryAmount: '0.0111',
        entryNotionalUsd: '1000.33',
        entryFeeUsd: '2.50',
        entryCostBasisUsd: '1002.83',
        entryIntentId: 'intent-1',
        exitAt: Date.parse('2026-12-05T15:00:00.000Z'),
        exitPriceUsd: '93810.00',
        exitAmount: '0.0111',
        exitNotionalUsd: '1041.29',
        exitFeeUsd: '2.60',
        exitReasonCode: 'MOMENTUM_TAKE_PROFIT',
        exitIntentId: 'intent-2',
        realizedPnlUsd: '35.86',
        status: 'closed',
      },
    ],
    intentJournal: [
      {
        intentId: 'intent-1',
        tokenId: BTC_KEY,
        side: 'buy',
        strategyKey: 'momentum_breakout',
        strategyVersion: 1,
        status: 'filled',
        requestedUsd: '1000.00',
        requestedAmount: null,
        filledUsd: '1000.33',
        filledAmount: '0.0111',
        priceUsd: '90120.00',
        feeUsd: '2.50',
        reasonCode: 'RISK_PASSED',
        strategyReasonCode: 'MOMENTUM_ENTRY',
        reasonText: 'Импульс подтверждён.',
        decisionTime: Date.parse('2026-12-02T10:00:00.000Z'),
        fillTime: Date.parse('2026-12-02T11:00:00.000Z'),
      },
    ],
    counterfactuals: [
      {
        tokenId: BTC_KEY,
        decisionTime: Date.parse('2026-11-28T10:00:00.000Z'),
        reasonCode: 'RISK_BLOCKED',
        entryAt: Date.parse('2026-11-28T10:00:00.000Z'),
        entryPriceUsd: '91000.00',
        exitAt: Date.parse('2026-11-29T10:00:00.000Z'),
        exitPriceUsd: '95550.00',
        returnPct: '5.00',
        outcome: 'missed_opportunity',
        hindsight: true,
        usedForDecisions: false,
      },
    ],
    eventCount: 412,
    eventHash: 'e'.repeat(64),
    ledgerEntries: 42,
    reconciliationOk: true,
    reconciliationChecks: ['event chain', 'ledger totals'],
    reportHash: 'd'.repeat(64),
  };
  return {
    executionMode: 'historical-paper',
    report,
    notes: [
      'Historical-paper replay over 1h closed candles only.',
      'The full hash-chained event journal is not persisted for replays.',
    ],
    identity: {
      reportHash: 'd'.repeat(64),
      eventHash: 'e'.repeat(64),
      eventCount: 412,
      dataSnapshotId: 'snapshot-replay-1',
      candleSnapshotHash: 'c'.repeat(64),
      configVersion: 'config-1',
      settingsVersion: 'settings-1',
      seed: 20261219,
    },
  };
}

test('Sandbox V2: journal, library, tokens, wizard, report and mobile', async ({ page }) => {
  test.setTimeout(240_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  const shotsDir = process.env.SANDBOX_V2_SHOTS_DIR;
  if (shotsDir) mkdirSync(shotsDir, { recursive: true });
  const shot = async (name: string) => {
    if (!shotsDir) return;
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(120);
    await page.screenshot({ path: join(shotsDir, name), fullPage: true });
  };

  const tokens: Array<Record<string, unknown>> = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      tokenKey: BTC_KEY,
      symbol: 'BTC',
      name: 'Bitcoin',
      chain: 'binance',
      contractAddress: null,
      coingeckoId: 'bitcoin',
      enabled: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      tokenKey: POP_KEY,
      symbol: 'POP',
      name: 'Popcat',
      chain: 'bsc',
      contractAddress: '0x1111111111111111111111111111111111111111',
      coingeckoId: 'popcat',
      enabled: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];
  const coverage: Array<Record<string, unknown>> = [COVERAGE.btc, COVERAGE.pop];
  let presets: Array<Record<string, unknown>> = [
    {
      id: PRESET_ACTIVE_ID,
      strategyKey: 'momentum_breakout',
      strategyVersion: 1,
      name: 'Импульс BTC 5/20',
      params: {
        fastPeriod: 5,
        slowPeriod: 20,
        minChange24hPct: 1,
        takeProfitPct: 5,
        stopLossPct: 3,
      },
      status: 'testing',
      sourceRunId: null,
      promotedAt: null,
      createdAt: '2026-12-18T10:00:00.000Z',
      updatedAt: '2026-12-18T10:00:00.000Z',
    },
    {
      id: PRESET_ARCHIVED_ID,
      strategyKey: 'dca_dip',
      strategyVersion: 1,
      name: 'Старый пресет',
      params: { anchorLookback: 24, dipPct: 2.5, maxAdds: 3, takeProfitPct: 6, stopLossPct: 8 },
      status: 'archived',
      sourceRunId: null,
      promotedAt: null,
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z',
    },
  ];
  const completedSummary = replaySummary({
    id: COMPLETED_ID,
    name: 'Импульс BTC · 90д',
    status: 'completed',
    finalEquityUsd: '1125.00',
    returnPct: '12.50',
    maxDrawdownPct: '4.20',
    reportHash: 'd'.repeat(64),
    verdict: 'promising',
    favorite: true,
    notes: 'Пробой хорошо отработал на трендовых участках BTC.',
    startedAt: '2026-12-19T18:00:05.000Z',
    finishedAt: '2026-12-19T18:02:00.000Z',
  });
  const queuedSummary = replaySummary({
    id: QUEUED_ID,
    name: 'Bollinger LINK · 30д',
    status: 'queued',
    periodDays: 30,
    strategyKey: 'dca_dip',
    tokenKeys: [POP_KEY],
    queuedAt: '2026-12-20T09:00:00.000Z',
    createdAt: '2026-12-20T09:00:00.000Z',
  });
  const failedSummary = replaySummary({
    id: FAILED_ID,
    name: 'Импульс POP · 30д',
    status: 'failed',
    periodDays: 30,
    tokenKeys: [POP_KEY],
    queuedAt: '2026-12-19T09:00:00.000Z',
    finishedAt: '2026-12-19T09:01:00.000Z',
    error: 'Недостаточно свечей 1h в окне оценки после прогрева: доступно 412 из 720.',
  });
  const archivedSummary = replaySummary({
    id: ARCHIVED_ID,
    name: 'Архивный прогон',
    status: 'completed',
    finalEquityUsd: '980.00',
    returnPct: '-2.00',
    maxDrawdownPct: '8.00',
    archivedAt: '2026-12-18T12:00:00.000Z',
  });
  let summaries: Array<Record<string, unknown>> = [
    completedSummary,
    queuedSummary,
    failedSummary,
    archivedSummary,
  ];
  const details = new Map<string, Record<string, unknown>>();
  details.set(COMPLETED_ID, {
    ...completedSummary,
    presetId: PRESET_ACTIVE_ID,
    settings: DEFAULT_SETTINGS,
    paper: DEFAULT_PAPER,
    strategyParams: {
      fastPeriod: 5,
      slowPeriod: 20,
      minChange24hPct: 1,
      takeProfitPct: 5,
      stopLossPct: 3,
    },
    seed: 20261219,
    eventCount: 412,
    eventHash: 'e'.repeat(64),
    dataSnapshotId: 'snapshot-replay-1',
    candleSnapshotHash: 'c'.repeat(64),
  });
  details.set(QUEUED_ID, {
    ...queuedSummary,
    settings: DEFAULT_SETTINGS,
    paper: DEFAULT_PAPER,
    strategyParams: {
      anchorLookback: 24,
      dipPct: 2.5,
      maxAdds: 3,
      takeProfitPct: 6,
      stopLossPct: 8,
    },
    seed: 101,
    eventCount: null,
    eventHash: null,
    dataSnapshotId: null,
    candleSnapshotHash: null,
  });
  details.set(FAILED_ID, {
    ...failedSummary,
    settings: DEFAULT_SETTINGS,
    paper: DEFAULT_PAPER,
    strategyParams: null,
    seed: 102,
    eventCount: null,
    eventHash: null,
    dataSnapshotId: null,
    candleSnapshotHash: null,
  });
  details.set(ARCHIVED_ID, {
    ...archivedSummary,
    settings: DEFAULT_SETTINGS,
    paper: DEFAULT_PAPER,
    strategyParams: null,
    seed: 103,
    eventCount: 10,
    eventHash: null,
    dataSnapshotId: null,
    candleSnapshotHash: null,
  });

  let createdDetail: Record<string, unknown> | null = null;
  let lastCreateBody: Record<string, unknown> | null = null;

  await page.route('**/api/v1/trading-bots/strategies', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: STRATEGIES }),
    });
  });

  await page.route('**/api/v1/sandbox/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

    if (path === '/api/v1/sandbox/status') {
      return json({ enabled: true, version: 'sandbox-stage-2' });
    }

    if (path === '/api/v1/sandbox/tokens' && method === 'GET') {
      return json({ tokens });
    }
    if (path === '/api/v1/sandbox/tokens' && method === 'POST') {
      const body = request.postDataJSON() as Record<string, unknown>;
      const token = {
        id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        tokenKey: body.tokenKey,
        symbol: 'DOGE',
        name: 'Dogecoin',
        chain: 'binance',
        contractAddress: null,
        coingeckoId: 'dogecoin',
        enabled: true,
        createdAt: '2026-12-20T12:00:00.000Z',
        updatedAt: '2026-12-20T12:00:00.000Z',
      };
      tokens.push(token);
      coverage.push(COVERAGE.doge);
      return json(token, 201);
    }
    if (path.startsWith('/api/v1/sandbox/tokens/') && path.endsWith('/refresh')) {
      const tokenId = path.split('/')[5];
      const token = tokens.find((item) => item.id === tokenId);
      const cov = coverage.find((item) => item.tokenKey === token?.tokenKey) ?? COVERAGE.btc;
      return json({ token, coverage: cov, fetched: 360 });
    }
    if (path.startsWith('/api/v1/sandbox/tokens/') && method === 'PATCH') {
      const tokenId = path.split('/')[5];
      const body = request.postDataJSON() as Record<string, unknown>;
      const token = tokens.find((item) => item.id === tokenId);
      if (token) Object.assign(token, body, { updatedAt: '2026-12-20T12:05:00.000Z' });
      return json(token);
    }
    if (path === '/api/v1/sandbox/tokens/candidates') {
      return json({
        candidates: [
          {
            assetId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
            tokenKey: DOGE_KEY,
            symbol: 'DOGE',
            name: 'Dogecoin',
            chain: 'binance',
            contractAddress: null,
            eligible: true,
            reason: null,
          },
          {
            assetId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
            tokenKey: XNY_KEY,
            symbol: 'XNY',
            name: 'Xenyo',
            chain: 'bsc',
            contractAddress: null,
            eligible: false,
            reason: 'В базе токенов не указан контракт',
          },
        ],
      });
    }
    if (path === '/api/v1/sandbox/coverage') {
      return json({ tokens: coverage });
    }

    if (path === '/api/v1/sandbox/presets' && method === 'GET') {
      const includeArchived = url.searchParams.get('includeArchived') === 'true';
      return json({
        presets: includeArchived
          ? presets
          : presets.filter((preset) => preset.status !== 'archived'),
      });
    }
    if (path === '/api/v1/sandbox/presets' && method === 'POST') {
      const body = request.postDataJSON() as Record<string, unknown>;
      const created = {
        id: PRESET_CREATED_ID,
        strategyKey: body.strategyKey,
        strategyVersion: 1,
        name: body.name,
        params: body.params ?? {},
        status: 'draft',
        sourceRunId: null,
        promotedAt: null,
        createdAt: '2026-12-20T12:10:00.000Z',
        updatedAt: '2026-12-20T12:10:00.000Z',
      };
      presets = [created, ...presets];
      return json(created, 201);
    }
    if (path.startsWith('/api/v1/sandbox/presets/') && method === 'PATCH') {
      const id = path.split('/')[5];
      const body = request.postDataJSON() as Record<string, unknown>;
      const preset = presets.find((item) => item.id === id);
      if (preset) Object.assign(preset, body, { updatedAt: '2026-12-20T12:11:00.000Z' });
      return json(preset);
    }
    if (path.endsWith('/promote') && method === 'POST') {
      const id = path.split('/')[5];
      const preset = presets.find((item) => item.id === id);
      if (preset)
        Object.assign(preset, { status: 'promoted', promotedAt: '2026-12-20T12:12:00.000Z' });
      return json(preset);
    }
    if (path.endsWith('/archive') && method === 'POST') {
      const id = path.split('/')[5];
      const preset = presets.find((item) => item.id === id);
      if (preset) Object.assign(preset, { status: 'archived' });
      return json(preset);
    }

    if (path === '/api/v1/sandbox/replays/preflight' && method === 'POST') {
      const body = request.postDataJSON() as { tokenKeys: string[]; periodDays: number };
      const partial = body.tokenKeys.includes(POP_KEY);
      const end = Date.parse('2026-12-20T12:00:00.000Z');
      const evalHours = partial ? 1200 : body.periodDays * 24;
      const fromTime = new Date(end - evalHours * 3_600_000).toISOString();
      const toTime = new Date(end).toISOString();
      return json({
        fromTime,
        toTime,
        status: partial ? 'partial' : 'ok',
        warnings: partial
          ? [`POP: доступно 50 дн. вместо ${body.periodDays} — окно будет сокращено`]
          : [],
        coverage: body.tokenKeys.map((tokenKey) => ({
          tokenKey,
          fromTime,
          toTime,
          available: partial && tokenKey === POP_KEY ? 5520 : 6480,
          required: (body.periodDays + 180) * 24,
          prefixBars: 4320,
          gaps: 0,
          synthetic: false,
          stale: false,
          status: partial && tokenKey === POP_KEY ? 'partial' : 'ok',
          warning:
            partial && tokenKey === POP_KEY
              ? 'POP: доступно 50 дн. вместо 90 — окно будет сокращено'
              : null,
        })),
      });
    }

    if (path === '/api/v1/sandbox/replays' && method === 'GET') {
      return json({ replays: summaries, total: summaries.length, limit: 100, offset: 0 });
    }
    if (path === '/api/v1/sandbox/replays' && method === 'POST') {
      const body = request.postDataJSON() as Record<string, unknown>;
      lastCreateBody = body;
      const summary = replaySummary({
        id: CREATED_ID,
        name: body.name,
        status: 'queued',
        tokenKeys: body.tokenKeys,
        periodDays: body.periodDays,
        initialCapitalUsd: body.initialCapitalUsd,
        strategyKey: body.strategyKey,
        strategyVersion: 1,
        presetId: body.presetId ?? null,
        queuedAt: '2026-12-20T12:15:00.000Z',
        createdAt: '2026-12-20T12:15:00.000Z',
      });
      createdDetail = {
        ...summary,
        settings: body.settings ?? DEFAULT_SETTINGS,
        paper: body.paper ?? DEFAULT_PAPER,
        strategyParams: body.strategyParams ?? {},
        seed: 555,
        eventCount: null,
        eventHash: null,
        dataSnapshotId: null,
        candleSnapshotHash: null,
      };
      summaries = [summary, ...summaries];
      return json(createdDetail, 201);
    }

    if (path === `/api/v1/sandbox/replays/${CREATED_ID}/cancel` && method === 'POST') {
      if (createdDetail) {
        const updated = {
          ...createdDetail,
          status: 'cancelled',
          finishedAt: '2026-12-20T12:16:00.000Z',
        };
        createdDetail = updated;
        summaries = summaries.map((item) =>
          item.id === CREATED_ID
            ? { ...item, status: 'cancelled', finishedAt: updated.finishedAt }
            : item,
        );
        return json(updated);
      }
    }
    if (path === `/api/v1/sandbox/replays/${COMPLETED_ID}` && method === 'GET') {
      return json(details.get(COMPLETED_ID));
    }
    if (path === `/api/v1/sandbox/replays/${COMPLETED_ID}` && method === 'PATCH') {
      const body = request.postDataJSON() as Record<string, unknown>;
      const current = details.get(COMPLETED_ID)!;
      const updated = { ...current, ...body, updatedAt: '2026-12-20T12:20:00.000Z' };
      details.set(COMPLETED_ID, updated);
      summaries = summaries.map((item) =>
        item.id === COMPLETED_ID ? { ...item, ...body, updatedAt: updated.updatedAt } : item,
      );
      return json(updated);
    }
    if (path === `/api/v1/sandbox/replays/${CREATED_ID}` && method === 'GET') {
      return json(createdDetail);
    }
    if (path === `/api/v1/sandbox/replays/${COMPLETED_ID}/report.json`) {
      return json(buildReportResponse());
    }
    if (path === `/api/v1/sandbox/replays/${COMPLETED_ID}/chart`) {
      return json({
        replayId: COMPLETED_ID,
        tokens: [
          {
            tokenId: BTC_KEY,
            candles: [
              {
                time: Date.parse('2026-12-02T10:00:00.000Z'),
                openUsd: '89900.00',
                highUsd: '90500.00',
                lowUsd: '89700.00',
                closeUsd: '90120.00',
              },
              {
                time: Date.parse('2026-12-05T15:00:00.000Z'),
                openUsd: '92000.00',
                highUsd: '94000.00',
                lowUsd: '91800.00',
                closeUsd: '93810.00',
              },
            ],
          },
        ],
        actions: [
          {
            id: 'action-1',
            tokenId: BTC_KEY,
            time: Date.parse('2026-12-02T10:00:00.000Z'),
            kind: 'buy',
            priceUsd: '90120.00',
            amountUsd: '1000.33',
            pnlUsd: null,
            reasonCode: 'MOMENTUM_ENTRY',
            reasonText: 'Импульс подтверждён.',
            intentId: 'intent-1',
            tradeId: 'trade-1',
          },
          {
            id: 'action-2',
            tokenId: BTC_KEY,
            time: Date.parse('2026-12-05T15:00:00.000Z'),
            kind: 'sell',
            priceUsd: '93810.00',
            amountUsd: '1041.29',
            pnlUsd: '35.86',
            reasonCode: 'MOMENTUM_TAKE_PROFIT',
            reasonText: 'Достигнут тейк-профит.',
            intentId: 'intent-2',
            tradeId: 'trade-1',
          },
        ],
        note: 'Показаны только свечи окна оценки.',
      });
    }
    if (path === `/api/v1/sandbox/replays/${COMPLETED_ID}/decisions`) {
      return json({
        items: [
          {
            time: Date.parse('2026-12-02T10:00:00.000Z'),
            tokenId: BTC_KEY,
            strategyKey: 'momentum_breakout',
            action: 'hold',
            sizeUsd: null,
            reasonCode: 'FAST_BELOW_SLOW',
            reasonText: 'Быстрая SMA не выше медленной.',
          },
          {
            time: Date.parse('2026-12-02T11:00:00.000Z'),
            tokenId: BTC_KEY,
            strategyKey: 'momentum_breakout',
            action: 'buy',
            sizeUsd: '1000.33',
            reasonCode: 'MOMENTUM_ENTRY',
            reasonText: 'Импульс подтверждён.',
          },
          {
            time: Date.parse('2026-12-03T09:00:00.000Z'),
            tokenId: BTC_KEY,
            strategyKey: 'momentum_breakout',
            action: 'block',
            sizeUsd: null,
            reasonCode: 'RISK_BLOCKED',
            reasonText: 'Лимит экспозиции.',
          },
        ],
        total: 3,
        limit: 100,
        offset: 0,
      });
    }

    return json({});
  });

  // 1. Journal
  await page.goto('/trading/sandbox');
  await expect(page.getByRole('heading', { name: 'Песочница', level: 1 })).toBeVisible();
  await expect(page.locator('[data-trading-content] .fa-run-card').first()).toBeVisible();
  const journalList = page.locator('[data-trading-content] .fa-list');
  await expect(journalList.getByText('Импульс BTC · 90д')).toBeVisible();
  await expect(journalList.getByText('Импульс POP · 30д')).toBeVisible();
  await expect(journalList.getByText('Архивный прогон')).toHaveCount(0);
  await expect(
    page.getByText('Недостаточно свечей 1h в окне оценки после прогрева').first(),
  ).toBeVisible();
  await shot('01-journal.png');

  await page.getByTestId('sandbox-v2-filter-favorites').click();
  await expect(journalList.getByText('Импульс BTC · 90д')).toBeVisible();
  await expect(journalList.getByText('Bollinger LINK · 30д')).toHaveCount(0);
  await page.getByTestId('sandbox-v2-filter-all').click();
  await page.getByLabel('Поиск экспериментов').fill('Bollinger');
  await expect(journalList.getByText('Bollinger LINK · 30д')).toBeVisible();
  await expect(journalList.getByText('Импульс BTC · 90д')).toHaveCount(0);
  await page.getByLabel('Поиск экспериментов').fill('');
  await page.getByRole('button', { name: 'Показать архив', exact: true }).click();
  await expect(journalList.getByText('Архивный прогон')).toBeVisible();
  await page.getByRole('button', { name: 'Скрыть архив', exact: true }).click();
  await expect(journalList.getByText('Архивный прогон')).toHaveCount(0);

  // 2. Library: create preset via wizard editor, edit, promote, archive
  const subTabs = page.getByRole('navigation', { name: 'Подразделы' });
  await subTabs.getByRole('button', { name: /^Стратегии и пресеты/ }).click();
  await expect(page.getByRole('heading', { name: 'Стратегии и пресеты', level: 1 })).toBeVisible();
  await expect(page.getByText('Импульс BTC 5/20')).toBeVisible();
  await expect(page.getByText('Старый пресет')).toHaveCount(0);
  await shot('02-library.png');

  await subTabs.getByRole('button', { name: 'Новый прогон', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Новый прогон', level: 1 })).toBeVisible();
  await expect(page.getByText('Шаг 1 · Стратегия')).toBeVisible();
  await page.getByRole('button', { name: 'Новый пресет', exact: true }).click();
  const presetDrawer = page.getByRole('dialog').filter({ hasText: 'Новый пресет' });
  await expect(presetDrawer).toBeVisible();
  await presetDrawer.getByLabel('Название пресета').fill('E2E пресет');
  await presetDrawer.getByLabel('Стратегия пресета').selectOption('dca_dip');
  await presetDrawer.getByRole('button', { name: 'Создать' }).click();
  await expect(presetDrawer).toHaveCount(0);

  await subTabs.getByRole('button', { name: /^Стратегии и пресеты/ }).click();
  await expect(page.getByTestId(`sandbox-v2-preset-${PRESET_CREATED_ID}`)).toBeVisible();
  await expect(page.getByTestId(`sandbox-v2-preset-${PRESET_CREATED_ID}`)).toContainText(
    'E2E пресет',
  );

  await page
    .getByTestId(`sandbox-v2-preset-${PRESET_ACTIVE_ID}`)
    .getByRole('button', { name: 'Изменить' })
    .click();
  const editDrawer = page.getByRole('dialog').filter({ hasText: 'Пресет стратегии' });
  await expect(editDrawer).toBeVisible();
  await expect(editDrawer.getByLabel('Стратегия пресета')).toBeDisabled();
  await editDrawer.getByLabel('Название пресета').fill('Импульс BTC 5/20 v2');
  await editDrawer.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Пресет обновлён.')).toBeVisible();
  await expect(page.getByText('Импульс BTC 5/20 v2')).toBeVisible();

  await page
    .getByTestId(`sandbox-v2-preset-${PRESET_ACTIVE_ID}`)
    .getByRole('button', { name: 'В роботы' })
    .click();
  await expect(page.getByText(/добавлен в список стратегий роботов/)).toBeVisible();

  await page
    .getByTestId(`sandbox-v2-preset-${PRESET_CREATED_ID}`)
    .getByRole('button', { name: 'В архив' })
    .click();
  const archivePresetDialog = page
    .getByRole('dialog')
    .filter({ hasText: 'Отправить пресет в архив?' });
  await archivePresetDialog.getByRole('button', { name: 'В архив' }).click();
  await expect(page.getByTestId(`sandbox-v2-preset-${PRESET_CREATED_ID}`)).toHaveCount(0);

  await page.getByRole('switch', { name: 'Показывать архивные пресеты' }).click();
  await expect(page.getByText('Старый пресет')).toBeVisible();
  await page.getByRole('switch', { name: 'Показывать архивные пресеты' }).click();

  // 3. Tokens: coverage list, add from favorites, toggle and refresh
  await subTabs.getByRole('button', { name: /^Токены и покрытие/ }).click();
  await expect(page.getByRole('heading', { name: 'Токены и покрытие', level: 1 })).toBeVisible();
  await expect(page.getByTestId('sandbox-v2-token-POP')).toBeVisible();
  await shot('05-tokens.png');
  await page.getByRole('button', { name: 'Добавить токен' }).click();
  await expect(page.getByText(/Токен добавлен из «Избранного»/)).toBeVisible();
  await expect(page.getByTestId('sandbox-v2-token-DOGE')).toBeVisible();
  await page.getByRole('switch', { name: 'Отключить DOGE' }).click();
  await expect(page.getByText('DOGE отключён.')).toBeVisible();
  await page.getByTestId('sandbox-v2-token-DOGE').getByRole('button', { name: 'Обновить' }).click();
  await expect(page.getByText(/Загружено свечей: 360/)).toBeVisible();
  await subTabs.getByRole('button', { name: 'Новый прогон', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Новый прогон', level: 1 })).toBeVisible();
  await expect(page.getByText('Шаг 1 · Стратегия')).toBeVisible();
  await expect(page.getByTestId('sandbox-v2-strategy-dca_dip')).toBeVisible();
  await shot('03-wizard-step1.png');
  await page.getByRole('button', { name: 'Что это?' }).click();
  const guideDrawer = page.getByRole('dialog').filter({ hasText: 'Импульсный пробой' });
  await expect(guideDrawer).toBeVisible();
  await guideDrawer.getByRole('button', { name: 'Понятно' }).click();
  await page.getByTestId('sandbox-v2-strategy-dca_dip').click();
  await page.getByTestId('sandbox-v2-wizard-preset-' + PRESET_ACTIVE_ID).click();
  await expect(page.locator('.sandbox-v2-passport')).toContainText('Импульс BTC 5/20 v2 · прогон');
  await expect(page.getByLabel('Быстрая SMA')).toHaveValue('5');
  await page.getByTestId('sandbox-v2-wizard-next').click();

  await expect(page.getByText('Шаг 2 · Токены')).toBeVisible();
  await page.getByTestId('sandbox-v2-token-option-POP').click();
  await expect(page.getByText('Выбрано: 1 из 3')).toBeVisible();
  await expect(
    page
      .locator('.sandbox-v2-wizard-main')
      .getByText('История неполная — потребуется подтверждение'),
  ).toBeVisible();
  await expect(
    page.locator('.sandbox-v2-wizard-main').getByText('50 дн.', { exact: true }),
  ).toBeVisible();
  await shot('04-wizard-step2.png');

  await page.getByTestId('sandbox-v2-wizard-next').click();
  await expect(page.getByText('Шаг 3 · Период, капитал и название')).toBeVisible();
  await page.getByLabel('Название прогона').fill('POP сокращённое окно');
  await page.getByLabel('Начальный капитал').fill('500');
  await page.getByTestId('sandbox-v2-period-90').click();
  await shot('06-wizard-step3.png');
  await page.getByTestId('sandbox-v2-wizard-next').click();
  await expect(page.getByText('Шаг 4 · Издержки и запуск')).toBeVisible();
  await expect(page.getByText('Паспорт эксперимента')).toBeVisible();
  await shot('07-wizard-step4.png');
  await page.getByTestId('sandbox-v2-launch-footer').click();
  const partialDialog = page.getByRole('dialog').filter({
    hasText: 'Запустить прогон на сокращённом окне?',
  });
  await expect(partialDialog).toBeVisible();
  await shot('08-partial-confirm.png');
  await partialDialog.getByRole('button', { name: 'Запустить с сокращённым окном' }).click();
  await expect(
    page.getByText('Прогон поставлен в очередь. Отчёт появится после завершения.'),
  ).toBeVisible();
  await expect(page.getByText('Прогон ждёт свободный worker')).toBeVisible();
  expect(lastCreateBody).toMatchObject({
    name: 'POP сокращённое окно',
    tokenKeys: [POP_KEY],
    periodDays: 90,
    initialCapitalUsd: '500.00',
    strategyKey: 'momentum_breakout',
    allowPartial: true,
  });
  await shot('09-queued-report.png');
  await page.getByRole('button', { name: 'Отменить' }).click();
  const cancelDialog = page.getByRole('dialog').filter({ hasText: 'Отменить прогон?' });
  await cancelDialog.getByRole('button', { name: 'Отменить прогон' }).click();
  await expect(page.getByText('Прогон отменён').first()).toBeVisible();
  await page.getByRole('button', { name: 'Журнал', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Песочница', level: 1 })).toBeVisible();

  // 4. Completed report
  await page.getByTestId(`sandbox-v2-run-${COMPLETED_ID}`).click();
  await expect(page.getByRole('tablist', { name: 'Разделы отчёта' })).toBeVisible();
  await expect(page.getByTestId('sandbox-v2-report-section-overview')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.locator('.sandbox-v2-report-bar .sandbox-v2-back-btn')).toBeVisible();
  await expect(page.locator('.sandbox-v2-report-bar')).toContainText('К журналу');
  await expect(page.locator('.sandbox-v2-report-bar h2')).toHaveCount(0);
  await expect(page.getByText('+12,50%').first()).toBeVisible();
  await expect(page.getByText('Сверка пройдена')).toBeVisible();
  await expect(page.getByText('Пробой хорошо отработал на трендовых участках BTC.')).toBeVisible();
  await shot('10-report-overview.png');

  await page.getByTestId('sandbox-v2-report-section-chart').click();
  await expect(page.getByText('Карта действий').first()).toBeVisible();
  await expect(page.getByRole('img', { name: 'График цены и действий прогона' })).toBeVisible();
  await page.locator('.sandbox-v2-chart-marker').first().click();
  await expect(page.getByText('Импульс подтверждён.').first()).toBeVisible();
  await shot('11-report-chart.png');
  await page.getByRole('button', { name: 'Все решения' }).click();
  const decisionsDrawer = page.getByRole('dialog').filter({ hasText: 'Все решения прогона' });
  await expect(decisionsDrawer).toBeVisible();
  await expect(decisionsDrawer.getByText('Быстрая SMA не выше медленной.')).toBeVisible();
  await decisionsDrawer.getByTestId('sandbox-v2-decision-filter-block').click();
  await expect(decisionsDrawer.getByText('Лимит экспозиции.')).toBeVisible();
  await expect(decisionsDrawer.getByText('Быстрая SMA не выше медленной.')).toHaveCount(0);
  await shot('12-decisions.png');
  await decisionsDrawer.getByRole('button', { name: 'Закрыть' }).last().click();

  await page.getByTestId('sandbox-v2-report-section-trades').click();
  await expect(page.getByText('MOMENTUM_TAKE_PROFIT')).toBeVisible();
  await expect(page.getByText('Сделки прогона')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Скачать PDF' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Скачать JSON' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'В Файлы PDF' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'В Файлы JSON' })).toBeVisible();
  await shot('11b-report-trades.png');
  await page.getByTestId('sandbox-v2-trades-filter-losses').click();
  await expect(page.getByText('Ничего не найдено')).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click();
  await expect(page.getByText('MOMENTUM_TAKE_PROFIT')).toBeVisible();
  await page.getByLabel('Поиск сделок').fill('BTC');
  await expect(page.getByText('MOMENTUM_TAKE_PROFIT')).toBeVisible();
  await page.getByLabel('Поиск сделок').fill('');
  await page.getByTestId('sandbox-v2-report-section-intents').click();
  await expect(page.getByText('RISK_PASSED')).toBeVisible();
  await page.getByTestId('sandbox-v2-report-section-counterfactuals').click();
  await expect(page.getByText('Упущенная возможность')).toBeVisible();
  await page.getByTestId('sandbox-v2-report-section-config').click();
  await expect(page.getByText('Конфигурация и идентичность')).toBeVisible();
  await expect(
    page.getByText('dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Заметка' }).click();
  const noteDrawer = page.getByRole('dialog').filter({ hasText: 'Заметка и вердикт' });
  await expect(noteDrawer).toBeVisible();
  await noteDrawer.getByRole('button', { name: 'Отклонён' }).click();
  await noteDrawer.getByLabel('Заметка', { exact: true }).fill('Проверить на другом окне.');
  await shot('13-note-drawer.png');
  await noteDrawer.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Заметка и вердикт сохранены.')).toBeVisible();
  await page.getByTestId('sandbox-v2-report-section-overview').click();
  await expect(page.getByText('Отклонён').first()).toBeVisible();
  await expect(page.getByText('Проверить на другом окне.')).toBeVisible();

  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.getByRole('heading', { name: 'Новый прогон', level: 1 })).toBeVisible();
  await expect(page.locator('.sandbox-v2-passport')).toContainText('Импульс BTC · 90д · повтор');
  await expect(page.locator('.sandbox-v2-passport')).toContainText('Импульс BTC 5/20');
  await expect(page.getByTestId('sandbox-v2-strategy-momentum_breakout')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByLabel('Быстрая SMA')).toHaveValue('5');
  await expect(page.getByLabel('Медленная SMA')).toHaveValue('20');
  await page.getByRole('button', { name: 'Отмена' }).first().click();

  // 5. Mobile layout
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/trading/sandbox');
  await expect(page.getByRole('heading', { name: 'Песочница', level: 1 })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await shot('14-mobile-journal.png');
  await page.getByTestId(`sandbox-v2-run-${COMPLETED_ID}`).click();
  await expect(page.getByTestId('sandbox-v2-report-section-overview')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await shot('15-mobile-report.png');
  await page.getByRole('button', { name: 'К журналу' }).click();
  await expect(page.getByRole('heading', { name: 'Песочница', level: 1 })).toBeVisible();
});
