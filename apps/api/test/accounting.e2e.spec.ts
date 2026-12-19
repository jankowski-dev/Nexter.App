import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { and, eq, sql } from 'drizzle-orm';
import { generateSync } from 'otplib';
import request from 'supertest';
import {
  accounts,
  auditLog,
  createDb,
  lots,
  notifications,
  portfolioSnapshots,
  postings,
  tradeGroups,
  transactions,
  users,
  type Database,
} from '@nexter/db';
import { Decimal } from 'decimal.js';
import fc from 'fast-check';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { TradePolicyService } from '../src/modules/accounting/trade-policy.service';
import { AllExceptionsFilter } from '../src/shared/errors/all-exceptions.filter';

const canRun = Boolean(
  process.env.NEXTER_TEST_DB === '1' &&
  process.env.DATABASE_URL &&
  process.env.SETUP_TOKEN &&
  process.env.AUTH_ENCRYPTION_KEY,
);

const password = 'correct horse battery staple';

function csrfFrom(response: request.Response): string {
  const setCookie = response.headers['set-cookie'];
  const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const raw = cookies.find((value) => value.startsWith('nexter_csrf='));

  return raw?.split(';')[0]?.split('=')[1] ?? '';
}

function sumByAsset(postings: Array<{ assetId: string; amount: string }>) {
  const totals = new Map<string, Decimal>();

  for (const posting of postings) {
    totals.set(
      posting.assetId,
      (totals.get(posting.assetId) ?? new Decimal(0)).plus(posting.amount),
    );
  }

  return totals;
}

