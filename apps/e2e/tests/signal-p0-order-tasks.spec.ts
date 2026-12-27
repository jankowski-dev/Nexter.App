import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const shotsDir = process.env.SIGNAL_P0_SHOTS_DIR;

async function shot(page: Page, name: string): Promise<void> {
  if (!shotsDir) return;
  mkdirSync(shotsDir, { recursive: true });
  await page.screenshot({ path: join(shotsDir, name), fullPage: false });
}

const iso = (date: Date) => date.toISOString();

function localAt(base: Date, dayOffset: number, hours: number, minutes = 0): Date {
  const date = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + dayOffset,
    hours,
    minutes,
    0,
    0,
  );
  return date;
}

function uuid(n: number): string {
  const hex = n.toString(16).padStart(12, '0');
  return `11111111-1111-4111-8111-${hex}`;
}

// Freeze "today" at local midday so seeded today/overdue buckets never flake near midnight.
const NOW = new Date(2026, 11, 26, 12, 0, 0);
const STAMP = iso(NOW);
const TODAY_KEY = `${NOW.getFullYear()}-${String(NOW.getMonth() + 1).padStart(2, '0')}-${String(
  NOW.getDate(),
).padStart(2, '0')}`;

const WALLET_ADDRESS = '0x1111111111111111111111111111111111111111';
const USDC_ADDRESS = '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d';
const USDT_ADDRESS = '0x55d398326f99059ff775485246999027b3197955';
const BASED_ADDRESS = '0x1d28d989f9e3ccb8b15d0cec601734514f958e4d';

const CHAIN_ID = uuid(1000);
const ASSET_BASED = {
  id: uuid(1001),
  chainId: CHAIN_ID,
  chainCode: 'bsc',
  symbol: 'BASED',
  name: 'Based Finance',
  decimals: 18,
  contractAddress: BASED_ADDRESS,
  coingeckoId: null,
  logoUrl: null,
  isStablecoin: false,
  isCashEquivalent: false,
  isVerified: true,
};
const ASSET_USDC = {
  id: uuid(1002),
  chainId: CHAIN_ID,
  chainCode: 'bsc',
  symbol: 'USDC',
  name: 'USD Coin',
  decimals: 18,
  contractAddress: USDC_ADDRESS,
  coingeckoId: null,
  logoUrl: null,
  isStablecoin: true,
  isCashEquivalent: true,
  isVerified: true,
};

const GROUP_ID = uuid(2001);

function groupSummary(status: 'open' | 'closed' = 'open') {
  const remaining = status === 'open' ? '2' : '0';
  const remainingCost = status === 'open' ? '0.8' : '0';
  return {
    id: GROUP_ID,
    asset: ASSET_BASED,
    status,
    openedAt: iso(localAt(NOW, -45, 12)),
    closedAt: status === 'closed' ? STAMP : null,
    buyUsd: '0.8',
    sellUsd: '0',
    realizedPnlUsd: '0',
    unrealizedPnlUsd: '0.2',
    totalPnlUsd: '0.2',
    priceUpdatedAt: STAMP,
    priceFetchedAt: STAMP,
    priceSource: 'manual',
    gasUsd: '0',
    remainingAmount: remaining,
    initialAmount: '2',
    costBasisUsd: '0.8',
    remainingCostBasisUsd: remainingCost,
    returnPct: '25',
    holdingDays: 45,
    source: 'manual' as const,
    notes: null,
    stopLossPct: '5',
    takeProfitPct: '10',
    hiddenAt: null,
    quality: {
      assetVerified: true,
      chainKnown: true,
      contractKnown: true,
      networkFeeIncluded: true,
      reconciled: true,
    },
  };
}

const LOT_ONE = {
  id: uuid(3001),
  assetId: ASSET_BASED.id,
  tradeGroupId: GROUP_ID,
  acquisitionTransactionId: uuid(4001),
  amount: '1.2',
  remainingAmount: '1.2',
  costBasisUsd: '0.48',
  remainingCostBasisUsd: '0.48',
  acquiredAt: iso(localAt(NOW, -45, 12)),
};

const LOT_TWO = {
  id: uuid(3002),
  assetId: ASSET_BASED.id,
  tradeGroupId: GROUP_ID,
  acquisitionTransactionId: uuid(4002),
  amount: '0.8',
  remainingAmount: '0.8',
  costBasisUsd: '0.32',
  remainingCostBasisUsd: '0.32',
  acquiredAt: iso(localAt(NOW, -20, 12)),
};

function swapConfig() {
  return {
    enabled: true,
    killSwitch: false,
    providerConfigured: true,
    providerMode: 'gateway',
    walletConnectProjectId: '11111111111111111111111111111111',
    buildEnabled: true,
    executionEnabled: true,
    rpcConfigured: true,
    walletAllowlistConfigured: false,
    chains: [
      {
        code: 'bsc',
        chainId: 56,
        name: 'BNB Smart Chain',
        tokens: [
          { symbol: 'USDC', name: 'USD Coin', address: USDC_ADDRESS, decimals: 18, native: false },
          {
            symbol: 'USDT',
            name: 'Tether USD',
            address: USDT_ADDRESS,
            decimals: 18,
            native: false,
          },
          {
            symbol: 'BASED',
            name: 'Based Finance',
            address: BASED_ADDRESS,
            decimals: 18,
            native: false,
          },
        ],
        rpcConfigured: true,
        executionEnabled: true,
      },
      {
        code: 'ethereum',
        chainId: 1,
        name: 'Ethereum',
        tokens: [],
        rpcConfigured: true,
        executionEnabled: true,
      },
    ],
    quoteTtlSeconds: 15,
    maxPriceImpactBps: 300,
    stepUpThresholdUsd: '500.00',
    defaultSlippageBps: 50,
    maxSlippageBps: 200,
  };
}

function watchlistEntry() {
  return {
    id: uuid(5001),
    asset: ASSET_BASED,
    groupId: GROUP_ID,
    groupIds: [GROUP_ID],
    logoUrl: null,
    thesis: null,
    tags: [],
    twitterUrl: null,
    websiteUrl: null,
    telegramUrl: null,
    discordUrl: null,
    bscContractAddress: BASED_ADDRESS,
    ethereumContractAddress: null,
    investors: [],
    priority: 0,
    swapEnabled: true,
    archivedAt: null,
    createdAt: STAMP,
    updatedAt: STAMP,
    priceUsd: '0.5',
    price24hAgoUsd: '0.48',
    change24hPct: '4.2',
    change7dPct: '8.5',
    change30dPct: '12.0',
    change90dPct: '20.0',
    change1yPct: '40.0',
    marketCapUsd: '50000000',
    sparkline: [],
    priceUpdatedAt: STAMP,
    priceFetchedAt: STAMP,
    priceSource: 'manual',
  };
}