describe.runIf(canRun)('Accounting e2e', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof createDb>['pool'];
  let emailCounter = 0;

  async function setupOwner(agent: ReturnType<typeof request.agent>) {
    const email = `accounting-e2e-${Date.now()}-${emailCounter++}@example.com`;
    const setup = await agent
      .post('/api/v1/auth/setup')
      .send({ setupToken: process.env.SETUP_TOKEN, email, password })
      .expect(201);

    const totpSetup = await agent
      .post('/api/v1/auth/2fa/setup')
      .set('x-csrf-token', csrfFrom(setup))
      .expect(200);
    const secret = totpSetup.body.secret as string;
    const enabled = await agent
      .post('/api/v1/auth/2fa/enable')
      .set('x-csrf-token', csrfFrom(setup))
      .send({ code: generateSync({ secret }) })
      .expect(200);

    return {
      email,
      userId: setup.body.user.id as string,
      csrf: csrfFrom(enabled),
    };
  }

  async function create(
    agent: ReturnType<typeof request.agent>,
    csrf: string,
    body: Record<string, unknown>,
  ) {
    if (body.type === 'buy' && typeof body.assetId === 'string') {
      const watchlist = await agent
        .post('/api/v1/watchlist')
        .set('x-csrf-token', csrf)
        .send({ assetId: body.assetId });
      if (watchlist.status !== 201 && watchlist.status !== 409) {
        throw new Error(`Failed to prepare watchlist for buy: ${watchlist.status}`);
      }
    }

    if (body.type === 'sell' && !body.tradeGroupId && typeof body.assetId === 'string') {
      const groups = await agent
        .get(`/api/v1/trade-groups?assetId=${body.assetId}&limit=100`)
        .expect(200);
      const group = (
        groups.body.data as Array<{ id: string; status: string; remainingAmount: string }>
      ).find((item) => item.status !== 'closed' && Number(item.remainingAmount) > 0);
      if (group) body = { ...body, tradeGroupId: group.id };
    }

    return agent.post('/api/v1/transactions').set('x-csrf-token', csrf).send(body).expect(201);
  }

  async function getAssets(agent: ReturnType<typeof request.agent>) {
    const response = await agent.get('/api/v1/assets').expect(200);
    return response.body.assets as Array<{
      id: string;
      chainId: string;
      chainCode: string;
      symbol: string;
    }>;
  }

  async function getAccounts(agent: ReturnType<typeof request.agent>) {
    const response = await agent.get('/api/v1/accounts').expect(200);
    return response.body.accounts as Array<{
      id: string;
      name: string;
      type: string;
      chainId: string | null;
    }>;
  }

  async function setPrice(
    agent: ReturnType<typeof request.agent>,
    csrf: string,
    assetId: string,
    priceUsd: string,
  ) {
    return agent
      .post(`/api/v1/prices/${assetId}`)
      .set('x-csrf-token', csrf)
      .send({ priceUsd })
      .expect(201);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.register(cookie as any);
    app.setGlobalPrefix('api/v1', { exclude: ['health', 'ready'] });
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const created = createDb(process.env.DATABASE_URL ?? '');
    db = created.db;
    pool = created.pool;
  }, 30_000);

  beforeEach(async () => {
    await db.execute(sql`truncate table prices, market_quotes, users restart identity cascade`);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('records buy, sell, swap, transfer and income with balanced postings', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const assetsResponse = await agent.get('/api/v1/assets').expect(200);
    const allAssets = assetsResponse.body.assets as Array<{
      id: string;
      chainId: string;
      chainCode: string;
      symbol: string;
    }>;
    const asset = (chainCode: string, symbol: string) => {
      const found = allAssets.find(
        (item) => item.chainCode === chainCode && item.symbol === symbol,
      );
      expect(found).toBeDefined();
      return found as { id: string; chainId: string };
    };

    const usdc = asset('bsc', 'USDC');
    const bnb = asset('bsc', 'BNB');
    const link = asset('bsc', 'LINK');
    const based = asset('bsc', 'BASED');

    const accountsResponse = await agent.get('/api/v1/accounts').expect(200);
    const bscWallet = (
      accountsResponse.body.accounts as Array<{
        id: string;
        name: string;
        type: string;
      }>
    ).find((item) => item.name === 'Tangem BSC');
    expect(bscWallet).toBeDefined();

    const [secondWallet] = await db
      .insert(accounts)
      .values({
        userId: owner.userId,
        name: 'Test BSC 2',
        type: 'wallet',
        chainId: link.chainId,
        isSystem: false,
      })
      .returning();

    expect(secondWallet).toBeDefined();

    const depositUsdc = await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: bscWallet?.id,
      assetId: usdc.id,
      amount: '1000',
      usdValue: '1000',
    });
    expect(sumByAsset(depositUsdc.body.transaction.postings).size).toBe(1);

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: bscWallet?.id,
      assetId: bnb.id,
      amount: '1',
      usdValue: '600',
    });

    const buy = await create(agent, owner.csrf, {
      type: 'buy',
      accountId: bscWallet?.id,
      assetId: link.id,
      amount: '10',
      quoteAssetId: usdc.id,
      quoteAmount: '150',
      feeAssetId: bnb.id,
      feeAmount: '0.001',
      feeUsdValue: '0.6',
    });

    const buyBalances = sumByAsset(buy.body.transaction.postings);
    expect([...buyBalances.values()].every((value) => value.isZero())).toBe(true);

    await agent
      .post(`/api/v1/prices/${link.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ priceUsd: '20' })
      .expect(201);
    await agent
      .post(`/api/v1/prices/${based.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ priceUsd: '2' })
      .expect(201);
    await agent
      .post(`/api/v1/prices/${bnb.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ priceUsd: '600' })
      .expect(201);

    const afterBuy = await agent.get('/api/v1/positions').expect(200);
    const linkPosition = (
      afterBuy.body.positions as Array<{
        asset: { id: string };
        amount: string;
        costBasisUsd: string;
      }>
    ).find((position) => position.asset.id === link.id);
    expect(linkPosition?.amount).toBe('10.000000000000000000');
    expect(linkPosition?.costBasisUsd).toBe('150.60000000');

    const sell = await create(agent, owner.csrf, {
      type: 'sell',
      accountId: bscWallet?.id,
      assetId: link.id,
      amount: '4',
      proceedsAssetId: usdc.id,
      proceedsAmount: '80',
      feeAssetId: bnb.id,
      feeAmount: '0.001',
      feeUsdValue: '0.6',
    });
    const sellBalances = sumByAsset(sell.body.transaction.postings);
    expect([...sellBalances.values()].every((value) => value.isZero())).toBe(true);

    const dashboardAfterSell = await agent.get('/api/v1/dashboard/summary').expect(200);
    expect(dashboardAfterSell.body.realizedPnlUsd).toBe('19.16000000');

    const swap = await create(agent, owner.csrf, {
      type: 'swap',
      accountId: bscWallet?.id,
      assetInId: link.id,
      amountIn: '2',
      assetOutId: based.id,
      amountOut: '20',
      usdValueIn: '40',
      usdValueOut: '40',
      feeAssetId: bnb.id,
      feeAmount: '0.001',
      feeUsdValue: '0.6',
    });
    const swapBalances = sumByAsset(swap.body.transaction.postings);
    expect([...swapBalances.values()].every((value) => value.isZero())).toBe(true);

    const transfer = await create(agent, owner.csrf, {
      type: 'transfer',
      fromAccountId: bscWallet?.id,
      toAccountId: secondWallet?.id,
      assetId: link.id,
      amount: '1',
      usdValue: '20',
    });
    const transferBalances = sumByAsset(transfer.body.transaction.postings);
    expect([...transferBalances.values()].every((value) => value.isZero())).toBe(true);

    const income = await create(agent, owner.csrf, {
      type: 'income',
      accountId: bscWallet?.id,
      assetId: bnb.id,
      amount: '0.5',
      usdValue: '300',
    });
    const incomeBalances = sumByAsset(income.body.transaction.postings);
    expect([...incomeBalances.values()].every((value) => value.isZero())).toBe(true);

    const positions = await agent.get('/api/v1/positions').expect(200);
    const finalLink = (
      positions.body.positions as Array<{
        asset: { id: string };
        amount: string;
        costBasisUsd: string;
      }>
    ).find((position) => position.asset.id === link.id);
    expect(finalLink?.amount).toBe('4.000000000000000000');
    expect(finalLink?.costBasisUsd).toBe('60.24000000');

    const summary = await agent.get('/api/v1/dashboard/summary').expect(200);
    expect(summary.body.realizedPnlUsd).toBe('29.04000000');
    expect(summary.body.incomeUsd).toBe('300.00000000');
    expect(summary.body.unrealizedPnlUsd).toBe('19.16000000');
    expect(summary.body.totalPnlUsd).toBe('348.20000000');
    expect(summary.body.cashUsd).toBe('930.00000000');
    expect(summary.body.cashByAsset).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ symbol: 'USDC', valueUsd: '930.00000000' }),
      ]),
    );
    expect(summary.body.gasUsd).toBe('0.00000000');
    expect(summary.body.grossProfitUsd).toBe('29.04000000');
    expect(summary.body.grossLossUsd).toBe('0.00000000');
    expect(summary.body.profitFactor).toBeNull();
    expect(summary.body.winningTrades).toBe(1);
    expect(summary.body.losingTrades).toBe(0);
    expect(summary.body.winRatePct).toBe('100.00');
    expect(summary.body.positiveUnrealizedUsd).toBe('19.76000000');
    expect(summary.body.negativeUnrealizedUsd).toBe('0.60000000');
    expect(summary.body.missingPrices).toEqual([]);
    expect(new Decimal(summary.body.equityUsd).minus(summary.body.netDepositsUsd).toFixed(8)).toBe(
      summary.body.totalPnlUsd,
    );

    const transactions = await agent.get('/api/v1/transactions').expect(200);
    expect(transactions.body.transactions).toHaveLength(7);

    const audits = await db.select().from(auditLog);
    expect(audits.filter((row) => row.action === 'accounting.transaction_created')).toHaveLength(7);
    expect(audits.some((row) => row.action === 'accounting.price_set')).toBe(true);

    const unbalanced = await db.execute(
      sql`select count(*)::int as n from (
        select transaction_id, asset_id
        from postings
        group by transaction_id, asset_id
        having sum(amount) <> 0
      ) q`,
    );
    expect((unbalanced.rows[0] as { n: number } | undefined)?.n).toBe(0);
  }, 60_000);

  it('splits rolling 24h and current-day closed P&L', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const allAssets = (await agent.get('/api/v1/assets').expect(200)).body.assets as Array<{
      id: string;
      symbol: string;
      chainCode: string;
    }>;
    const asset = (symbol: string) => {
      const found = allAssets.find((item) => item.chainCode === 'bsc' && item.symbol === symbol);
      expect(found).toBeDefined();
      return found as { id: string; symbol: string; chainCode: string };
    };
    const usdc = asset('USDC');
    const link = asset('LINK');
    const bnb = asset('BNB');
    const wallet = (
      (await agent.get('/api/v1/accounts').expect(200)).body.accounts as Array<{
        id: string;
        name: string;
      }>
    ).find((account) => account.name === 'Tangem BSC');
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc.id,
      amount: '2000',
      usdValue: '2000',
      occurredAt: '2026-01-05T12:00:00.000Z',
    });
    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link.id,
      amount: '10',
      quoteAssetId: usdc.id,
      quoteAmount: '100',
      occurredAt: '2026-01-05T12:00:00.000Z',
    });
    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link.id,
      amount: '4',
      proceedsAssetId: usdc.id,
      proceedsAmount: '60',
      occurredAt: '2026-02-10T12:00:00.000Z',
    });
    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link.id,
      amount: '6',
      proceedsAssetId: usdc.id,
      proceedsAmount: '90',
    });

    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: bnb.id,
      amount: '1',
      quoteAssetId: usdc.id,
      quoteAmount: '600',
      occurredAt: '2026-01-05T12:00:00.000Z',
    });
    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: bnb.id,
      amount: '1',
      proceedsAssetId: usdc.id,
      proceedsAmount: '605',
      occurredAt: '2026-02-10T12:00:00.000Z',
    });

    const groups = await agent.get('/api/v1/trade-groups?limit=100').expect(200);
    const linkGroup = (
      groups.body.data as Array<{ id: string; asset: { symbol: string }; status: string }>
    ).find((group) => group.asset.symbol === 'LINK');
    const bnbGroup = (
      groups.body.data as Array<{ id: string; asset: { symbol: string }; status: string }>
    ).find((group) => group.asset.symbol === 'BNB');
    expect(linkGroup?.status).toBe('closed');
    expect(bnbGroup?.status).toBe('closed');
    await db.execute(sql`
      update trade_groups
      set closed_at = date_trunc('day', now() at time zone 'Europe/Minsk')
        at time zone 'Europe/Minsk' - interval '1 minute'
      where id = ${bnbGroup?.id}
    `);

    const summary = await agent.get('/api/v1/dashboard/summary').expect(200);
    expect(summary.body.closedPnl24hUsd).toBe('55.00000000');
    expect(summary.body.closedPnlTodayUsd).toBe('50.00000000');
  }, 60_000);

  it('reports period statistics, asset breakdown and period-scoped export', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const allAssets = (await agent.get('/api/v1/assets').expect(200)).body.assets as Array<{
      id: string;
      symbol: string;
      chainCode: string;
    }>;
    const asset = (symbol: string) => {
      const found = allAssets.find((item) => item.chainCode === 'bsc' && item.symbol === symbol);
      expect(found).toBeDefined();
      return found as { id: string; symbol: string; chainCode: string };
    };
    const usdc = asset('USDC');
    const bnb = asset('BNB');
    const link = asset('LINK');

    const wallet = (
      (await agent.get('/api/v1/accounts').expect(200)).body.accounts as Array<{
        id: string;
        name: string;
      }>
    ).find((account) => account.name === 'Tangem BSC');
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc.id,
      amount: '1000',
      usdValue: '1000',
      occurredAt: '2026-01-05T12:00:00.000Z',
    });
    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: bnb.id,
      amount: '1',
      usdValue: '600',
      occurredAt: '2026-01-05T12:00:00.000Z',
    });
    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link.id,
      amount: '10',
      quoteAssetId: usdc.id,
      quoteAmount: '150',
      feeAssetId: bnb.id,
      feeAmount: '0.001',
      feeUsdValue: '0.6',
      occurredAt: '2026-01-10T12:00:00.000Z',
    });
    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link.id,
      amount: '4',
      proceedsAssetId: usdc.id,
      proceedsAmount: '80',
      feeAssetId: bnb.id,
      feeAmount: '0.001',
      feeUsdValue: '0.6',
      occurredAt: '2026-02-10T12:00:00.000Z',
    });

    const allTime = await agent.get('/api/v1/reports').expect(200);
    expect(allTime.body.period).toMatchObject({ from: null, to: null });
    expect(allTime.body.summary).toMatchObject({
      realizedPnlUsd: '19.16000000',
      grossProfitUsd: '19.16000000',
      grossLossUsd: '0.00000000',
      profitFactor: null,
      winningTrades: 1,
      losingTrades: 0,
      winRatePct: '100.00',
      feesUsd: '0.00000000',
      gasUsd: '0.00000000',
      depositsUsd: '1600.00000000',
      withdrawalsUsd: '0.00000000',
      netDepositsUsd: '1600.00000000',
      netPnlUsd: '19.16000000',
      transactionsCount: 4,
      tradesCount: 1,
    });
    expect(allTime.body.byAsset).toEqual([
      expect.objectContaining({
        asset: expect.objectContaining({ symbol: 'LINK' }),
        realizedPnlUsd: '19.16000000',
        grossProfitUsd: '19.16000000',
        grossLossUsd: '0.00000000',
        profitFactor: null,
        winningTrades: 1,
        losingTrades: 0,
        proceedsUsd: '80.00000000',
        costBasisUsd: '60.24000000',
        consumptionsCount: 1,
        tradesCount: 1,
      }),
    ]);
    expect(allTime.body.monthly).toHaveLength(2);
    expect(allTime.body.operations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ subtype: 'deposit', count: 2 }),
        expect.objectContaining({ subtype: 'buy', count: 1 }),
        expect.objectContaining({ subtype: 'sell', count: 1 }),
      ]),
    );

    const february = await agent.get('/api/v1/reports?from=2026-02-01&to=2026-02-28').expect(200);
    expect(february.body.period).toMatchObject({
      from: '2026-02-01',
      to: '2026-02-28',
      timezone: 'Europe/Minsk',
    });
    expect(february.body.summary).toMatchObject({
      realizedPnlUsd: '19.16000000',
      feesUsd: '0.00000000',
      depositsUsd: '0.00000000',
      withdrawalsUsd: '0.00000000',
      netDepositsUsd: '0.00000000',
      netPnlUsd: '19.16000000',
      transactionsCount: 1,
      tradesCount: 1,
    });
    expect(february.body.monthly).toEqual([
      expect.objectContaining({
        month: '2026-02',
        realizedPnlUsd: '19.16000000',
        feesUsd: '0.00000000',
        netPnlUsd: '19.16000000',
        transactionsCount: 1,
      }),
    ]);
    expect(february.body.operations).toEqual([
      expect.objectContaining({ subtype: 'sell', count: 1, feesUsd: '0.00000000' }),
    ]);

    await agent.get('/api/v1/reports?from=2026-03-01&to=2026-02-01').expect(400);

    const csv = await agent
      .get('/api/v1/export/transactions.csv?from=2026-02-01&to=2026-02-28')
      .expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('sell');
    expect(csv.text).not.toContain('buy');

    const exportAudit = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'export.generated'));
    expect(exportAudit).toHaveLength(1);
    expect(exportAudit[0]?.after).toMatchObject({
      dataset: 'transactions',
      format: 'csv',
      from: '2026-02-01',
      to: '2026-02-28',
    });
  }, 60_000);

  it('reports gross profit, loss and winning/losing trades per asset', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const allAssets = (await agent.get('/api/v1/assets').expect(200)).body.assets as Array<{
      id: string;
      symbol: string;
      chainCode: string;
    }>;
    const asset = (symbol: string) => {
      const found = allAssets.find((item) => item.chainCode === 'bsc' && item.symbol === symbol);
      expect(found).toBeDefined();
      return found as { id: string; symbol: string; chainCode: string };
    };
    const usdc = asset('USDC');
    const link = asset('LINK');
    const pop = asset('POP');
    const wallet = (
      (await agent.get('/api/v1/accounts').expect(200)).body.accounts as Array<{
        id: string;
        name: string;
      }>
    ).find((account) => account.name === 'Tangem BSC');
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc.id,
      amount: '1000',
      usdValue: '1000',
    });
    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link.id,
      amount: '10',
      quoteAssetId: usdc.id,
      quoteAmount: '100',
    });
    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link.id,
      amount: '10',
      proceedsAssetId: usdc.id,
      proceedsAmount: '120',
    });
    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: pop.id,
      amount: '1000',
      quoteAssetId: usdc.id,
      quoteAmount: '100',
    });
    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: pop.id,
      amount: '1000',
      proceedsAssetId: usdc.id,
      proceedsAmount: '70',
    });

    const reports = await agent.get('/api/v1/reports').expect(200);
    const byAsset = reports.body.byAsset as Array<{
      asset: { symbol: string };
      grossProfitUsd: string;
      grossLossUsd: string;
      profitFactor: string | null;
      winningTrades: number;
      losingTrades: number;
    }>;
    const linkStats = byAsset.find((row) => row.asset.symbol === 'LINK');
    const popStats = byAsset.find((row) => row.asset.symbol === 'POP');
    expect(linkStats).toMatchObject({
      grossProfitUsd: '20.00000000',
      grossLossUsd: '0.00000000',
      profitFactor: null,
      winningTrades: 1,
      losingTrades: 0,
    });
    expect(popStats).toMatchObject({
      grossProfitUsd: '0.00000000',
      grossLossUsd: '30.00000000',
      profitFactor: '0.0000',
      winningTrades: 0,
      losingTrades: 1,
    });

    const groups = await agent.get('/api/v1/trade-groups?limit=100').expect(200);
    const groupRows = groups.body.data as Array<{
      id: string;
      asset: { symbol: string };
      status: string;
    }>;
    const linkGroup = groupRows.find((group) => group.asset.symbol === 'LINK');
    const popGroup = groupRows.find((group) => group.asset.symbol === 'POP');
    if (!linkGroup || !popGroup) throw new Error('Expected closed groups');

    const ids = async (view: string) => {
      const rows = await agent.get(`/api/v1/trade-groups?view=${view}&limit=100`).expect(200);
      return (rows.body.data as Array<{ id: string }>).map((row) => row.id);
    };

    const profitableIds = await ids('profitable');
    expect(profitableIds).toContain(linkGroup.id);
    expect(profitableIds).not.toContain(popGroup.id);

    const losingIds = await ids('losing');
    expect(losingIds).toContain(popGroup.id);
    expect(losingIds).not.toContain(linkGroup.id);

    const closedIds = await ids('closed');
    expect(closedIds).toEqual(expect.arrayContaining([linkGroup.id, popGroup.id]));

    const activeIds = await ids('active');
    expect(activeIds).not.toContain(linkGroup.id);
    expect(activeIds).not.toContain(popGroup.id);
  }, 60_000);

  it('captures a daily portfolio snapshot and uses it in the equity curve', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');

    expect(usdc).toBeDefined();
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '100',
      usdValue: '100',
    });

    const summary = await agent.get('/api/v1/dashboard/summary').expect(200);
    expect(summary.body.cashUsd).toBe('100.00000000');
    expect(summary.body.cashByAsset).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ symbol: 'USDC', valueUsd: '100.00000000' }),
      ]),
    );

    const snapshot = await agent
      .post('/api/v1/dashboard/snapshot')
      .set('x-csrf-token', owner.csrf)
      .expect(201);
    expect(snapshot.body).toMatchObject({
      cashUsd: '100.00000000',
      positionsValueUsd: '0.00000000',
      equityUsd: '100.00000000',
    });
    expect(snapshot.body.snapshotDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const curve = await agent.get('/api/v1/dashboard/equity-curve').expect(200);
    expect(curve.body.valuation).toBe('daily-snapshots');
    expect(curve.body.points).toHaveLength(1);
    expect(curve.body.points[0]).toMatchObject({
      cashUsd: '100.00000000',
      positionsValueUsd: '0.00000000',
      equityUsd: '100.00000000',
    });

    const audits = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'accounting.portfolio_snapshot'));
    expect(audits.length).toBeGreaterThan(0);
  }, 30_000);

  it('consumes lots only from the selected trade group when selling', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');

    expect(usdc).toBeDefined();
    expect(link).toBeDefined();
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '1000',
      usdValue: '1000',
    });
    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '10',
      quoteAssetId: usdc?.id,
      quoteAmount: '100',
    });
    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '5',
      quoteAssetId: usdc?.id,
      quoteAmount: '75',
    });

    const groupsResponse = await agent.get(`/api/v1/trade-groups?assetId=${link?.id}`).expect(200);
    const groups = groupsResponse.body.data as Array<{
      id: string;
      status: string;
      remainingAmount: string;
      totalPnlUsd: string | null;
    }>;
    const target = groups.find((group) => group.remainingAmount.startsWith('5.'));
    const other = groups.find((group) => group.remainingAmount.startsWith('10.'));

    expect(target).toBeDefined();
    expect(other).toBeDefined();

    const sell = await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '5',
      proceedsAssetId: usdc?.id,
      proceedsAmount: '100',
      tradeGroupId: target?.id,
    });
    expect(sell.body.transaction.tradeGroupId).toBe(target?.id);

    const afterResponse = await agent.get(`/api/v1/trade-groups?assetId=${link?.id}`).expect(200);
    const after = afterResponse.body.data as Array<{
      id: string;
      status: string;
      remainingAmount: string;
      totalPnlUsd: string | null;
    }>;
    const targetAfter = after.find((group) => group.id === target?.id);
    const otherAfter = after.find((group) => group.id === other?.id);

    expect(targetAfter?.status).toBe('closed');
    expect(targetAfter?.remainingAmount).toBe('0.000000000000000000');
    expect(otherAfter?.status).toBe('open');
    expect(otherAfter?.remainingAmount).toBe('10.000000000000000000');

    const activeView = await agent
      .get(`/api/v1/trade-groups?assetId=${link?.id}&view=active`)
      .expect(200);
    const activeIds = (activeView.body.data as Array<{ id: string }>).map((group) => group.id);
    expect(activeIds).toContain(other?.id);
    expect(activeIds).not.toContain(target?.id);

    const closedView = await agent
      .get(`/api/v1/trade-groups?assetId=${link?.id}&view=closed`)
      .expect(200);
    const closedIds = (closedView.body.data as Array<{ id: string }>).map((group) => group.id);
    expect(closedIds).toContain(target?.id);
    expect(closedIds).not.toContain(other?.id);

    // Filtering must happen before LIMIT: the newest row is closed, but page=1 of the
    // active view must still contain the active group and report no extra page.
    await db
      .update(tradeGroups)
      .set({ openedAt: new Date() })
      .where(eq(tradeGroups.id, target?.id ?? ''));
    await db
      .update(tradeGroups)
      .set({ openedAt: new Date(Date.now() - 60_000) })
      .where(eq(tradeGroups.id, other?.id ?? ''));

    const activePage = await agent
      .get(`/api/v1/trade-groups?assetId=${link?.id}&view=active&limit=1`)
      .expect(200);
    expect((activePage.body.data as Array<{ id: string }>).map((group) => group.id)).toEqual([
      other?.id,
    ]);
    expect(activePage.body.page.hasMore).toBe(false);

    const closedPage = await agent
      .get(`/api/v1/trade-groups?assetId=${link?.id}&view=closed&limit=1`)
      .expect(200);
    expect((closedPage.body.data as Array<{ id: string }>).map((group) => group.id)).toEqual([
      target?.id,
    ]);
    expect(closedPage.body.page.hasMore).toBe(false);

    const lotRows = await db
      .select()
      .from(lots)
      .where(and(eq(lots.userId, owner.userId), eq(lots.assetId, link?.id ?? '')));
    expect(lotRows.find((lot) => lot.tradeGroupId === target?.id)?.remainingAmount).toBe(
      '0.000000000000000000',
    );
    expect(lotRows.find((lot) => lot.tradeGroupId === other?.id)?.remainingAmount).toBe(
      '10.000000000000000000',
    );
  }, 30_000);

  it('splits unrealized P&L by trade group when one token has winners and losers', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');
    expect(usdc).toBeDefined();
    expect(link).toBeDefined();
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '1000',
      usdValue: '1000',
    });
    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '5',
      quoteAssetId: usdc?.id,
      quoteAmount: '50',
    });
    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '5',
      quoteAssetId: usdc?.id,
      quoteAmount: '100',
    });
    await setPrice(agent, owner.csrf, link!.id, '15');

    const summary = await agent.get('/api/v1/dashboard/summary').expect(200);
    expect(summary.body.unrealizedPnlUsd).toBe('0.00000000');
    expect(summary.body.positiveUnrealizedUsd).toBe('25.00000000');
    expect(summary.body.negativeUnrealizedUsd).toBe('25.00000000');
  }, 30_000);

  it('automatically writes off a sub-cent remainder after a sale without a notification', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');
    expect(usdc).toBeDefined();
    expect(link).toBeDefined();
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '1000',
      usdValue: '1000',
    });
    const buy = await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '10',
      quoteAssetId: usdc?.id,
      quoteAmount: '100',
    });
    const groupId = buy.body.transaction.tradeGroupId as string;
    expect(groupId).toBeTruthy();

    const sellBody = {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '9.999',
      proceedsAssetId: usdc?.id,
      proceedsAmount: '99.99',
      tradeGroupId: groupId,
    };
    const firstSell = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .set('idempotency-key', 'auto-dust-sell-1')
      .send(sellBody)
      .expect(201);
    const replayedSell = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .set('idempotency-key', 'auto-dust-sell-1')
      .send(sellBody)
      .expect(201);
    expect(replayedSell.body.transaction.id).toBe(firstSell.body.transaction.id);

    const detail = await agent.get(`/api/v1/trade-groups/${groupId}`).expect(200);
    expect(detail.body.group).toMatchObject({
      status: 'closed',
      remainingAmount: '0.000000000000000000',
    });

    const writeoffTransactions = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.tradeGroupId, groupId), eq(transactions.subtype, 'adjustment')));
    expect(writeoffTransactions).toHaveLength(1);
    expect(writeoffTransactions[0]).toMatchObject({
      type: 'adjustment',
      subtype: 'adjustment',
      source: 'system',
    });
    expect(writeoffTransactions[0]?.notes).toContain('Автоматическое списание пыли');

    const dustNotifications = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, owner.userId),
          eq(notifications.title, 'Сделка закрыта: LINK'),
        ),
      );
    expect(dustNotifications).toHaveLength(0);

    const [lot] = await db.select().from(lots).where(eq(lots.tradeGroupId, groupId));
    expect(lot?.remainingAmount).toBe('0.000000000000000000');
    expect(lot?.remainingCostBasisUsd).toBe('0.00000000');
  }, 30_000);

  it('automatically writes off dust after a swap close without a notification', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');
    expect(usdc).toBeDefined();
    expect(link).toBeDefined();
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '1000',
      usdValue: '1000',
    });
    const buy = await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '10',
      quoteAssetId: usdc?.id,
      quoteAmount: '100',
    });
    const groupId = buy.body.transaction.tradeGroupId as string;

    await create(agent, owner.csrf, {
      type: 'swap',
      accountId: wallet?.id,
      assetInId: link?.id,
      amountIn: '9.999',
      assetOutId: usdc?.id,
      amountOut: '99.99',
      usdValueIn: '99.99',
      usdValueOut: '99.99',
      closeGroupIds: [groupId],
    });

    const detail = await agent.get(`/api/v1/trade-groups/${groupId}`).expect(200);
    expect(detail.body.group).toMatchObject({
      status: 'closed',
      remainingAmount: '0.000000000000000000',
    });
    const writeoffTransactions = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.tradeGroupId, groupId), eq(transactions.subtype, 'adjustment')));
    expect(writeoffTransactions).toHaveLength(1);
    expect(writeoffTransactions[0]?.notes).toContain('Автоматическое списание пыли');
  }, 30_000);

  it('does not auto write off dust when its market value exceeds the threshold', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');
    expect(usdc).toBeDefined();
    expect(link).toBeDefined();
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '1000',
      usdValue: '1000',
    });
    const buy = await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '10',
      quoteAssetId: usdc?.id,
      quoteAmount: '100',
    });
    const groupId = buy.body.transaction.tradeGroupId as string;
    await setPrice(agent, owner.csrf, link!.id, '200');
    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '9.999',
      proceedsAssetId: usdc?.id,
      proceedsAmount: '99.99',
      tradeGroupId: groupId,
    });

    const detail = await agent.get(`/api/v1/trade-groups/${groupId}`).expect(200);
    expect(detail.body.group).toMatchObject({
      status: 'partial',
      remainingAmount: '0.001000000000000000',
    });
    const adjustments = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.tradeGroupId, groupId), eq(transactions.subtype, 'adjustment')));
    expect(adjustments).toHaveLength(0);
  }, 30_000);

  it('rejects a dust write-off when the remainder is above the threshold', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');
    expect(usdc).toBeDefined();
    expect(link).toBeDefined();
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '1000',
      usdValue: '1000',
    });
    const buy = await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '2',
      quoteAssetId: usdc?.id,
      quoteAmount: '20',
    });
    const groupId = buy.body.transaction.tradeGroupId as string;
    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '1',
      proceedsAssetId: usdc?.id,
      proceedsAmount: '10',
      tradeGroupId: groupId,
    });

    const rejected = await agent
      .post(`/api/v1/trade-groups/${groupId}/write-off-dust`)
      .set('x-csrf-token', owner.csrf)
      .expect(400);
    expect(rejected.body.error.code).toBe('TRADE_GROUP_DUST_TOO_LARGE');

    const after = await agent.get(`/api/v1/trade-groups/${groupId}`).expect(200);
    expect(after.body.group.status).toBe('partial');
  }, 30_000);

  it('uses the received swap value for a partial close P&L', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');
    expect(usdc).toBeDefined();
    expect(link).toBeDefined();
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '1000',
      usdValue: '1000',
    });
    const buy = await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '10',
      quoteAssetId: usdc?.id,
      quoteAmount: '10',
    });
    const groupId = buy.body.transaction.tradeGroupId as string;

    await create(agent, owner.csrf, {
      type: 'swap',
      accountId: wallet?.id,
      assetInId: link?.id,
      amountIn: '5',
      assetOutId: usdc?.id,
      amountOut: '4',
      usdValueIn: '5',
      usdValueOut: '4',
      closeGroupIds: [groupId],
    });

    const detail = await agent.get(`/api/v1/trade-groups/${groupId}`).expect(200);
    expect(detail.body.group).toMatchObject({
      status: 'partial',
      buyUsd: '10.00000000',
      sellUsd: '4.00000000',
      realizedPnlUsd: '-1.00000000',
      remainingCostBasisUsd: '5.00000000',
    });
  }, 30_000);

  it('closes several trade groups with one swap in FIFO order', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');
    expect(usdc).toBeDefined();
    expect(link).toBeDefined();
    expect(wallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '1000',
      usdValue: '1000',
    });
    const first = await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '10',
      quoteAssetId: usdc?.id,
      quoteAmount: '10',
    });
    const second = await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '5',
      quoteAssetId: usdc?.id,
      quoteAmount: '10',
    });
    const firstGroupId = first.body.transaction.tradeGroupId as string;
    const secondGroupId = second.body.transaction.tradeGroupId as string;

    await create(agent, owner.csrf, {
      type: 'swap',
      accountId: wallet?.id,
      assetInId: link?.id,
      amountIn: '15',
      assetOutId: usdc?.id,
      amountOut: '12',
      usdValueIn: '15',
      usdValueOut: '12',
      closeGroupIds: [firstGroupId, secondGroupId],
    });

    const firstDetail = await agent.get(`/api/v1/trade-groups/${firstGroupId}`).expect(200);
    const secondDetail = await agent.get(`/api/v1/trade-groups/${secondGroupId}`).expect(200);
    expect(firstDetail.body.group).toMatchObject({
      status: 'closed',
      sellUsd: '8.00000000',
      realizedPnlUsd: '-2.00000000',
    });
    expect(secondDetail.body.group).toMatchObject({
      status: 'closed',
      sellUsd: '4.00000000',
      realizedPnlUsd: '-6.00000000',
    });
  }, 30_000);

  it('rejects a transaction that would make a wallet balance negative', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '10',
      usdValue: '10',
    });
    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link?.id })
      .expect(201);

    const response = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: wallet?.id,
        assetId: link?.id,
        amount: '1',
        quoteAssetId: usdc?.id,
        quoteAmount: '100',
      })
      .expect(400);

    expect(response.body.error.code).toBe('NEGATIVE_BALANCE');

    const [userCount] = await db.select({ count: sql<number>`count(*)::int` }).from(users);
    const [transactionCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(transactions);
    expect(userCount?.count).toBe(1);
    expect(transactionCount?.count).toBe(1);
  }, 30_000);

  it('serializes concurrent cash spends so cash cannot go negative', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '100',
      usdValue: '100',
    });
    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link?.id })
      .expect(201);

    const body = {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '8',
      quoteAssetId: usdc?.id,
      quoteAmount: '80',
    };

    const [first, second] = await Promise.all([
      agent.post('/api/v1/transactions').set('x-csrf-token', owner.csrf).send(body),
      agent.post('/api/v1/transactions').set('x-csrf-token', owner.csrf).send(body),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 400]);

    const failed = first.status === 400 ? first : second;
    expect(failed.body.error.code).toBe('NEGATIVE_BALANCE');

    const summary = await agent.get('/api/v1/dashboard/summary').expect(200);
    expect(summary.body.cashUsd).toBe('20.00000000');

    const [transactionCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(transactions);
    expect(transactionCount?.count).toBe(2);
  }, 60_000);

  it('reconciles withdrawals, adjustments and non-capitalized fees', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const bnb = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'BNB');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const accountRows = await getAccounts(agent);
    const wallet = accountRows.find((account) => account.name === 'Tangem BSC');
    expect(wallet).toBeDefined();

    const [secondWallet] = await db
      .insert(accounts)
      .values({
        userId: owner.userId,
        name: 'Test BSC 2',
        type: 'wallet',
        chainId: link?.chainId,
        isSystem: false,
      })
      .returning();
    expect(secondWallet).toBeDefined();

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '100',
      usdValue: '100',
    });
    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: bnb?.id,
      amount: '1',
      usdValue: '600',
    });

    await setPrice(agent, owner.csrf, link!.id, '10');
    await setPrice(agent, owner.csrf, bnb!.id, '600');

    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '10',
      quoteAssetId: usdc?.id,
      quoteAmount: '50',
    });

    await create(agent, owner.csrf, {
      type: 'withdrawal',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '5',
      usdValue: '50',
    });

    const adjustment = await create(agent, owner.csrf, {
      type: 'adjustment',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '1',
      usdValue: '10',
      reason: 'test adjustment reason',
    });
    expect(adjustment.body.transaction.notes).toBe('test adjustment reason');

    await create(agent, owner.csrf, {
      type: 'transfer',
      fromAccountId: wallet?.id,
      toAccountId: secondWallet?.id,
      assetId: link?.id,
      amount: '1',
      usdValue: '10',
      feeAssetId: bnb?.id,
      feeAmount: '0.001',
      feeUsdValue: '0.6',
    });

    await create(agent, owner.csrf, {
      type: 'swap',
      accountId: wallet?.id,
      assetInId: link?.id,
      amountIn: '1',
      assetOutId: usdc?.id,
      amountOut: '10',
      usdValueIn: '10',
      usdValueOut: '10',
      feeAssetId: bnb?.id,
      feeAmount: '0.001',
      feeUsdValue: '0.6',
    });

    const summary = await agent.get('/api/v1/dashboard/summary').expect(200);
    const equity = new Decimal(summary.body.equityUsd);
    const netDeposits = new Decimal(summary.body.netDepositsUsd);
    const totalPnl = new Decimal(summary.body.totalPnlUsd);

    expect(summary.body.adjustmentsUsd).toBe('10.00000000');
    expect(summary.body.feesUsd).toBe('1.20000000');
    expect(equity.minus(netDeposits).toFixed(8)).toBe(totalPnl.toFixed(8));

    const groups = await db
      .select()
      .from(tradeGroups)
      .where(eq(tradeGroups.assetId, link?.id ?? ''));
    expect(groups.some((group) => group.status === 'partial')).toBe(true);

    const audits = await db.select().from(auditLog);
    expect(
      audits.some(
        (row) =>
          row.action === 'accounting.transaction_created' &&
          row.entityId === adjustment.body.transaction.id &&
          (row.after as { reason?: string } | null)?.reason === 'test adjustment reason',
      ),
    ).toBe(true);
  }, 60_000);

  it('validates asset decimals, chain consistency and idempotency', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const assets = await getAssets(agent);
    const ethUsdc = assets.find(
      (asset) => asset.chainCode === 'ethereum' && asset.symbol === 'USDC',
    );
    const bscLink = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const bscUsdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const bscBnb = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'BNB');
    const accounts = await getAccounts(agent);
    const bscWallet = accounts.find((account) => account.name === 'Tangem BSC');
    const ethWallet = accounts.find((account) => account.name === 'Tangem Ethereum');

    const decimalError = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'deposit',
        accountId: ethWallet?.id,
        assetId: ethUsdc?.id,
        amount: '1.123456789',
        usdValue: '1.13',
      })
      .expect(400);
    expect(decimalError.body.error.code).toBe('VALIDATION_ERROR');

    const chainError = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'transfer',
        fromAccountId: bscWallet?.id,
        toAccountId: ethWallet?.id,
        assetId: bscLink?.id,
        amount: '1',
        usdValue: '10',
      })
      .expect(400);
    expect(chainError.body.error.code).toBe('VALIDATION_ERROR');

    const zeroUsdError = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'income',
        accountId: bscWallet?.id,
        assetId: bscLink?.id,
        amount: '1',
        usdValue: '0',
      })
      .expect(400);
    expect(zeroUsdError.body.error.code).toBe('VALIDATION_ERROR');

    const cashMismatch = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'deposit',
        accountId: bscWallet?.id,
        assetId: bscUsdc?.id,
        amount: '100',
        usdValue: '90',
      })
      .expect(400);
    expect(cashMismatch.body.error.code).toBe('VALIDATION_ERROR');

    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: bscLink?.id })
      .expect(201);

    const zeroFee = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: bscWallet?.id,
        assetId: bscLink?.id,
        amount: '1',
        quoteAssetId: bscUsdc?.id,
        quoteAmount: '10',
        feeAssetId: bscBnb?.id,
        feeAmount: '0.001',
        feeUsdValue: '0',
      })
      .expect(400);
    expect(zeroFee.body.error.code).toBe('VALIDATION_ERROR');

    const cashFeeMismatch = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: bscWallet?.id,
        assetId: bscLink?.id,
        amount: '1',
        quoteAssetId: bscUsdc?.id,
        quoteAmount: '10',
        feeAssetId: bscUsdc?.id,
        feeAmount: '1',
        feeUsdValue: '0.5',
      })
      .expect(400);
    expect(cashFeeMismatch.body.error.code).toBe('VALIDATION_ERROR');

    const sameTransfer = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'transfer',
        fromAccountId: bscWallet?.id,
        toAccountId: bscWallet?.id,
        assetId: bscLink?.id,
        amount: '1',
        usdValue: '10',
      })
      .expect(400);
    expect(sameTransfer.body.error.code).toBe('VALIDATION_ERROR');

    const sameSwap = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'swap',
        accountId: bscWallet?.id,
        assetInId: bscLink?.id,
        amountIn: '1',
        assetOutId: bscLink?.id,
        amountOut: '1',
        usdValueIn: '10',
        usdValueOut: '10',
      })
      .expect(400);
    expect(sameSwap.body.error.code).toBe('VALIDATION_ERROR');

    const priceTooLarge = await agent
      .post(`/api/v1/prices/${bscLink?.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ priceUsd: '10000000000000000' })
      .expect(400);
    expect(priceTooLarge.body.error.code).toBe('VALIDATION_ERROR');

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: bscWallet?.id,
      assetId: bscUsdc?.id,
      amount: '100',
      usdValue: '100',
    });

    const highPrecision = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: bscWallet?.id,
        assetId: bscLink?.id,
        amount: '1',
        quoteAssetId: bscUsdc?.id,
        quoteAmount: '40.123456789012345678',
      })
      .expect(201);
    expect(highPrecision.body.transaction.postings.length).toBeGreaterThan(0);

    const idempotencyKey = `accounting-e2e-${Date.now()}`;
    const purchaseBody = {
      type: 'buy',
      accountId: bscWallet?.id,
      assetId: bscLink?.id,
      amount: '1',
      quoteAssetId: bscUsdc?.id,
      quoteAmount: '10',
    };

    const first = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .set('idempotency-key', idempotencyKey)
      .send(purchaseBody)
      .expect(201);
    const second = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .set('idempotency-key', idempotencyKey)
      .send(purchaseBody)
      .expect(201);

    expect(second.body.transaction.id).toBe(first.body.transaction.id);

    const [transactionCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(transactions);
    expect(transactionCount?.count).toBe(3);
  }, 60_000);

  it('enforces server-side buy and sell policy', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const assets = await getAssets(agent);
    const usdt = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDT');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const based = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'BASED');
    const accounts = await getAccounts(agent);
    const wallet = accounts.find((account) => account.name === 'Tangem BSC');
    const ethWallet = accounts.find((account) => account.name === 'Tangem Ethereum');

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdt?.id,
      amount: '1000',
      usdValue: '1000',
    });

    const noEntryBuy = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: wallet?.id,
        assetId: link?.id,
        amount: '1',
        quoteAssetId: usdt?.id,
        quoteAmount: '10',
      })
      .expect(403);
    expect(noEntryBuy.body.error.code).toBe('TRADE_ASSET_NOT_ALLOWED');

    const secondGroup = await agent
      .post('/api/v1/watchlist/groups')
      .set('x-csrf-token', owner.csrf)
      .send({ name: 'Наблюдение' })
      .expect(201);
    const watchlistEntry = await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link?.id, groupId: secondGroup.body.id })
      .expect(201);

    const blockedBuy = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: wallet?.id,
        assetId: link?.id,
        amount: '10',
        quoteAssetId: usdt?.id,
        quoteAmount: '100',
      })
      .expect(403);
    expect(blockedBuy.body.error.code).toBe('TRADE_ASSET_NOT_ALLOWED');

    await agent
      .patch(`/api/v1/watchlist/${watchlistEntry.body.id}`)
      .set('x-csrf-token', owner.csrf)
      .send({ groupId: null })
      .expect(200);

    const buy = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .set('x-intent-id', 'intent-policy-test')
      .set('x-trade-source', 'main-list')
      .send({
        type: 'buy',
        accountId: wallet?.id,
        assetId: link?.id,
        amount: '10',
        quoteAssetId: usdt?.id,
        quoteAmount: '100',
      })
      .expect(201);
    const groupId = buy.body.transaction.tradeGroupId as string;

    const intentAudit = await agent
      .get('/api/v1/audit-log?action=accounting.transaction_created&limit=5')
      .expect(200);
    const intentEntry = (
      intentAudit.body.data as Array<{
        entityId: string;
        after: Record<string, unknown>;
      }>
    ).find((entry) => entry.entityId === buy.body.transaction.id);
    expect(intentEntry?.after).toMatchObject({
      intentId: 'intent-policy-test',
      channel: 'manual',
      kind: 'buy',
      tradeSource: 'main-list',
    });

    const chainMismatch = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'buy',
        accountId: ethWallet?.id,
        assetId: link?.id,
        amount: '1',
        quoteAssetId: usdt?.id,
        quoteAmount: '10',
      })
      .expect(400);
    expect(chainMismatch.body.error.code).toBe('TRADE_ACCOUNT_CHAIN_MISMATCH');

    const groupAssetMismatch = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'sell',
        accountId: wallet?.id,
        assetId: based?.id,
        amount: '1',
        proceedsAssetId: usdt?.id,
        proceedsAmount: '10',
        tradeGroupId: groupId,
      })
      .expect(400);
    expect(groupAssetMismatch.body.error.code).toBe('TRADE_GROUP_ASSET_MISMATCH');

    // The users table is a singleton, so a foreign user cannot be seeded through
    // the API. Call the policy directly with another user id to prove the
    // ownership filter treats a foreign group exactly like an unknown one.
    const policy = app.get(TradePolicyService);
    const foreignGroup = await policy
      .assertSellableGroup(
        '22222222-2222-4222-8222-222222222222',
        groupId,
        link?.id ?? '',
        new Decimal(1),
      )
      .catch((error: unknown) => error);
    expect(foreignGroup).toBeInstanceOf(Error);
    expect((foreignGroup as { getResponse?: () => unknown }).getResponse?.()).toMatchObject({
      code: 'TRADE_GROUP_NOT_FOUND',
    });

    const oversell = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'sell',
        accountId: wallet?.id,
        assetId: link?.id,
        amount: '11',
        proceedsAssetId: usdt?.id,
        proceedsAmount: '110',
        tradeGroupId: groupId,
      })
      .expect(400);
    expect(oversell.body.error.code).toBe('TRADE_AMOUNT_EXCEEDS_REMAINING');

    const noGroup = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'sell',
        accountId: wallet?.id,
        assetId: link?.id,
        amount: '1',
        proceedsAssetId: usdt?.id,
        proceedsAmount: '10',
      })
      .expect(400);
    expect(noGroup.body.error.code).toBe('TRADE_GROUP_REQUIRED');

    const unknownGroup = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'sell',
        accountId: wallet?.id,
        assetId: link?.id,
        amount: '1',
        proceedsAssetId: usdt?.id,
        proceedsAmount: '10',
        tradeGroupId: '11111111-1111-4111-8111-111111111111',
      })
      .expect(404);
    expect(unknownGroup.body.error.code).toBe('TRADE_GROUP_NOT_FOUND');

    await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'sell',
        accountId: wallet?.id,
        assetId: link?.id,
        amount: '10',
        proceedsAssetId: usdt?.id,
        proceedsAmount: '100',
        tradeGroupId: groupId,
      })
      .expect(201);

    const closed = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .send({
        type: 'sell',
        accountId: wallet?.id,
        assetId: link?.id,
        amount: '1',
        proceedsAssetId: usdt?.id,
        proceedsAmount: '10',
        tradeGroupId: groupId,
      })
      .expect(400);
    expect(closed.body.error.code).toBe('TRADE_GROUP_CLOSED');
  }, 60_000);

  it('serves consolidated token summaries over HTTP', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const assets = await getAssets(agent);
    const usdt = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDT');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdt?.id,
      amount: '1000',
      usdValue: '1000',
    });
    await setPrice(agent, owner.csrf, link!.id, '10');

    const firstBuy = await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '10',
      quoteAssetId: usdt?.id,
      quoteAmount: '100',
    });
    const firstGroupId = firstBuy.body.transaction.tradeGroupId as string;

    await setPrice(agent, owner.csrf, link!.id, '12');
    const secondBuy = await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '5',
      quoteAssetId: usdt?.id,
      quoteAmount: '60',
    });
    const secondGroupId = secondBuy.body.transaction.tradeGroupId as string;

    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '4',
      proceedsAssetId: usdt?.id,
      proceedsAmount: '48',
      tradeGroupId: firstGroupId,
    });
    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '5',
      proceedsAssetId: usdt?.id,
      proceedsAmount: '60',
      tradeGroupId: secondGroupId,
    });

    await setPrice(agent, owner.csrf, link!.id, '15');

    await request(app.getHttpServer()).get('/api/v1/portfolio/token-summaries').expect(401);

    const response = await agent.get('/api/v1/portfolio/token-summaries').expect(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({
      asset: expect.objectContaining({ symbol: 'LINK' }),
      investedUsd: '60.00000000',
      currentValueUsd: '90.00000000',
      priceUsd: '15.00000000',
      change24hPct: null,
      realizedPnlUsd: '8.00000000',
      unrealizedPnlUsd: '30.00000000',
      positiveUnrealizedUsd: '30.00000000',
      negativeUnrealizedUsd: '0.00000000',
      totalPnlUsd: '38.00000000',
      turnoverUsd: '148.00000000',
      breakEvenPriceUsd: '10.000000000000000000',
      openOrdersCount: 1,
      ordersCount: 1,
      remainingAmount: '6.000000000000000000',
    });
    expect(response.body.hidden).toEqual([]);

    const hidden = await agent
      .patch('/api/v1/trade-groups/visibility')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link?.id, hidden: true })
      .expect(200);
    expect(hidden.body).toMatchObject({
      assetId: link?.id,
      hidden: true,
    });
    expect(hidden.body.groupIds).toHaveLength(1);

    const afterHide = await agent.get('/api/v1/portfolio/token-summaries').expect(200);
    expect(afterHide.body.data).toEqual([]);
    expect(afterHide.body.hidden).toHaveLength(1);
    expect(afterHide.body.hidden[0]).toMatchObject({
      asset: expect.objectContaining({ symbol: 'LINK' }),
      investedUsd: '60.00000000',
      currentValueUsd: '90.00000000',
      openOrdersCount: 1,
    });

    const returned = await agent
      .patch('/api/v1/trade-groups/visibility')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link?.id, hidden: false })
      .expect(200);
    expect(returned.body.hidden).toBe(false);
    const afterReturn = await agent.get('/api/v1/portfolio/token-summaries').expect(200);
    expect(afterReturn.body.data).toHaveLength(1);
    expect(afterReturn.body.hidden).toEqual([]);

    const audit = await agent
      .get('/api/v1/audit-log?action=accounting.trade_group_visibility_updated')
      .expect(200);
    expect(audit.body.data.length).toBeGreaterThanOrEqual(2);
    expect(audit.body.data[0].after).toMatchObject({ assetId: link?.id, hidden: false });

    await agent
      .patch('/api/v1/trade-groups/visibility')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: '00000000-0000-4000-8000-000000000000', hidden: true })
      .expect(404);
    await agent
      .patch('/api/v1/trade-groups/visibility')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link?.id })
      .expect(400);
  }, 60_000);

  it('deduplicates a concurrent manual buy and keeps the first write', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const assets = await getAssets(agent);
    const usdt = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDT');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdt?.id,
      amount: '1000',
      usdValue: '1000',
    });
    await agent
      .post('/api/v1/watchlist')
      .set('x-csrf-token', owner.csrf)
      .send({ assetId: link?.id })
      .expect(201);

    const idempotencyKey = `manual-double-${Date.now()}`;
    const purchase = {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '2',
      quoteAssetId: usdt?.id,
      quoteAmount: '20',
    };

    const [first, second] = await Promise.all([
      agent
        .post('/api/v1/transactions')
        .set('x-csrf-token', owner.csrf)
        .set('idempotency-key', idempotencyKey)
        .send(purchase),
      agent
        .post('/api/v1/transactions')
        .set('x-csrf-token', owner.csrf)
        .set('idempotency-key', idempotencyKey)
        .send(purchase),
    ]);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.transaction.id).toBe(first.body.transaction.id);

    const [written] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, owner.userId),
          eq(transactions.source, 'manual'),
          eq(transactions.sourceId, idempotencyKey),
        ),
      );
    expect(written?.count).toBe(1);

    const [audited] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, 'accounting.transaction_created'),
          eq(auditLog.entityId, first.body.transaction.id as string),
        ),
      );
    expect(audited?.count).toBe(1);

    const replay = await agent
      .post('/api/v1/transactions')
      .set('x-csrf-token', owner.csrf)
      .set('idempotency-key', idempotencyKey)
      .send({ ...purchase, amount: '3', quoteAmount: '30' })
      .expect(201);
    expect(replay.body.transaction.id).toBe(first.body.transaction.id);

    const positions = await agent.get('/api/v1/positions').expect(200);
    const position = (
      positions.body.positions as Array<{ asset: { id: string }; amount: string }>
    ).find((item) => item.asset.id === link?.id);
    expect(position?.amount).toBe('2.000000000000000000');
  }, 60_000);

  it('keeps lots equal to balances across generated buy/sell sequences', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);

    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');

    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '1000',
      usdValue: '1000',
    });
    await setPrice(agent, owner.csrf, link!.id, '10');

    const sequences = fc.sample(
      fc.array(fc.integer({ min: 1, max: 5 }), { minLength: 1, maxLength: 3 }),
      { numRuns: 3 },
    );

    for (const sequence of sequences) {
      for (const amount of sequence) {
        await create(agent, owner.csrf, {
          type: 'buy',
          accountId: wallet?.id,
          assetId: link?.id,
          amount: String(amount * 2),
          quoteAssetId: usdc?.id,
          quoteAmount: String(amount * 20),
        });
        await create(agent, owner.csrf, {
          type: 'sell',
          accountId: wallet?.id,
          assetId: link?.id,
          amount: String(amount),
          proceedsAssetId: usdc?.id,
          proceedsAmount: String(amount * 10),
        });
      }
    }

    const [lotTotal] = await db
      .select({ total: sql<string>`coalesce(sum(${lots.remainingAmount}), 0)::text` })
      .from(lots)
      .where(and(eq(lots.userId, owner.userId), eq(lots.assetId, link?.id ?? '')));
    const [balanceTotal] = await db
      .select({ total: sql<string>`coalesce(sum(${postings.amount}), 0)::text` })
      .from(postings)
      .innerJoin(accounts, eq(postings.accountId, accounts.id))
      .where(
        and(
          eq(accounts.userId, owner.userId),
          eq(accounts.type, 'wallet'),
          eq(postings.assetId, link?.id ?? ''),
        ),
      );

    expect(new Decimal(lotTotal?.total ?? '0').toFixed(18)).toBe(
      new Decimal(balanceTotal?.total ?? '0').toFixed(18),
    );

    const summary = await agent.get('/api/v1/dashboard/summary').expect(200);
    const equity = new Decimal(summary.body.equityUsd);
    const netDeposits = new Decimal(summary.body.netDepositsUsd);
    const totalPnl = new Decimal(summary.body.totalPnlUsd);
    expect(equity.minus(netDeposits).toFixed(8)).toBe(totalPnl.toFixed(8));
  }, 60_000);

  it('builds crypto statistics for presets, comparison, series and records', async () => {
    const agent = request.agent(app.getHttpServer());
    const owner = await setupOwner(agent);
    const assets = await getAssets(agent);
    const usdc = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'USDC');
    const link = assets.find((asset) => asset.chainCode === 'bsc' && asset.symbol === 'LINK');
    const wallet = (await getAccounts(agent)).find((account) => account.name === 'Tangem BSC');
    expect(usdc).toBeDefined();
    expect(link).toBeDefined();
    expect(wallet).toBeDefined();

    const emptyDay = await agent.get('/api/v1/reports/statistics?preset=day').expect(200);
    expect(emptyDay.body.summary).toMatchObject({
      realizedPnlUsd: '0.00000000',
      netPnlUsd: '0.00000000',
      tradesCount: 0,
      transactionsCount: 0,
    });
    expect(emptyDay.body.byAsset).toEqual([]);
    expect(emptyDay.body.series.buckets.length).toBeGreaterThan(0);
    expect(
      emptyDay.body.series.buckets.every(
        (bucket: { tradesCount: number; realizedPnlUsd: string }) =>
          bucket.tradesCount === 0 && bucket.realizedPnlUsd === '0.00000000',
      ),
    ).toBe(true);
    const emptyAll = await agent.get('/api/v1/reports/statistics?preset=all').expect(200);
    expect(emptyAll.body.period.from).toBeNull();
    expect(emptyAll.body.comparison).toBeNull();
    expect(emptyAll.body.series.buckets).toEqual([]);
    expect(emptyAll.body.byAsset).toEqual([]);

    const shift = (value: string, days: number) => {
      const date = new Date(`${value}T00:00:00.000Z`);
      date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    };
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Minsk',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const yesterday = shift(today, -1);
    const yesterdayAt = new Date(`${yesterday}T12:00:00.000+03:00`).toISOString();
    const todayAt = new Date(`${today}T12:00:00.000+03:00`).toISOString();

    async function openGroups() {
      const response = await agent
        .get(`/api/v1/trade-groups?assetId=${link?.id}&limit=100`)
        .expect(200);
      return response.body.data as Array<{
        id: string;
        status: string;
        remainingAmount: string;
      }>;
    }

    // Previous day: +5 LINK for 100 USDC, sell 2 LINK for 30 USDC -> realized -10.
    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '500',
      usdValue: '500',
      occurredAt: yesterdayAt,
    });
    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '5',
      quoteAssetId: usdc?.id,
      quoteAmount: '100',
      occurredAt: yesterdayAt,
    });
    const yesterdayGroup = (await openGroups()).find(
      (group) => group.status !== 'closed' && Number(group.remainingAmount) > 0,
    );
    expect(yesterdayGroup).toBeDefined();
    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link?.id,
      tradeGroupId: yesterdayGroup?.id,
      amount: '2',
      proceedsAssetId: usdc?.id,
      proceedsAmount: '30',
      occurredAt: yesterdayAt,
    });

    // Today: +10 LINK for 150 USDC, sell 4 LINK for 80 USDC -> realized +20.
    await create(agent, owner.csrf, {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdc?.id,
      amount: '1000',
      usdValue: '1000',
      occurredAt: todayAt,
    });
    await create(agent, owner.csrf, {
      type: 'buy',
      accountId: wallet?.id,
      assetId: link?.id,
      amount: '10',
      quoteAssetId: usdc?.id,
      quoteAmount: '150',
      occurredAt: todayAt,
    });
    const todayGroup = (await openGroups()).find(
      (group) =>
        group.id !== yesterdayGroup?.id &&
        group.status !== 'closed' &&
        Number(group.remainingAmount) > 0,
    );
    expect(todayGroup).toBeDefined();
    await create(agent, owner.csrf, {
      type: 'sell',
      accountId: wallet?.id,
      assetId: link?.id,
      tradeGroupId: todayGroup?.id,
      amount: '4',
      proceedsAssetId: usdc?.id,
      proceedsAmount: '80',
      occurredAt: todayAt,
    });

    const day = await agent.get('/api/v1/reports/statistics?preset=day').expect(200);
    expect(day.body.preset).toBe('day');
    expect(day.body.period).toMatchObject({ from: today, to: today, timezone: 'Europe/Minsk' });
    expect(day.body.comparisonPeriod).toEqual({ from: yesterday, to: yesterday });
    expect(day.body.summary).toMatchObject({
      realizedPnlUsd: '20.00000000',
      netPnlUsd: '20.00000000',
      volumeUsd: '80.00000000',
      tradesCount: 1,
      winningTrades: 1,
      losingTrades: 0,
      winRatePct: '100.00',
      activeDays: 1,
      depositsUsd: '1000.00000000',
      averageWinUsd: '20.00000000',
      averageLossUsd: null,
      expectancyUsd: '20.00000000',
      averageHoldingDays: '0.00',
    });
    expect(day.body.summary.bestTrade).toMatchObject({
      tradeGroupId: todayGroup?.id,
      symbol: 'LINK',
      realizedPnlUsd: '20.00000000',
      returnPct: '33.33',
    });
    expect(day.body.summary.worstTrade).toMatchObject({
      tradeGroupId: todayGroup?.id,
      symbol: 'LINK',
      realizedPnlUsd: '20.00000000',
      returnPct: '33.33',
    });
    expect(day.body.comparison).toEqual({
      periodFrom: yesterday,
      periodTo: yesterday,
      realizedPnlDeltaUsd: '30.00000000',
      netPnlDeltaUsd: '30.00000000',
      volumeDeltaUsd: '50.00000000',
      tradesDelta: 0,
      winRateDeltaPp: '100.00',
      profitFactorDelta: null,
    });
    expect(day.body.byAsset).toEqual([
      expect.objectContaining({
        asset: expect.objectContaining({ symbol: 'LINK' }),
        realizedPnlUsd: '20.00000000',
        sharePct: '100.00',
        winRatePct: '100.00',
      }),
    ]);
    expect(day.body.series.buckets.length).toBeGreaterThan(0);
    expect(day.body.series.buckets.length).toBeLessThanOrEqual(6);
    expect(
      day.body.series.buckets.reduce(
        (sum: number, bucket: { realizedPnlUsd: string }) => sum + Number(bucket.realizedPnlUsd),
        0,
      ),
    ).toBeCloseTo(20, 6);
    expect(day.body.series.buckets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          realizedPnlUsd: '20.00000000',
          depositsUsd: '1000.00000000',
          tradesCount: 1,
        }),
      ]),
    );
    expect(day.body.series.equity.length).toBeGreaterThan(0);
    expect(day.body.series.equity[day.body.series.equity.length - 1]).toEqual(
      expect.objectContaining({
        label: expect.any(String),
        equityUsd: expect.any(String),
      }),
    );
    expect(day.body.summary.capitalEndUsd).toBeTruthy();
    expect(day.body.summary.maxDrawdownPct).not.toBeNull();

    const week = await agent.get('/api/v1/reports/statistics?preset=week').expect(200);
    expect(week.body.period).toMatchObject({ from: shift(today, -6), to: today });
    expect(week.body.comparisonPeriod).toEqual({
      from: shift(today, -13),
      to: shift(today, -7),
    });
    expect(week.body.summary).toMatchObject({
      realizedPnlUsd: '10.00000000',
      netPnlUsd: '10.00000000',
      grossProfitUsd: '20.00000000',
      grossLossUsd: '10.00000000',
      profitFactor: '2.0000',
      volumeUsd: '110.00000000',
      tradesCount: 2,
      winningTrades: 1,
      losingTrades: 1,
      winRatePct: '50.00',
      activeDays: 2,
      averageWinUsd: '20.00000000',
      averageLossUsd: '10.00000000',
      expectancyUsd: '5.00000000',
      averageHoldingDays: '0.00',
    });
    expect(week.body.comparison).toMatchObject({
      periodFrom: shift(today, -13),
      periodTo: shift(today, -7),
      realizedPnlDeltaUsd: '10.00000000',
      netPnlDeltaUsd: '10.00000000',
      volumeDeltaUsd: '110.00000000',
      tradesDelta: 2,
      winRateDeltaPp: null,
      profitFactorDelta: null,
    });
    expect(week.body.series.buckets).toHaveLength(7);
    const weekByKey = new Map<string, { realizedPnlUsd: string; tradesCount: number }>(
      week.body.series.buckets.map(
        (bucket: { key: string; realizedPnlUsd: string; tradesCount: number }) => [
          bucket.key,
          bucket,
        ],
      ),
    );
    expect(weekByKey.get(today)).toMatchObject({
      realizedPnlUsd: '20.00000000',
      tradesCount: 1,
    });
    expect(weekByKey.get(yesterday)).toMatchObject({
      realizedPnlUsd: '-10.00000000',
      tradesCount: 1,
    });
    expect(
      week.body.series.buckets.reduce(
        (sum: number, bucket: { tradesCount: number }) => sum + bucket.tradesCount,
        0,
      ),
    ).toBe(week.body.summary.tradesCount);

    const month = await agent.get('/api/v1/reports/statistics?preset=month').expect(200);
    expect(month.body.period).toMatchObject({ from: shift(today, -29), to: today });
    expect(month.body.series.buckets).toHaveLength(10);
    expect(
      month.body.series.buckets.reduce(
        (sum: number, bucket: { realizedPnlUsd: string }) => sum + Number(bucket.realizedPnlUsd),
        0,
      ),
    ).toBeCloseTo(10, 6);
    expect(
      month.body.series.buckets.reduce(
        (sum: number, bucket: { tradesCount: number }) => sum + bucket.tradesCount,
        0,
      ),
    ).toBe(month.body.summary.tradesCount);

    const yearStart = shift(today, -364);
    const year = await agent.get('/api/v1/reports/statistics?preset=year').expect(200);
    expect(year.body.period).toMatchObject({ from: yearStart, to: today });
    expect(year.body.comparisonPeriod).toEqual({
      from: shift(yearStart, -365),
      to: shift(yearStart, -1),
    });
    expect(year.body.summary).toMatchObject({ realizedPnlUsd: '10.00000000', tradesCount: 2 });
    expect(year.body.series.buckets.length).toBeGreaterThanOrEqual(12);
    expect(year.body.series.buckets.length).toBeLessThanOrEqual(13);
    expect(
      year.body.series.buckets.reduce(
        (sum: number, bucket: { realizedPnlUsd: string }) => sum + Number(bucket.realizedPnlUsd),
        0,
      ),
    ).toBeCloseTo(10, 6);

    const yearNumber = Number(today.slice(0, 4));
    const monthNumber = Number(today.slice(5, 7));
    const dayNumber = Number(today.slice(8, 10));
    const previousYear = yearNumber - 1;
    const maxDay = new Date(Date.UTC(previousYear, monthNumber, 0)).getUTCDate();
    const previousYearSameDate = `${previousYear}-${String(monthNumber).padStart(2, '0')}-${String(
      Math.min(dayNumber, maxDay),
    ).padStart(2, '0')}`;
    const ytd = await agent.get('/api/v1/reports/statistics?preset=ytd').expect(200);
    expect(ytd.body.period).toMatchObject({ from: `${yearNumber}-01-01`, to: today });
    expect(ytd.body.comparisonPeriod).toEqual({
      from: `${previousYear}-01-01`,
      to: previousYearSameDate,
    });
    expect(ytd.body.series.buckets).toHaveLength(monthNumber);
    const ytdIncludesYesterday = yesterday >= `${yearNumber}-01-01`;
    expect(ytd.body.summary).toMatchObject(
      ytdIncludesYesterday
        ? { realizedPnlUsd: '10.00000000', tradesCount: 2, activeDays: 2 }
        : { realizedPnlUsd: '20.00000000', tradesCount: 1, activeDays: 1 },
    );

    const all = await agent.get('/api/v1/reports/statistics?preset=all').expect(200);
    expect(all.body.preset).toBe('all');
    expect(all.body.period).toMatchObject({
      from: yesterday,
      to: today,
      timezone: 'Europe/Minsk',
    });
    expect(all.body.comparison).toBeNull();
    expect(all.body.comparisonPeriod).toBeNull();
    expect(all.body.summary).toMatchObject({
      realizedPnlUsd: '10.00000000',
      netPnlUsd: '10.00000000',
      volumeUsd: '110.00000000',
      tradesCount: 2,
      winningTrades: 1,
      losingTrades: 1,
      winRatePct: '50.00',
      activeDays: 2,
      depositsUsd: '1500.00000000',
    });
    expect(all.body.summary.bestTrade).toMatchObject({
      symbol: 'LINK',
      realizedPnlUsd: '20.00000000',
      returnPct: '33.33',
    });
    expect(all.body.summary.worstTrade).toMatchObject({
      symbol: 'LINK',
      realizedPnlUsd: '-10.00000000',
      returnPct: '-25.00',
    });
    expect(all.body.byAsset).toEqual([
      expect.objectContaining({
        asset: expect.objectContaining({ symbol: 'LINK' }),
        realizedPnlUsd: '10.00000000',
        grossProfitUsd: '20.00000000',
        grossLossUsd: '10.00000000',
        profitFactor: '2.0000',
        winningTrades: 1,
        losingTrades: 1,
        sharePct: '100.00',
        winRatePct: '50.00',
      }),
    ]);
    expect(all.body.series.buckets.length).toBeGreaterThanOrEqual(1);
    expect(
      all.body.series.buckets.reduce(
        (sum: number, bucket: { realizedPnlUsd: string }) => sum + Number(bucket.realizedPnlUsd),
        0,
      ),
    ).toBeCloseTo(10, 6);
    expect(
      all.body.series.buckets.reduce(
        (sum: number, bucket: { tradesCount: number }) => sum + bucket.tradesCount,
        0,
      ),
    ).toBe(all.body.summary.tradesCount);

    // Snapshot-backed equity: ytd/year/all collapse daily snapshots to one point per month
    // (with a unique label), while week keeps daily points. Drawdown stays deterministic.
    await db.insert(portfolioSnapshots).values([
      {
        userId: owner.userId,
        snapshotDate: yesterday,
        cashUsd: '100.00000000',
        positionsValueUsd: '900.00000000',
        equityUsd: '1000.00000000',
      },
      {
        userId: owner.userId,
        snapshotDate: today,
        cashUsd: '120.00000000',
        positionsValueUsd: '900.00000000',
        equityUsd: '1020.00000000',
      },
    ]);
    const sameMonth = yesterday.slice(0, 7) === today.slice(0, 7);
    const allSnapshots = await agent.get('/api/v1/reports/statistics?preset=all').expect(200);
    expect(allSnapshots.body.series.equity).toHaveLength(sameMonth ? 1 : 2);
    const allSnapshotLabels = (
      allSnapshots.body.series.equity as Array<{ label: string; equityUsd: string }>
    ).map((point) => point.label);
    expect(new Set(allSnapshotLabels).size).toBe(allSnapshotLabels.length);
    expect(allSnapshots.body.series.equity.at(-1)).toMatchObject({
      equityUsd: '1020.00000000',
    });
    expect(allSnapshots.body.summary.maxDrawdownPct).toBe('0.00');
    const weekSnapshots = await agent.get('/api/v1/reports/statistics?preset=week').expect(200);
    expect(weekSnapshots.body.series.equity).toHaveLength(2);
    expect(
      weekSnapshots.body.series.equity.map((point: { equityUsd: string }) => point.equityUsd),
    ).toEqual(['1000.00000000', '1020.00000000']);
    expect(weekSnapshots.body.summary.capitalEndUsd).toBe('1020.00000000');

    await agent.get('/api/v1/reports/statistics?preset=nope').expect(400);
  }, 60_000);
});