function portfolioAssetDetail() {
  return {
    asset: ASSET_BASED,
    watchlistId: null,
    position: {
      asset: ASSET_BASED,
      amount: '2',
      priceUsd: '0.5',
      change24hPct: '4.2',
      change7dPct: '8.5',
      change30dPct: '12',
      change1yPct: '40',
      priceUpdatedAt: STAMP,
      priceFetchedAt: STAMP,
      priceSource: 'manual',
      valueUsd: '1.00',
      avgCostUsd: '0.40',
      costBasisUsd: '0.80',
      unrealizedPnlUsd: '0.20',
      isCashEquivalent: false,
    },
    quote: {
      priceUsd: '0.5',
      change24hPct: '4.2',
      change7dPct: '8.5',
      change30dPct: '12',
      change1yPct: '40',
      marketCapUsd: '50000000',
      priceUpdatedAt: STAMP,
      priceFetchedAt: STAMP,
      priceSource: 'manual',
    },
    thesis: null,
    tags: [],
    lots: [LOT_ONE, LOT_TWO],
    tradeGroups: [groupSummary('open')],
    transactions: [],
    prices: [],
  };
}

function task(
  n: number,
  title: string,
  status: 'open' | 'done' | 'cancelled',
  dueAt: string | null,
  dueHasTime = true,
) {
  return {
    id: uuid(7000 + n),
    title,
    description: null,
    status,
    tags: [],
    images: [],
    attachmentCount: 0,
    dueAt,
    dueHasTime,
    completedAt: status === 'done' ? STAMP : null,
    relatedAssetId: null,
    seriesId: null,
    recurrence: null,
    recurrenceEndsAt: null,
    occurrenceIndex: 0,
    archivedAt: null,
    createdAt: STAMP,
    updatedAt: STAMP,
  };
}

function seedTasks() {
  const list = [
    task(1, 'Активная задача на сегодня', 'open', iso(localAt(NOW, 0, 14, 0))),
    task(2, 'Выполненная задача на сегодня', 'done', iso(localAt(NOW, 0, 9, 0))),
    task(3, 'Просроченная сегодня', 'open', iso(localAt(NOW, 0, 8, 0))),
    task(4, 'Ещё одна задача на сегодня', 'open', iso(localAt(NOW, 0, 15, 0))),
    task(5, 'Старая просроченная из прошлого месяца', 'open', iso(localAt(NOW, -40, 12, 0))),
    task(6, 'Старая выполненная из прошлого месяца', 'done', iso(localAt(NOW, -35, 12, 0))),
    task(7, 'Задача без срока', 'open', null, false),
    task(8, 'Задача без срока 2', 'open', null, false),
    task(9, 'Задача без срока 3', 'open', null, false),
    task(10, 'Задача без срока 4', 'open', null, false),
    task(11, 'Задача без срока 5', 'open', null, false),
    task(12, 'Задача без срока 6', 'open', null, false),
    task(13, 'Задача без срока 7', 'open', null, false),
    task(14, 'Задача без срока 8', 'open', null, false),
    task(15, 'Задача на следующую неделю', 'open', iso(localAt(NOW, 3, 12, 0))),
    task(16, 'Отменённая задача', 'cancelled', iso(localAt(NOW, 2, 15, 0))),
  ];
  return list;
}

function swapTokenInfo(address: string) {
  const lower = address.toLowerCase();
  if (lower === USDC_ADDRESS) {
    return { symbol: 'USDC', name: 'USD Coin', address: USDC_ADDRESS, decimals: 18, native: false };
  }
  if (lower === USDT_ADDRESS) {
    return {
      symbol: 'USDT',
      name: 'Tether USD',
      address: USDT_ADDRESS,
      decimals: 18,
      native: false,
    };
  }
  if (lower === BASED_ADDRESS) {
    return {
      symbol: 'BASED',
      name: 'Based Finance',
      address: BASED_ADDRESS,
      decimals: 18,
      native: false,
    };
  }
  return { symbol: 'TOKEN', name: 'Token', address, decimals: 18, native: false };
}

function makeOrderDetail(
  id: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    chain: 'bsc',
    walletAddress: WALLET_ADDRESS,
    tokenIn: swapTokenInfo(USDC_ADDRESS),
    tokenOut: swapTokenInfo(BASED_ADDRESS),
    amountIn: '1.000000000000000000',
    amountOut: '2.000000000000000000',
    executedAmountIn: null,
    executedAmountOut: null,
    accountId: null,
    amountInUsd: '1.00',
    amountOutUsd: '1.00',
    minOut: '1.990000000000000000',
    slippageBps: 50,
    priceImpactBps: 10,
    gasUsd: '0.38',
    routeId: 'route-mock',
    status: 'QUOTED',
    reconciliationState: 'PENDING',
    reconciliationCheckedAt: null,
    reconciliationError: null,
    matchedBy: null,
    quoteExpiresAt: iso(new Date(NOW.getTime() + 15_000)),
    builtAt: null,
    builtBlockNumber: null,
    deadline: null,
    submittedAt: null,
    confirmedAt: null,
    cancelledAt: null,
    confirmations: 0,
    txHash: null,
    blockNumber: null,
    networkFeeWei: null,
    networkFeeUsd: null,
    accountingTransactionId: null,
    tradeGroupId: null,
    stopLossPct: null,
    takeProfitPct: null,
    createdAt: STAMP,
    routerAddress: '0x6131B5fae19EA4f9D964eAc0408E4408b66337b5',
    calldata: null,
    transactionValue: null,
    gasEstimate: null,
    closeGroupIds: [],
    errors: [],
    events: [],
    ...overrides,
  };
}

function buildResponseFor(detail: Record<string, unknown>): Record<string, unknown> {
  return {
    ...detail,
    status: 'READY',
    routerAddress: '0x6131B5fae19EA4f9D964eAc0408E4408b66337b5',
    calldata: '0x12345678',
    transactionValue: '0',
    gasLimit: '300000',
    builtAt: STAMP,
    approvalRequired: false,
    allowance: null,
    simulation: { success: true, revertReason: null, gasEstimate: '250000' },
    validation: [],
  };
}

async function installMocks(
  page: Page,
  options: { connectedWallet?: boolean; dark?: boolean } = {},
) {
  const requests: string[] = [];
  const tasks = seedTasks();
  const fullWatchlistEntry = watchlistEntry();
  const orders = new Map<string, Record<string, unknown>>();
  let orderSeq = 0;
  let stepUpVerified = false;

  await page.clock.setFixedTime(NOW);
  if (options.connectedWallet) {
    await page.addInitScript((address: string) => {
      (
        window as unknown as { __NEXTER_E2E_WALLET__?: { address: string; chain: string } }
      ).__NEXTER_E2E_WALLET__ = { address, chain: 'bsc' };
    }, WALLET_ADDRESS);
  }
  if (options.dark) {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('nexter-theme', 'signal-dark');
      } catch {
        // Ignore storage errors on about:blank.
      }
    });
  }

  await page.route('**/ui-config.js', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript; charset=utf-8',
      headers: { 'cache-control': 'no-store' },
      body: 'window.__NEXTER_UI_V2_ENABLED__ = true;\nwindow.__NEXTER_HEALTH_ENABLED__ = false;\n',
    });
  });

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const rawBody = request.postData();
    const body = rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {};
    requests.push(`${method} ${path}${url.search}`);

    const json = async (payload: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: { 'cache-control': 'no-store' },
        body: JSON.stringify(payload),
      });

    if (path === '/api/v1/auth/me') {
      return json({
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          email: 'owner@example.com',
          role: 'owner',
          totpEnabled: true,
        },
        requires2fa: false,
        requires2faSetup: false,
      });
    }

    if (path === '/api/v1/swap/config' && method === 'GET') {
      return json(swapConfig());
    }

    if (path === '/api/v1/swap/balances' && method === 'GET') {
      return json({
        chain: url.searchParams.get('chain') ?? 'bsc',
        wallet: (url.searchParams.get('wallet') ?? WALLET_ADDRESS).toLowerCase(),
        balances: [
          { symbol: 'USDC', address: USDC_ADDRESS, decimals: 18, balance: '1500.5' },
          { symbol: 'USDT', address: USDT_ADDRESS, decimals: 18, balance: '2500.25' },
          { symbol: 'BASED', address: BASED_ADDRESS, decimals: 18, balance: '2' },
        ],
      });
    }

    if (path === '/api/v1/auth/step-up' && method === 'POST') {
      if (String(body.code ?? '') === '654321') {
        stepUpVerified = true;
        return json({ stepUpUntil: iso(new Date(NOW.getTime() + 5 * 60_000)) });
      }
      return json(
        {
          error: {
            code: 'TOTP_INVALID',
            message: 'Invalid TOTP code',
            requestId: 'req-totp-invalid',
          },
        },
        400,
      );
    }

    if (path === '/api/v1/swap/quote' && method === 'POST') {
      orderSeq += 1;
      const id = uuid(9000 + orderSeq);
      const tokenIn = swapTokenInfo(String(body.tokenIn ?? ''));
      const tokenOut = swapTokenInfo(String(body.tokenOut ?? ''));
      const amountIn = Number(body.amountIn ?? '0');
      const isBuy = tokenIn.symbol === 'USDC' || tokenIn.symbol === 'USDT';
      const amountOut = isBuy ? amountIn / 0.5 : amountIn * 0.5;
      const notional = isBuy ? amountIn : amountIn * 0.5;
      const detail = makeOrderDetail(id, {
        tokenIn,
        tokenOut,
        amountIn: amountIn.toFixed(18),
        amountOut: amountOut.toFixed(18),
        minOut: (amountOut * 0.995).toFixed(18),
        amountInUsd: notional.toFixed(2),
        amountOutUsd: notional.toFixed(2),
        closeGroupIds: Array.isArray(body.closeGroupIds) ? body.closeGroupIds : [],
        stopLossPct: body.stopLossPct != null ? String(body.stopLossPct) : null,
        takeProfitPct: body.takeProfitPct != null ? String(body.takeProfitPct) : null,
      });
      orders.set(id, detail);
      return json(detail);
    }

    if (path === '/api/v1/swap/build' && method === 'POST') {
      const id = String(body.orderId ?? '');
      const detail = orders.get(id);
      if (!detail) {
        return json(
          { error: { code: 'SWAP_ORDER_NOT_FOUND', message: 'Not found', requestId: 'req-404' } },
          404,
        );
      }
      const notional = Number(detail.amountInUsd ?? '0');
      if (notional > 500 && !stepUpVerified) {
        return json(
          {
            error: {
              code: 'SWAP_STEP_UP_REQUIRED',
              message: 'Step-up TOTP is required for this swap',
              requestId: 'req-step-up',
            },
          },
          403,
        );
      }
      return json(buildResponseFor(detail));
    }

    const orderAction = path.match(
      /^\/api\/v1\/swap\/orders\/([^/]+)(?:\/(signing\/cancel|signing|ready|cancel|submitted|recover))?$/,
    );
    if (orderAction) {
      const id = orderAction[1];
      const action = orderAction[2] ?? '';
      const existing = orders.get(id);
      if (!existing) {
        return json(
          { error: { code: 'SWAP_ORDER_NOT_FOUND', message: 'Not found', requestId: 'req-404' } },
          404,
        );
      }
      if (method === 'GET') return json(existing);
      if (action === 'ready') {
        const next = { ...existing, status: 'READY', builtAt: STAMP };
        orders.set(id, next);
        return json(buildResponseFor(next));
      }
      if (action === 'signing') {
        const next = { ...existing, status: 'AWAITING_SIGNATURE', builtAt: STAMP };
        orders.set(id, next);
        return json(next);
      }
      if (action === 'signing/cancel' || action === 'cancel') {
        const next = { ...existing, status: 'CANCELLED', cancelledAt: STAMP };
        orders.set(id, next);
        return json(next);
      }
      if (action === 'submitted') {
        const next = {
          ...existing,
          status: 'SUBMITTED',
          submittedAt: STAMP,
          txHash: `0x${'1'.repeat(64)}`,
        };
        orders.set(id, next);
        return json(next);
      }
      return json(existing);
    }

    if (path === '/api/v1/swap/preview' && method === 'POST') {
      const chain = String(body.chain ?? 'bsc');
      const tokenIn = String(body.tokenIn ?? '');
      const tokenOut = String(body.tokenOut ?? '');
      const amountIn = String(body.amountIn ?? '0');
      const amount = Number(amountIn);
      const isBuy =
        tokenIn.toLowerCase() === USDC_ADDRESS || tokenIn.toLowerCase() === USDT_ADDRESS;
      const tokenMeta = (address: string) =>
        [USDC_ADDRESS, USDT_ADDRESS, BASED_ADDRESS].includes(address.toLowerCase())
          ? {
              symbol:
                address.toLowerCase() === USDC_ADDRESS
                  ? 'USDC'
                  : address.toLowerCase() === USDT_ADDRESS
                    ? 'USDT'
                    : 'BASED',
              name:
                address.toLowerCase() === USDC_ADDRESS
                  ? 'USD Coin'
                  : address.toLowerCase() === USDT_ADDRESS
                    ? 'Tether USD'
                    : 'Based Finance',
              address,
              decimals: 18,
              native: false,
            }
          : { symbol: 'TOKEN', name: 'Token', address, decimals: 18, native: false };
      const amountOut = isBuy ? amount / 0.5 : amount * 0.5;
      return json({
        chain,
        tokenIn: tokenMeta(tokenIn),
        tokenOut: tokenMeta(tokenOut),
        amountIn: amount.toFixed(18),
        amountOut: amountOut.toFixed(18),
        minOut: (amountOut * 0.995).toFixed(18),
        slippageBps: Number(body.slippageBps ?? 50),
        priceImpactBps: isBuy ? 2 : 8,
        amountInUsd: (isBuy ? amount : amount * 0.5).toFixed(2),
        amountOutUsd: (isBuy ? amount : amount * 0.5).toFixed(2),
        gasUsd: '0.38',
        routeId: 'route-mock',
        fetchedAt: STAMP,
      });
    }

    if (
      path === '/api/v1/portfolio/assets/BASED' ||
      path === `/api/v1/portfolio/assets/${ASSET_BASED.id}`
    ) {
      return json(portfolioAssetDetail());
    }
    if (path.startsWith('/api/v1/portfolio/assets/')) {
      return json(portfolioAssetDetail());
    }

    if (path === '/api/v1/portfolio/token-summaries' && method === 'GET') {
      return json({
        data: [
          {
            asset: ASSET_BASED,
            investedUsd: '0.8',
            currentValueUsd: '1',
            priceUsd: '0.5',
            change24hPct: '4.2',
            realizedPnlUsd: '0',
            unrealizedPnlUsd: '0.2',
            positiveUnrealizedUsd: '0.2',
            negativeUnrealizedUsd: '0',
            totalPnlUsd: '0.2',
            turnoverUsd: '0',
            breakEvenPriceUsd: '0.4',
            openOrdersCount: 1,
            ordersCount: 1,
            positiveOrdersCount: 1,
            negativeOrdersCount: 0,
            remainingAmount: '2',
          },
        ],
        hidden: [],
      });
    }

    if (path === '/api/v1/watchlist/groups' && method === 'GET') {
      return json({
        groups: [
          {
            id: GROUP_ID,
            name: 'Избранное',
            sortOrder: 0,
            isDefault: true,
            entryCount: 1,
            createdAt: STAMP,
            updatedAt: STAMP,
          },
        ],
      });
    }

    if (path === '/api/v1/watchlist' && method === 'GET') {
      return json({ data: [fullWatchlistEntry], page: { nextCursor: null, hasMore: false } });
    }

    if (path === '/api/v1/trade-groups' && method === 'GET') {
      return json({
        data: [groupSummary('open')],
        page: { nextCursor: null, hasMore: false },
      });
    }

    if (path === `/api/v1/trade-groups/${GROUP_ID}` && method === 'GET') {
      return json({
        group: groupSummary('open'),
        legs: [],
        lots: [LOT_ONE, LOT_TWO],
        consumptions: [],
        audit: [],
      });
    }

    if (path === '/api/v1/tasks' && method === 'GET') {
      return json({ data: tasks });
    }

    if (path === '/api/v1/tasks' && method === 'POST') {
      const created = task(
        100 + tasks.length,
        String(body.title ?? 'Задача'),
        'open',
        typeof body.dueAt === 'string' ? body.dueAt : null,
      );
      tasks.push(created);
      return json(created, 201);
    }

    if (path.startsWith('/api/v1/tasks/') && method === 'PATCH') {
      const id = path.slice('/api/v1/tasks/'.length);
      const current = tasks.find((item) => item.id === id);
      if (!current) return json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404);
      if (body.status === 'open' || body.status === 'done' || body.status === 'cancelled') {
        current.status = body.status;
      }
      if (typeof body.dueAt === 'string' || body.dueAt === null) current.dueAt = body.dueAt;
      if (typeof body.dueHasTime === 'boolean') current.dueHasTime = body.dueHasTime;
      if (body.archived === true) {
        const index = tasks.indexOf(current);
        if (index >= 0) tasks.splice(index, 1);
      }
      return json(current);
    }

    if (path === '/api/v1/notes' && method === 'GET') {
      return json({ data: [], hasMore: false });
    }
    if (path === '/api/v1/files' && method === 'GET') {
      return json({ data: [] });
    }
    if (path === '/api/v1/vault' && method === 'GET') {
      return json({ config: null, items: [] });
    }
    if (path === '/api/v1/assets' && method === 'GET') {
      return json({ assets: [ASSET_BASED, ASSET_USDC] });
    }
    if (path === '/api/v1/accounts' && method === 'GET') {
      return json({ accounts: [] });
    }
    if (path === '/api/v1/notifications' && method === 'GET') {
      return json({ data: [], unreadCount: 0 });
    }

    return json({ error: { code: 'NOT_FOUND', message: 'Mock not found' } }, 404);
  });

  return { requests, tasks };
}

test.describe('Signal P0 — order ticket and all tasks', () => {
  test.setTimeout(90_000);

  test('order ticket uses the Airy Signal centered buy/sell modal with real data', async ({
    page,
  }) => {
    const { requests } = await installMocks(page);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/trading/tokens');
    const basedBlock = page.getByTestId('token-block-BASED');
    await expect(basedBlock).toBeVisible();
    await basedBlock.getByRole('button', { name: 'Купить BASED' }).click();

    const dialog = page.locator('.signal-order-modal');
    await expect(dialog).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Купить BASED' })).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
    await expect(dialog.getByTestId('trade-header')).toContainText('Создание ордера');
    await expect(dialog.getByTestId('trade-header')).toContainText('BASED');
    await expect(dialog.getByTestId('trade-header')).toContainText('BSC');
    await expect(
      dialog.getByTestId('trade-header').getByTestId('trade-header-network-badge'),
    ).toBeVisible();
    await expect(dialog).toHaveClass(/size-xl/);
    await expect(page.locator('#root')).toHaveAttribute('inert', '');
    await expect(page.locator('#root')).toHaveAttribute('aria-hidden', 'true');
    expect(
      await dialog.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          radius: style.borderRadius,
          background: style.backgroundColor,
          border: style.borderColor,
          font: style.fontFamily,
          shadow: style.boxShadow,
        };
      }),
    ).toMatchObject({
      radius: '18px',
      background: 'rgb(255, 255, 255)',
      border: 'rgb(231, 235, 242)',
    });
    const dialogFont = await dialog.evaluate((element) => getComputedStyle(element).fontFamily);
    expect(dialogFont).toContain('Inter');
    expect(dialogFont).not.toContain('Exo');
    expect(await dialog.evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe(
      'none',
    );
    expect(
      await dialog.locator('.modal-head').evaluate((element) => {
        const style = getComputedStyle(element);
        return { width: style.borderBottomWidth, color: style.borderBottomColor };
      }),
    ).toEqual({ width: '1px', color: 'rgb(231, 235, 242)' });
    expect(
      await dialog.locator('.modal-footer').evaluate((element) => {
        const style = getComputedStyle(element);
        return { width: style.borderTopWidth, color: style.borderTopColor };
      }),
    ).toEqual({ width: '1px', color: 'rgb(231, 235, 242)' });
    expect(
      await dialog.locator('.modal-footer .btn-ghost').evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          height: style.height,
          radius: style.borderRadius,
          fontSize: style.fontSize,
          color: style.color,
        };
      }),
    ).toEqual({
      height: '34px',
      radius: '10px',
      fontSize: '12px',
      color: 'rgb(52, 64, 84)',
    });
    const dialogTitleFont = await dialog
      .locator('.modal-title')
      .evaluate((element) => getComputedStyle(element).fontFamily);
    expect(dialogTitleFont).toContain('Inter Tight');
    expect(dialogTitleFont).not.toContain('Exo');
    expect(
      await dialog
        .locator('.m-amount-line input')
        .first()
        .evaluate((element) => {
          const style = getComputedStyle(element);
          return { fontSize: style.fontSize, color: style.color };
        }),
    ).toEqual({ fontSize: '30px', color: 'rgb(14, 22, 38)' });
    expect(
      await dialog.locator('.ticket-summary').evaluate((element) => {
        const style = getComputedStyle(element);
        return { width: style.borderLeftWidth, color: style.borderLeftColor };
      }),
    ).toEqual({ width: '1px', color: 'rgb(231, 235, 242)' });
    const titleStyle = await dialog.locator('.modal-title').evaluate((element) => {
      const style = getComputedStyle(element);
      return { size: style.fontSize, weight: style.fontWeight, color: style.color };
    });
    expect(titleStyle).toEqual({ size: '26px', weight: '300', color: 'rgb(14, 22, 38)' });
    expect(
      await dialog
        .locator('.m-amount-card')
        .first()
        .evaluate((element) => {
          const style = getComputedStyle(element);
          return {
            background: style.backgroundColor,
            border: style.borderColor,
            radius: style.borderRadius,
          };
        }),
    ).toEqual({
      background: 'rgb(241, 246, 255)',
      border: 'rgb(14, 22, 38)',
      radius: '14px',
    });
    expect(
      await dialog
        .locator('.ticket-summary')
        .evaluate((element) => getComputedStyle(element).backgroundColor),
    ).toBe('rgb(248, 250, 252)');
    const primaryStyle = await dialog.locator('.modal-footer .btn-primary').evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        height: style.height,
        radius: style.borderRadius,
        background: style.backgroundColor,
        color: style.color,
      };
    });
    expect(primaryStyle).toEqual({
      height: '36px',
      radius: '10px',
      background: 'rgb(31, 79, 255)',
      color: 'rgb(255, 255, 255)',
    });
    await expect(dialog.getByText('Сводка ордера')).toBeVisible();
    await expect(dialog.getByText('Источник оплаты')).toBeVisible();
    await expect(dialog.locator('.m-pick-card')).toHaveCount(2);
    await expect(dialog.locator('.m-pick-card.active')).toContainText('USDC');
    expect(
      await dialog.locator('.m-pick-card.active').evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          radius: style.borderRadius,
          background: style.backgroundColor,
          border: style.borderColor,
        };
      }),
    ).toEqual({
      radius: '12px',
      background: 'rgb(237, 242, 255)',
      border: 'rgb(31, 79, 255)',
    });
    await dialog.getByRole('button', { name: 'Источник оплаты: USDT' }).click();
    await expect(dialog.locator('.m-pick-card.active')).toContainText('USDT');
    await dialog.getByRole('button', { name: 'Источник оплаты: USDC' }).click();
    await expect(dialog.locator('.m-pick-card.active')).toContainText('USDC');

    await dialog.getByTestId('trade-usd-input').fill('100');
    await expect(dialog.getByTestId('trade-token-input')).toHaveValue('200', { timeout: 5_000 });
    await expect(dialog.getByText('Итого к оплате')).toBeVisible();
    await expect(dialog.getByText('Позиция после сделки')).toBeVisible();
    await expect(dialog.getByText('Комиссия сети (gas)')).toBeVisible();
    await expect(dialog.locator('.ticket-summary')).toContainText('0,38 $');
    await expect(dialog.locator('.ticket-summary')).toContainText('199 BASED');
    await expect
      .poll(() => requests.some((entry) => entry.startsWith('POST /api/v1/swap/preview')))
      .toBe(true);

    await dialog.getByRole('switch', { name: 'Включить Автоматика' }).click();
    const automation = dialog.getByTestId('trade-automation-block');
    await expect(automation).toBeVisible();
    expect(
      await automation
        .locator('.m-tp-card')
        .first()
        .evaluate((element) => {
          const style = getComputedStyle(element);
          return { radius: style.borderRadius, background: style.backgroundColor };
        }),
    ).toEqual({ radius: '12px', background: 'rgb(248, 250, 252)' });
    expect(
      await automation
        .locator('.m-tp-dot.pos')
        .evaluate((element) => getComputedStyle(element).backgroundColor),
    ).toBe('rgb(11, 115, 89)');
    expect(
      await automation
        .locator('.m-tp-dot.neg')
        .evaluate((element) => getComputedStyle(element).backgroundColor),
    ).toBe('rgb(185, 51, 75)');
    await automation.getByTestId('trade-take-profit-input').fill('10');
    await automation.getByTestId('trade-stop-loss-input').fill('5');
    await expect(dialog.locator('.ticket-summary')).toContainText('+10,0%');
    await expect(dialog.locator('.ticket-summary')).toContainText('−5,0%');
    await dialog.getByRole('switch', { name: 'Включить Автоматика' }).click();
    await expect(dialog.getByTestId('trade-automation-block')).toHaveCount(0);

    await dialog.getByRole('switch', { name: 'Включить Отложенная' }).click();
    const shift = dialog.getByTestId('trade-shift-controls');
    await expect(shift).toBeVisible();
    await expect(dialog.locator('.modal-sub')).toContainText('Отложенный ордер');
    expect(
      await shift.locator('.m-trigger-box').evaluate((element) => {
        const style = getComputedStyle(element);
        return { radius: style.borderRadius, background: style.backgroundColor };
      }),
    ).toEqual({ radius: '12px', background: 'rgb(248, 250, 252)' });
    expect(
      await dialog
        .locator('.m-amount-card.is-delayed')
        .evaluate((element) => getComputedStyle(element).backgroundColor),
    ).toBe('rgb(241, 246, 255)');
    await expect(dialog.locator('.ticket-summary')).toContainText('сдвиг −5%');
    await expect(dialog.locator('.ticket-summary')).toContainText('0,475 $');
    await shift.getByRole('button', { name: '50%' }).click();
    await expect(dialog.locator('.ticket-summary')).toContainText('сдвиг −50%');
    await expect(dialog.getByRole('button', { name: 'Создать отложенную покупку' })).toBeVisible();
    await dialog.getByRole('switch', { name: 'Включить Отложенная' }).click();
    await expect(dialog.locator('.ticket-summary')).not.toContainText('сдвиг −50%');
    await expect(dialog.locator('.modal-sub')).toContainText('Котировка KyberSwap');

    await dialog.getByRole('switch', { name: 'Включить Автоматика' }).click();
    await automation.getByTestId('trade-take-profit-input').fill('2000');
    await expect(automation.getByText(/допустимый диапазон 1–1000%/)).toBeVisible();
    await automation.getByTestId('trade-take-profit-input').fill('10');
    await automation.getByTestId('trade-stop-loss-input').fill('5');
    await dialog.getByTestId('trade-usd-input').fill('600');
    await expect(dialog.locator('[data-totp-notice]')).toContainText(
      'Потребуется подтверждение TOTP',
    );
    const automationSwitch = dialog.getByRole('switch', { name: 'Включить Автоматика' });
    await automationSwitch.click();
    await expect(automationSwitch).toHaveAttribute('aria-checked', 'false');
    await dialog.getByTestId('trade-usd-input').fill('100');
    await expect(dialog.getByTestId('trade-token-input')).toHaveValue('200', { timeout: 5_000 });
    await expect
      .poll(() => automationSwitch.evaluate((element) => getComputedStyle(element).backgroundColor))
      .toBe('rgb(221, 226, 235)');

    await shot(page, 'order-buy-1920.png');
    const box1920 = await dialog.boundingBox();
    expect(box1920?.width ?? 0).toBeGreaterThan(1000);
    expect(box1920?.width ?? 0).toBeLessThanOrEqual(1100);

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(dialog).toBeVisible();
    await shot(page, 'order-buy-1440.png');
    const box1440 = await dialog.boundingBox();
    expect(box1440?.width ?? 0).toBeLessThanOrEqual(1100);
    expect(box1440?.x ?? 0).toBeGreaterThanOrEqual(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, 'order-buy-390.png');
    const mobileMetrics = await dialog.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      docOverflow: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(mobileMetrics.scrollWidth).toBeLessThanOrEqual(mobileMetrics.clientWidth + 1);
    expect(mobileMetrics.docOverflow).toBeLessThanOrEqual(1);
    await page.setViewportSize({ width: 1920, height: 1080 });

    // Manual bookkeeping keeps the mock layout and the real ManualOrderForm fields.
    await dialog.getByRole('button', { name: 'Ручной учёт' }).click();
    await expect(dialog.locator('#manual-order-form')).toBeVisible();
    await expect(dialog.locator('.modal-sub')).toContainText('Ручной учёт');
    const dateTrigger = dialog.getByRole('button', { name: /^Дата:/ });
    await dateTrigger.click();
    const calendarDialog = dialog.getByRole('dialog', { name: 'Календарь' });
    await expect(calendarDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(calendarDialog).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(dateTrigger).toBeFocused();
    await expect(dialog.locator('#manual-order-form')).toContainText('Кошелёк');
    await expect(dialog.locator('#manual-order-form')).toContainText('Дата');
    await expect(dialog.locator('#manual-order-form')).toContainText('Заметка');
    await expect(dialog.getByRole('button', { name: 'Сохранить покупку' })).toBeVisible();
    const manualNoteStyle = await dialog
      .locator('#manual-order-form .om-manual-note')
      .evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          height: style.height,
          radius: style.borderRadius,
          border: style.borderColor,
          fontSize: style.fontSize,
        };
      });
    expect(manualNoteStyle).toEqual({
      height: '36px',
      radius: '10px',
      border: 'rgb(14, 22, 38)',
      fontSize: '12px',
    });
    await expect(dialog.getByRole('switch', { name: 'Включить Отложенная' })).toHaveCount(0);
    await shot(page, 'order-buy-manual-1920.png');
    const manualOverflow = await dialog.evaluate(
      (element) => element.scrollWidth - element.clientWidth,
    );
    expect(manualOverflow).toBeLessThanOrEqual(1);
    await dialog.getByRole('button', { name: 'Ончейн' }).click();
    await expect(dialog.locator('#manual-order-form')).toHaveCount(0);

    // Switch to sell: real active group + FIFO lots load and prefill the full position.
    await dialog.getByRole('tab', { name: 'Продать' }).click();
    await expect(page.getByRole('dialog', { name: 'Продать BASED' })).toBeVisible();
    const sellDialog = page.locator('.signal-order-modal');
    await expect(sellDialog.getByRole('heading', { name: 'Закрытие ордера' })).toBeVisible();
    await expect(sellDialog.getByText('Сводка продажи')).toBeVisible();
    await expect(sellDialog.locator('.modal-sub')).toContainText('Котировка KyberSwap');
    await expect(sellDialog.getByRole('button', { name: /Создать отложенную/ })).toHaveCount(0);
    await expect(sellDialog.getByRole('switch', { name: 'Включить Отложенная' })).toHaveCount(0);
    await expect(sellDialog.getByRole('switch', { name: 'Включить Автоматика' })).toHaveCount(0);
    await expect(sellDialog.locator('.m-lot')).toHaveCount(2, { timeout: 5_000 });
    await expect(sellDialog.locator('.m-lot button')).toHaveCount(0);
    await expect(sellDialog.locator('.m-lot-index').first()).toHaveText('1');
    await expect(sellDialog.locator('.m-lot[data-lot-order="2"]')).toBeVisible();
    await expect(sellDialog.getByTestId('trade-token-input')).toHaveValue('2');
    await expect(sellDialog.locator('.ticket-summary')).toContainText('FIFO-лоты к списанию');
    await expect(sellDialog.locator('.ticket-summary')).toContainText('2 из 2');
    await expect(sellDialog.locator('.ticket-summary')).toContainText('К получению');
    await expect(sellDialog.locator('.ticket-summary')).toContainText('Результат сделки');
    await shot(page, 'order-sell-1920.png');

    // The receive-currency listbox opens and selects options; Escape closes only the list.
    const sellCurrency = sellDialog.getByTestId('trade-source-select');
    await expect(sellCurrency).toHaveAttribute('aria-haspopup', 'listbox');
    await sellCurrency.click();
    const currencyList = sellDialog.getByRole('listbox', { name: 'Валюта получения' });
    await expect(currencyList).toBeVisible();
    await expect(sellDialog.getByRole('option', { name: /USDC/ })).toBeVisible();
    await expect(sellDialog.getByRole('option', { name: /USDT/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(currencyList).toHaveCount(0);
    await expect(sellDialog).toBeVisible();
    await sellCurrency.click();
    await expect(currencyList).toBeVisible();
    await sellDialog.getByRole('option', { name: /USDT/ }).click();
    await expect(sellDialog.getByTestId('trade-source-select')).toContainText('USDT');
    await expect(currencyList).toHaveCount(0);
    await sellDialog.getByTestId('trade-source-select').click();
    await sellDialog.getByRole('option', { name: /USDC/ }).click();
    await expect(sellDialog.getByTestId('trade-source-select')).toContainText('USDC');

    await sellDialog.getByTestId('trade-token-input').fill('1');
    await expect(sellDialog.locator('.ticket-summary')).toContainText('1 из 2');
    await expect(sellDialog.locator('.ticket-summary')).toContainText('Остаток позиции');
    await expect.poll(() => requests.includes('GET /api/v1/trade-groups/' + GROUP_ID)).toBe(true);

    await page.setViewportSize({ width: 1440, height: 900 });
    await shot(page, 'order-sell-1440.png');
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, 'order-sell-390.png');
    const sellMobile = await sellDialog.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      docOverflow: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(sellMobile.scrollWidth).toBeLessThanOrEqual(sellMobile.clientWidth + 1);
    expect(sellMobile.docOverflow).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
    await expect(page.locator('#root')).not.toHaveAttribute('aria-hidden', 'true');

    // Signal Dark keeps the mock surfaces readable.
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.evaluate(() => localStorage.setItem('nexter-theme', 'signal-dark'));
    await page.reload();
    await basedBlock.waitFor();
    await basedBlock.getByRole('button', { name: 'Купить BASED' }).click();
    const darkDialog = page.locator('.signal-order-modal');
    await expect(darkDialog).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(
      await darkDialog.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          background: style.backgroundColor,
          border: style.borderColor,
          color: style.color,
        };
      }),
    ).toEqual({
      background: 'rgb(21, 29, 43)',
      border: 'rgb(38, 50, 72)',
      color: 'rgb(236, 242, 255)',
    });
    expect(
      await darkDialog
        .locator('.modal-title')
        .evaluate((element) => getComputedStyle(element).color),
    ).toBe('rgb(236, 242, 255)');
    expect(
      await darkDialog.locator('.ticket-summary').evaluate((element) => {
        const style = getComputedStyle(element);
        return { background: style.backgroundColor, border: style.borderLeftColor };
      }),
    ).toEqual({ background: 'rgb(27, 37, 54)', border: 'rgb(38, 50, 72)' });
    await shot(page, 'order-buy-dark-1920.png');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  });

  test('order ticket resets buy-only delayed and protection state when switching to sell', async ({
    page,
  }) => {
    const { requests } = await installMocks(page, { connectedWallet: true });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/trading/tokens');
    await page
      .getByTestId('token-block-BASED')
      .getByRole('button', { name: 'Купить BASED' })
      .click();
    const dialog = page.locator('.signal-order-modal');
    await expect(dialog).toBeVisible();
    const sourceCards = dialog.getByTestId('trade-source-select');
    await expect(sourceCards).toContainText('USDC');
    await expect(sourceCards).toContainText(/1\s*500,50\s*\$/);
    await expect(sourceCards).toContainText('USDT');
    await expect(sourceCards).toContainText(/2\s*500,25\s*\$/);
    await expect
      .poll(() => requests.some((entry) => entry.startsWith('GET /api/v1/swap/balances')))
      .toBe(true);

    await dialog.getByTestId('trade-usd-input').fill('10');
    await expect(dialog.getByTestId('trade-token-input')).toHaveValue('20');
    await dialog.getByRole('switch', { name: 'Включить Отложенная' }).click();
    const delayedButton = dialog.getByRole('button', { name: 'Создать отложенную покупку' });
    await expect(delayedButton).toBeEnabled();
    await expect(dialog.locator('.modal-sub')).toContainText('Отложенный ордер');

    await dialog.getByRole('switch', { name: 'Включить Автоматика' }).click();
    const automation = dialog.getByTestId('trade-automation-block');
    await automation.getByTestId('trade-take-profit-input').fill('2000');
    await expect(automation.getByText(/допустимый диапазон 1–1000%/)).toBeVisible();
    await expect(delayedButton).toBeDisabled();
    await expect(dialog.locator('.ticket-summary')).toContainText('К оплате при исполнении');

    await dialog.getByRole('tab', { name: 'Продать' }).click();
    const sellDialog = page.locator('.signal-order-modal');
    await expect(sellDialog.getByRole('heading', { name: 'Закрытие ордера' })).toBeVisible();
    await expect(sellDialog.getByText('Сводка продажи')).toBeVisible();
    await expect(sellDialog.getByTestId('trade-token-input')).toHaveValue('2');
    await expect(sellDialog.getByTestId('trade-usd-input')).toHaveValue('1');
    await expect(sellDialog.getByRole('switch', { name: 'Включить Отложенная' })).toHaveCount(0);
    await expect(sellDialog.getByRole('switch', { name: 'Включить Автоматика' })).toHaveCount(0);
    await expect(sellDialog.getByTestId('trade-automation-block')).toHaveCount(0);
    await expect(sellDialog.getByTestId('trade-shift-controls')).toHaveCount(0);
    await expect(sellDialog.getByRole('button', { name: /Создать отложенную/ })).toHaveCount(0);
    await expect(sellDialog.locator('.modal-sub')).toContainText('Котировка KyberSwap');
    await expect(sellDialog.locator('.modal-sub')).not.toContainText('Отложенный ордер');
    await expect(sellDialog.locator('.m-foot-total')).toContainText('К получению');
    await expect(sellDialog.locator('.m-foot-total')).not.toContainText('К оплате при исполнении');
    await expect(sellDialog.locator('.ticket-summary')).not.toContainText('допустимый диапазон');
    const sellSubmit = sellDialog.getByRole('button', { name: 'Продать BASED' });
    await expect(sellSubmit).toBeEnabled();
    expect(requests.filter((entry) => entry.includes('/pending-orders'))).toEqual([]);

    // Submitting the sell ticket runs the real quote → build path, never pending-order creation.
    await sellSubmit.click();
    await expect
      .poll(() => requests.some((entry) => entry.startsWith('POST /api/v1/swap/quote')))
      .toBe(true);
    await expect
      .poll(() => requests.some((entry) => entry.startsWith('POST /api/v1/swap/build')))
      .toBe(true);
    await expect(sellDialog.getByRole('alert')).toContainText('Не удалось выполнить обмен');
    expect(requests.filter((entry) => entry.includes('/pending-orders'))).toEqual([]);
    await shot(page, 'order-sell-connected-1920.png');
    await page.keyboard.press('Escape');
    await expect(page.locator('.signal-order-modal')).toHaveCount(0);
  });

  test('order ticket TOTP step-up focuses the real code input, validates, cancels and verifies', async ({
    page,
  }) => {
    const { requests } = await installMocks(page, { connectedWallet: true });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/trading/tokens');
    await page
      .getByTestId('token-block-BASED')
      .getByRole('button', { name: 'Купить BASED' })
      .click();
    const dialog = page.locator('.signal-order-modal');
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('trade-usd-input').fill('600');
    await expect(dialog.getByTestId('trade-token-input')).toHaveValue('1200');
    await expect(dialog.locator('[data-totp-notice]')).toContainText(
      'Потребуется подтверждение TOTP',
    );
    const submit = dialog.getByRole('button', { name: /Купить BASED/ });
    await expect(submit).toContainText('TOTP');
    await expect(submit).toBeEnabled();
    await submit.click();

    const totp = page.locator('.signal-totp-modal');
    await expect(totp).toBeVisible();
    const codeInput = totp.getByLabel('Код TOTP');
    await expect(codeInput).toBeFocused();
    await expect(page.locator('#root')).toHaveAttribute('inert', '');
    expect(
      await totp.evaluate((element) => {
        const style = getComputedStyle(element);
        return { background: style.backgroundColor, border: style.borderColor };
      }),
    ).toEqual({ background: 'rgb(255, 255, 255)', border: 'rgb(231, 235, 242)' });
    const confirm = totp.getByRole('button', { name: 'Подтвердить' });
    await expect(confirm).toBeDisabled();

    // Cancel closes only the stacked TOTP modal and keeps the ticket editable.
    await totp.getByRole('button', { name: 'Отмена' }).click();
    await expect(totp).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('alert')).toContainText('Не удалось выполнить обмен');
    expect(requests.filter((entry) => entry.includes('/pending-orders'))).toEqual([]);

    // Second attempt: invalid code shows the real TOTP error, valid code proceeds.
    await submit.click();
    await expect(totp).toBeVisible();
    await expect(codeInput).toBeFocused();
    await codeInput.fill('123456');
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await expect(totp.getByRole('alert')).toContainText('Неверный код. Попробуйте ещё раз.');
    await expect
      .poll(() => requests.some((entry) => entry.startsWith('POST /api/v1/auth/step-up')))
      .toBe(true);
    await codeInput.fill('654321');
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await expect(totp).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(page.locator('#root')).toHaveAttribute('inert', '');
    await expect
      .poll(() => requests.some((entry) => entry.startsWith('POST /api/v1/swap/build')))
      .toBe(true);
    // Execution proceeds to wallet signing (stubbed failure in E2E) and stays on the ticket.
    await expect(dialog.getByRole('alert')).toContainText('Не удалось выполнить обмен');
    expect(requests.filter((entry) => entry.includes('/pending-orders'))).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator('.signal-order-modal')).toHaveCount(0);
    await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  });

  test('order ticket TOTP step-up keeps Signal Dark surfaces and Escape closes only the step-up', async ({
    page,
  }) => {
    await installMocks(page, { connectedWallet: true, dark: true });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/trading/tokens');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-design', 'signal');
    await page
      .getByTestId('token-block-BASED')
      .getByRole('button', { name: 'Купить BASED' })
      .click();
    const dialog = page.locator('.signal-order-modal');
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('trade-usd-input').fill('600');
    await expect(dialog.getByTestId('trade-token-input')).toHaveValue('1200');
    await dialog.getByRole('button', { name: /Купить BASED/ }).click();

    const totp = page.locator('.signal-totp-modal');
    await expect(totp).toBeVisible();
    const codeInput = totp.getByLabel('Код TOTP');
    await expect(codeInput).toBeFocused();
    await expect(page.locator('#root')).toHaveAttribute('inert', '');
    expect(
      await totp.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          background: style.backgroundColor,
          border: style.borderColor,
          color: style.color,
        };
      }),
    ).toEqual({
      background: 'rgb(21, 29, 43)',
      border: 'rgb(38, 50, 72)',
      color: 'rgb(236, 242, 255)',
    });
    expect(
      await totp
        .locator('.m-totp-mark')
        .evaluate((element) => getComputedStyle(element).backgroundColor),
    ).toBe('rgb(23, 39, 66)');
    const darkField = await totp.locator('.m-totp-field').evaluate((element) => {
      const style = getComputedStyle(element);
      const input = element.querySelector('input') as HTMLInputElement;
      const inputStyle = getComputedStyle(input);
      return {
        background: style.backgroundColor,
        borderWidth: style.borderTopWidth,
        inputColor: inputStyle.color,
        inputSize: inputStyle.fontSize,
      };
    });
    expect(darkField.borderWidth).toBe('0px');
    expect(darkField.background).not.toBe('rgb(255, 255, 255)');
    expect(darkField.background).not.toBe('rgb(241, 246, 255)');
    expect(darkField.inputColor).toBe('rgb(236, 242, 255)');
    expect(darkField.inputSize).toBe('32px');
    await codeInput.fill('654321');
    const confirm = totp.getByRole('button', { name: 'Подтвердить' });
    await expect(confirm).toBeEnabled();
    expect(
      await confirm.evaluate((element) => {
        const style = getComputedStyle(element);
        return { background: style.backgroundColor, color: style.color };
      }),
    ).toEqual({ background: 'rgb(31, 79, 255)', color: 'rgb(255, 255, 255)' });
    await shot(page, 'order-totp-dark-1920.png');

    await page.keyboard.press('Escape');
    await expect(totp).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
    await expect(page.locator('#root')).toHaveAttribute('inert', '');
    await shot(page, 'order-buy-dark-after-totp-1920.png');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  });

  test('workspace tasks shows every status, overdue from past months and tasks without a date', async ({
    page,
  }) => {
    const { tasks } = await installMocks(page);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/workspace/tasks');
    await expect(page.locator('.ws-page-tasks')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Все задачи по срокам' })).toBeVisible();

    // Filter defaults to all tasks; the tab counter equals the available tasks.
    await expect(page.getByRole('button', { name: /^Фильтр: Все задачи/ })).toBeVisible();
    await expect(page.locator('[data-ws-count="tasks"]')).toHaveText(String(tasks.length));
    await expect(page.locator('.ws-task-row')).toHaveCount(tasks.length);
    await expect(page.locator('.ws-all-tasks-head .ws-group-count')).toHaveText(
      String(tasks.length),
    );
    await expect(page.locator('[data-ws-tasks-summary]')).toContainText('Просрочено');
    await expect(page.locator('[data-ws-tasks-summary]')).toContainText('Без срока');

    // Calendar shows active, done, overdue and cancelled chips, not hidden by the filter.
    const todayCell = page.locator(`[data-date="${TODAY_KEY}"]`);
    await expect(todayCell).toBeVisible();
    await expect(todayCell.locator('.ws-cal-task')).toHaveCount(3);
    await expect(todayCell.locator('[data-task-tone="open"]')).toHaveCount(1);
    await expect(todayCell.locator('[data-task-tone="done"]')).toHaveCount(1);
    await expect(todayCell.locator('[data-task-tone="overdue"]')).toHaveCount(1);
    await expect(todayCell.locator('.ws-cal-more')).toContainText('+1 ещё');
    await expect(todayCell).toContainText('Выполненная задача на сегодня');
    await expect(page.locator('.ws-legend')).toContainText('Активные');
    await expect(page.locator('.ws-legend')).toContainText('Выполненные');
    await expect(page.locator('.ws-legend')).toContainText('Просроченные');
    await expect(page.locator('.ws-legend')).toContainText('Отменённые');

    // Grouped panel exposes past-month overdue, no-date, done and today tasks.
    const overdueGroup = page.locator('[data-ws-group="overdue"]');
    await expect(overdueGroup).toContainText('Старая просроченная из прошлого месяца');
    await expect(overdueGroup.locator('.ws-task-row')).toHaveCount(2);
    const noDateGroup = page.locator('[data-ws-group="nodate"]');
    await expect(noDateGroup).toContainText('Задача без срока');
    await expect(noDateGroup.locator('.ws-task-row')).toHaveCount(8);
    const doneGroup = page.locator('[data-ws-group="done"]');
    await expect(doneGroup).toContainText('Выполненная задача на сегодня');
    await expect(doneGroup).toContainText('Старая выполненная из прошлого месяца');
    await expect(doneGroup.locator('.ws-task-row')).toHaveCount(2);
    const cancelledGroup = page.locator('[data-ws-group="cancelled"]');
    await expect(cancelledGroup).toContainText('Отменённая задача');
    const todayGroup = page.locator('[data-ws-group="today"]');
    await expect(todayGroup).toContainText('Активная задача на сегодня');

    await shot(page, 'tasks-all-1920.png');
    await page.locator('.ws-all-tasks').scrollIntoViewIfNeeded();
    await shot(page, 'tasks-panel-1920.png');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('.ws-all-tasks').scrollIntoViewIfNeeded();
    await shot(page, 'tasks-all-1440.png');
    await shot(page, 'tasks-panel-1440.png');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.ws-all-tasks').scrollIntoViewIfNeeded();
    await shot(page, 'tasks-all-390.png');
    await shot(page, 'tasks-panel-390.png');
    const overflow = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth - window.innerWidth,
      body: document.body.scrollWidth - window.innerWidth,
    }));
    expect(overflow.document).toBeLessThanOrEqual(1);
    expect(overflow.body).toBeLessThanOrEqual(1);
    await page.setViewportSize({ width: 1920, height: 1080 });

    // Manual filter only affects the grouped list; calendar still shows completed tasks.
    await page.getByRole('button', { name: /^Фильтр:/ }).click();
    await page.getByRole('menuitemradio', { name: /^Открытые/ }).click();
    await expect(page.locator('[data-ws-group="done"]')).toHaveCount(0);
    await expect(page.locator('[data-ws-group="cancelled"]')).toHaveCount(0);
    await expect(todayCell.locator('[data-task-tone="done"]')).toHaveCount(1);
    await expect(page.locator('.ws-all-tasks-head .ws-group-count')).toHaveText('13');
    await expect(page.locator('.ws-task-row')).toHaveCount(13);
    await page.getByRole('button', { name: /^Фильтр:/ }).click();
    await page.getByRole('menuitemradio', { name: /^Все задачи/ }).click();
    await expect(page.locator('[data-ws-group="done"]')).toBeVisible();
    await expect(page.locator('.ws-all-tasks-head .ws-group-count')).toHaveText(
      String(tasks.length),
    );
    await expect(page.locator('.ws-task-row')).toHaveCount(tasks.length);

    // Signal Dark keeps the calendar and the all-tasks panel readable.
    await page.evaluate(() => localStorage.setItem('nexter-theme', 'signal-dark'));
    await page.reload();
    await expect(page.locator('.ws-page-tasks')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.ws-all-tasks')).toContainText('Все задачи по срокам');
    await page.locator('.ws-all-tasks').scrollIntoViewIfNeeded();
    await shot(page, 'tasks-dark-1920.png');
  });
});
