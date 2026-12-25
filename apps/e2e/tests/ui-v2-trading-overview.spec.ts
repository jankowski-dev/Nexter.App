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
    await client.query(
      "delete from assets where chain_id = (select id from chains where code = 'bsc') and symbol not in ('USDC', 'XNY', 'BASED', 'APR', 'POP', 'LINK', 'BNB', 'USDT')",
    );
  } finally {
    await client.end();
  }
});

async function setupOwner(page: Page): Promise<void> {
  const email = `playwright-ui-v2-overview-${Date.now()}@example.com`;
  await page.goto('/setup');
  await page.getByRole('button', { name: 'Открыть форму' }).click();
  await page.getByLabel('Setup token').fill(setupToken);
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

async function waitLoaded(page: Page): Promise<void> {
  await expect(page.getByRole('status', { name: 'Загрузка страницы' })).toHaveCount(0);
}

test('UI 2.0 trading command center: data, cards, market, positions, orders and operations', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  const shotsDir = process.env.UI2_SHOTS_DIR;
  if (shotsDir) mkdirSync(shotsDir, { recursive: true });
  const shot = async (name: string) => {
    if (shotsDir) await page.screenshot({ path: join(shotsDir, name), fullPage: true });
  };

  const cookies = await page.context().cookies();
  const csrf = cookies.find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  const post = (url: string, data: Record<string, unknown>) =>
    page.request.post(url, { headers: { 'x-csrf-token': csrf }, data });
  const setPrice = async (assetId: string, priceUsd: string) => {
    const response = await post(`/api/v1/prices/${assetId}`, { priceUsd });
    expect(response.status()).toBeLessThan(300);
  };

  const assets = (
    (await (await page.request.get('/api/v1/assets')).json()) as {
      assets: Array<{ id: string; symbol: string; chainId: string }>;
    }
  ).assets;
  const accounts = (
    (await (await page.request.get('/api/v1/accounts')).json()) as {
      accounts: Array<{ id: string; name: string; type: string; chainId: string | null }>;
    }
  ).accounts;
  const wallet = accounts.find((account) => account.name === 'Tangem BSC');
  const bySymbol = new Map(
    assets
      .filter((asset) => asset.chainId === wallet?.chainId)
      .map((asset) => [asset.symbol, asset]),
  );
  const usdt = bySymbol.get('USDT');
  const based = bySymbol.get('BASED');
  const link = bySymbol.get('LINK');
  const xny = bySymbol.get('XNY');
  const pop = bySymbol.get('POP');
  const apr = bySymbol.get('APR');
  const bnb = bySymbol.get('BNB');
  const usdc = bySymbol.get('USDC');
  for (const asset of [usdt, based, link, xny, pop, apr, bnb, usdc]) {
    expect(asset).toBeDefined();
  }
  expect(wallet).toBeDefined();

  const quotes: Array<[string, string, string, string]> = [
    [based!.id, '2.00', '12.4', '1500000000'],
    [xny!.id, '0.0035', '5.1', '150000000'],
    [link!.id, '1.50', '4.2', '900000000'],
    [bnb!.id, '600', '0.5', '80000000000'],
    [pop!.id, '0.00004', '-1.3', '300000000'],
    [apr!.id, '0.40', '-4.2', '100000000'],
    [usdc!.id, '1.00', '0.8', '60000000000'],
  ];
  const marketDb = new Client({ connectionString: process.env.DATABASE_URL });
  await marketDb.connect();
  try {
    for (const [assetId, price, change, marketCap] of quotes) {
      await marketDb.query(
        `insert into market_quotes
          (asset_id, price_usd, change_24h_pct, market_cap_usd, source, fetched_at, changed_at, updated_at)
         values ($1,$2,$3,$4,'test',now(),now(),now())
         on conflict (asset_id) do update set
           price_usd = excluded.price_usd,
           change_24h_pct = excluded.change_24h_pct,
           market_cap_usd = excluded.market_cap_usd,
           source = excluded.source,
           fetched_at = now(),
           changed_at = now(),
           updated_at = now()`,
        [assetId, price, change, marketCap],
      );
    }
  } finally {
    await marketDb.end();
  }

  await setPrice(usdt!.id, '1.00');
  const depositResponse = await post('/api/v1/transactions', {
    type: 'deposit',
    accountId: wallet!.id,
    assetId: usdt!.id,
    amount: '1500',
    usdValue: '1500',
  });
  expect(depositResponse.status(), await depositResponse.text()).toBe(201);

  for (const asset of [based, link, xny, pop, apr, bnb, usdc]) {
    expect((await post('/api/v1/watchlist', { assetId: asset!.id })).status()).toBeLessThan(300);
  }

  // BASED: two open orders, combined cost 330, current value 300, P&L -30.
  await setPrice(based!.id, '2.50');
  expect(
    (
      await post('/api/v1/transactions', {
        type: 'buy',
        accountId: wallet!.id,
        assetId: based!.id,
        amount: '100',
        quoteAssetId: usdt!.id,
        quoteAmount: '250',
      })
    ).status(),
  ).toBe(201);
  await setPrice(based!.id, '1.60');
  expect(
    (
      await post('/api/v1/transactions', {
        type: 'buy',
        accountId: wallet!.id,
        assetId: based!.id,
        amount: '50',
        quoteAssetId: usdt!.id,
        quoteAmount: '80',
      })
    ).status(),
  ).toBe(201);
  await setPrice(based!.id, '2.00');

  // LINK: one open order, cost 10, current value 15, P&L +5.
  await setPrice(link!.id, '1.00');
  expect(
    (
      await post('/api/v1/transactions', {
        type: 'buy',
        accountId: wallet!.id,
        assetId: link!.id,
        amount: '10',
        quoteAssetId: usdt!.id,
        quoteAmount: '10',
      })
    ).status(),
  ).toBe(201);
  await setPrice(link!.id, '1.50');

  // Signal White is the default theme (UI 2.0 always on); open Trading Overview.
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-ui', 'v2');

  await page.goto('/trading');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('.toc-root')).toBeVisible();
  await expect(page.locator('.toc-summary-card')).toHaveCount(3);
  await expect(page.locator('.toc-market-row')).toHaveCount(7);
  const marketCardBox = await page.locator('.toc-market-card').boundingBox();
  const manualCardBox = await page.locator('.toc-summary-card--manual').boundingBox();
  const botsCardBox = await page.locator('.toc-summary-card--bots').boundingBox();
  expect(marketCardBox).not.toBeNull();
  expect(manualCardBox).not.toBeNull();
  expect(botsCardBox).not.toBeNull();
  expect(marketCardBox!.y).toBeLessThan(manualCardBox!.y);
  expect(manualCardBox!.x).toBeLessThan(botsCardBox!.x);
  expect(Math.abs(manualCardBox!.y - botsCardBox!.y)).toBeLessThanOrEqual(1);
  const summaryGridBox = await page.locator('.toc-summary-grid').boundingBox();
  expect(summaryGridBox).not.toBeNull();
  expect(Math.abs(marketCardBox!.x - summaryGridBox!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(marketCardBox!.width - summaryGridBox!.width)).toBeLessThanOrEqual(1);
  const marketTileRows = await page
    .locator('.toc-market-row')
    .evaluateAll((elements) =>
      elements.map((element) => Math.round(element.getBoundingClientRect().top)),
    );
  expect(new Set(marketTileRows).size).toBe(1);
  await expect(page.locator('.toc-summary-card--manual .toc-pl-pill')).toHaveText('-7,35%');
  await expect(page.locator('.toc-summary-card--bots .toc-pl-pill')).toContainText('PF —');
  await expect(page.locator('.toc-summary-card--bots .toc-budget-head')).toContainText('/');
  await expect(page.locator('.toc-summary-card--manual .toc-scale')).toHaveCount(0);
  await expect(page.locator('.toc-summary-card--manual .toc-alloc-inline')).toHaveCount(0);
  await expect(page.locator('.toc-market-scale, [data-testid="market-change-scale"]')).toHaveCount(
    0,
  );
  await expect(
    page.locator('.toc-summary-card--manual .toc-stat-strip--3 .toc-stat-cell'),
  ).toHaveCount(6);
  await expect(
    page.locator('.toc-summary-card--bots .toc-stat-strip--4 .toc-stat-cell'),
  ).toHaveCount(4);
  await expect(page.locator('.toc-summary-card--bots .toc-budget-track')).toBeVisible();
  await expect(page.locator('.toc-summary-card--bots .toc-inline-facts > span')).toHaveCount(2);
  await expect(page.getByTestId('command-position-BASED')).toBeVisible();
  await expect(page.getByTestId('command-position-LINK')).toBeVisible();
  await expect(page.locator('.toc-command')).toHaveCount(0);
  await expect(page.locator('.toc-ops-card')).toHaveCount(0);
  await expect(page.locator('.toc-op-row')).toHaveCount(0);
  const truncatedMarketText = await page
    .locator('.toc-market-row .toc-market-symbol, .toc-market-row .toc-market-cap')
    .evaluateAll((elements) =>
      elements.some((element) => element.scrollWidth > element.clientWidth + 1),
    );
  expect(truncatedMarketText).toBe(false);

  // Summary cards; the duplicate command strip and recent operations are gone.
  await expect(page.locator('.toc-summary-card--manual')).toContainText('Ручная торговля');
  await expect(page.locator('.toc-summary-card--manual')).toContainText('-25,00');
  await expect(page.locator('.toc-summary-card--manual')).toContainText('3 ордера');
  await expect(page.getByTestId('command-capital')).toHaveCount(0);
  await expect(page.getByTestId('command-pl-manual')).toHaveCount(0);
  await expect(page.getByTestId('command-in-work')).toHaveCount(0);
  await expect(page.getByTestId('pl-today-manual')).toBeVisible();
  await expect(page.getByTestId('pl-today-bots')).toBeVisible();
  await expect(page.locator('.toc-summary-card--manual [data-metric-block]')).toHaveCount(6);
  await expect(page.locator('.toc-summary-card--bots [data-metric-block]')).toHaveCount(6);
  await expect(page.locator('.toc-positions-card')).toContainText('3 открытых ордера');
  await expect(page.locator('.toc-positions-card')).toContainText('2 токена');
  await expect(page.locator('.toc-pos-head')).not.toContainText('Токен');
  await expect(page.locator('.toc-pos-head')).not.toContainText('PL / шкала');
  await expect(page.locator('.toc-pos-head')).toContainText('Курс');
  await expect(page.locator('.toc-summary-card--market')).toContainText('Топ-7 из Избранного');
  await expect(page.locator('.toc-bot-row')).toHaveCount(0);
  await expect(page.locator('.toc-command-actions')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Закрыть', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Купить', exact: true })).toHaveCount(0);
  await expect(page.locator('.toc-positions-card a[href="/trading/journal"]')).toHaveCount(0);
  const marketCard = page.locator('.toc-summary-card--market');
  const marketTitleBox = await marketCard.locator('.toc-card-title').boundingBox();
  const marketFilterBox = await marketCard.locator('.ui-segmented').boundingBox();
  expect(marketTitleBox).not.toBeNull();
  expect(marketFilterBox).not.toBeNull();
  expect(marketFilterBox!.y).toBeLessThan(marketTitleBox!.y + marketTitleBox!.height);
  await page.waitForTimeout(200);
  await shot('trading-overview-command-light.png');

  // Market today: sorting, token modal and inline buy action.
  const firstMarketSymbol = page.locator('.toc-market-row .toc-market-symbol').first();
  await expect(firstMarketSymbol).toHaveText('BASED');
  await page.getByRole('button', { name: 'Падающие', exact: true }).click();
  await expect(page.locator('.toc-market-row .toc-market-symbol').first()).toHaveText('APR');
  await page.getByRole('button', { name: 'Растущие', exact: true }).click();
  await expect(page.locator('.toc-market-row .toc-market-symbol').first()).toHaveText('BASED');

  await page
    .locator('.toc-market-row')
    .filter({ hasText: 'BASED' })
    .locator('.toc-market-symbol')
    .click();
  const tokenDialog = page.getByRole('dialog', { name: 'Токен BASED' });
  await expect(tokenDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.locator('button.toc-market-buy[aria-label="Купить BASED на рынке"]').click();
  const marketBuyDialog = page.getByRole('dialog').last();
  await expect(marketBuyDialog.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Position filters: Active is the default, forgotten rows hide/unhide.
  await expect(page.getByRole('button', { name: 'Активные', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByTestId('command-position-BASED')).toBeVisible();
  await expect(page.getByTestId('command-position-LINK')).toBeVisible();
  await page.getByRole('button', { name: 'Убыточные', exact: true }).click();
  await expect(page.getByTestId('command-position-BASED')).toBeVisible();
  await expect(page.getByTestId('command-position-LINK')).toHaveCount(0);
  await page.getByRole('button', { name: 'Прибыльные', exact: true }).click();
  await expect(page.getByTestId('command-position-BASED')).toHaveCount(0);
  await expect(page.getByTestId('command-position-LINK')).toBeVisible();
  await page.getByRole('button', { name: 'Все', exact: true }).click();
  await expect(page.getByTestId('command-position-BASED')).toBeVisible();
  await expect(page.getByTestId('command-position-LINK')).toBeVisible();

  await page.getByRole('button', { name: 'Активные', exact: true }).click();
  const linkForget = page.getByRole('switch', { name: 'Забыть позицию LINK' });
  await expect(linkForget).toHaveAttribute('aria-checked', 'false');
  await linkForget.click();
  await expect(page.getByTestId('command-position-LINK')).toHaveCount(0);
  await expect(page.locator('.toc-positions-card')).toContainText('Забытых: 1');
  await expect(page.getByTestId('command-position-BASED')).toBeVisible();
  await page.getByRole('button', { name: 'Все', exact: true }).click();
  const hiddenLink = page.getByTestId('command-position-LINK');
  await expect(hiddenLink).toBeVisible();
  await expect(hiddenLink).toHaveAttribute('data-hidden', 'true');
  const linkReturn = hiddenLink.getByRole('switch', { name: 'Забыть позицию LINK' });
  await expect(linkReturn).toHaveAttribute('aria-checked', 'true');
  await linkReturn.click();
  await expect(hiddenLink).not.toHaveAttribute('data-hidden', 'true');
  await expect(hiddenLink.getByRole('switch', { name: 'Забыть позицию LINK' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await page.getByRole('button', { name: 'Активные', exact: true }).click();
  await expect(page.getByTestId('command-position-LINK')).toBeVisible();

  // Expand BASED orders, verify order metrics and multi-close selection.
  const basedRow = page.getByTestId('command-position-BASED');
  await basedRow.getByRole('button', { name: 'Раскрыть ордера BASED' }).click();
  const firstOrder = page.getByRole('button', { name: 'Ордер BASED №1', exact: true });
  const secondOrder = page.getByRole('button', { name: 'Ордер BASED №2', exact: true });
  await expect(firstOrder).toBeVisible();
  await expect(secondOrder).toBeVisible();
  await expect(firstOrder.getByText('Средняя')).toBeVisible();
  await expect(firstOrder.getByText('Кол-во')).toBeVisible();
  await expect(firstOrder.getByText('Инвестировано')).toBeVisible();
  await expect(firstOrder.getByText('Сейчас')).toBeVisible();
  await expect(firstOrder.locator('.toc-pos-bar')).toBeVisible();
  const parentPriceBox = await basedRow.locator('.toc-pos-row .toc-pos-price').boundingBox();
  const parentInvestedBox = await basedRow
    .locator('.toc-pos-row .toc-pos-cell')
    .nth(2)
    .boundingBox();
  const orderCells = firstOrder.locator('.toc-order-cell');
  const orderAverageBox = await orderCells.nth(0).boundingBox();
  const orderInvestedBox = await orderCells.nth(2).boundingBox();
  expect(parentPriceBox).not.toBeNull();
  expect(orderAverageBox).not.toBeNull();
  expect(parentInvestedBox).not.toBeNull();
  expect(orderInvestedBox).not.toBeNull();
  expect(Math.abs(orderAverageBox!.x - parentPriceBox!.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(orderInvestedBox!.x - parentInvestedBox!.x)).toBeLessThanOrEqual(2);
  const forgetToggleBox = await basedRow.locator('.toc-forget-toggle').boundingBox();
  const buyButtonBox = await basedRow
    .getByRole('button', { name: 'Купить BASED', exact: true })
    .boundingBox();
  expect(forgetToggleBox).not.toBeNull();
  expect(buyButtonBox).not.toBeNull();
  expect(buyButtonBox!.x - (forgetToggleBox!.x + forgetToggleBox!.width)).toBeGreaterThanOrEqual(8);
  await shot('trading-overview-orders-expanded.png');

  await firstOrder.click();
  await expect(page.getByRole('button', { name: 'Продать · 1', exact: true })).toBeVisible();
  await firstOrder.click();
  await expect(page.getByRole('button', { name: 'Продать · 1', exact: true })).toHaveCount(0);

  await firstOrder.click();
  await secondOrder.click({ modifiers: ['Shift'] });
  await expect(page.getByRole('button', { name: 'Продать · 2', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Продать · 2', exact: true }).click();
  const multiCloseDialog = page.getByRole('dialog').last();
  await expect(multiCloseDialog.getByRole('heading', { name: 'Закрытие 2 ордеров' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Clicking outside the row clears selected orders.
  await page.locator('.toc-positions-card .toc-card-title').click();
  await expect(page.getByRole('button', { name: 'Продать · 2', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Закрыть BASED', exact: true })).toBeVisible();

  // Single order close, row-level close and row-level buy.
  await page.getByRole('button', { name: 'Закрыть ордер BASED №1', exact: true }).click();
  const singleCloseDialog = page.getByRole('dialog').last();
  await expect(singleCloseDialog.getByRole('heading', { name: 'Закрытие ордера' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Закрыть BASED', exact: true }).click();
  await expect(
    page.getByRole('dialog').last().getByRole('heading', { name: 'Закрытие 2 ордеров' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Купить BASED', exact: true }).click();
  await expect(
    page.getByRole('dialog').last().getByRole('heading', { name: 'Создание ордера' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Unified Trading frame: every tab keeps the same page geometry.
  const readPageGeometry = () =>
    page.evaluate(() => {
      const main = document.querySelector('#main') as HTMLElement;
      const layout = main.querySelector('.trading-section-layout') as HTMLElement;
      const heading = layout.querySelector('h1') as HTMLElement;
      const tabsRow = layout.querySelector('[data-trading-tabs-row]') as HTMLElement;
      const content = layout.querySelector('[data-trading-content]') as HTMLElement;
      const nextAfterTabs = tabsRow?.nextElementSibling as HTMLElement | null;
      const style = getComputedStyle(main);
      const headingRect = heading.getBoundingClientRect();
      const tabsRect = tabsRow.getBoundingClientRect();
      const contentRect = content.getBoundingClientRect();
      return {
        paddingLeft: style.paddingLeft,
        paddingRight: style.paddingRight,
        headingLeft: headingRect.left,
        headingBottom: headingRect.bottom + window.scrollY,
        tabsLeft: tabsRect.left,
        tabsTop: tabsRect.top + window.scrollY,
        tabsBottom: tabsRect.bottom + window.scrollY,
        nextLeft: nextAfterTabs ? nextAfterTabs.getBoundingClientRect().left : null,
        nextTop: nextAfterTabs ? nextAfterTabs.getBoundingClientRect().top + window.scrollY : null,
        contentLeft: contentRect.left,
      };
    });

  const tradingTabsToCheck = [
    '/trading',
    '/trading/tokens',
    '/trading/orders',
    '/trading/journal',
    '/trading/statistics',
    '/trading/robots',
    '/trading/sandbox',
  ];
  const tradingGeometry: Array<{
    path: string;
    geometry: Awaited<ReturnType<typeof readPageGeometry>>;
  }> = [];
  for (const path of tradingTabsToCheck) {
    await page.goto(path);
    await waitLoaded(page);
    await expect(page.locator('.trading-section-layout')).toBeVisible();
    await page.waitForTimeout(120);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    tradingGeometry.push({ path, geometry: await readPageGeometry() });
  }
  for (const { path, geometry } of tradingGeometry) {
    expect(geometry.paddingLeft, `${path} paddingLeft`).toBe(
      tradingGeometry[0]!.geometry.paddingLeft,
    );
    expect(geometry.paddingRight, `${path} paddingRight`).toBe(
      tradingGeometry[0]!.geometry.paddingRight,
    );
    expect(geometry.headingLeft, `${path} headingLeft`).toBeCloseTo(
      tradingGeometry[0]!.geometry.headingLeft,
      0,
    );
    expect(geometry.tabsLeft, `${path} tabsLeft`).toBeCloseTo(geometry.headingLeft, 0);
    expect(geometry.contentLeft, `${path} contentLeft`).toBeCloseTo(geometry.headingLeft, 0);
    expect(geometry.nextTop, `${path} has a block after tabs`).not.toBeNull();
    expect(geometry.nextLeft, `${path} nextLeft`).toBeCloseTo(geometry.headingLeft, 0);
    expect(geometry.tabsTop - geometry.headingBottom, `${path} title->tabs gap`).toBeCloseTo(16, 0);
    expect(geometry.nextTop! - geometry.tabsBottom, `${path} tabs->next gap`).toBeCloseTo(16, 0);
  }

  // Tokens use the compact plus buy action instead of a text pill.
  await page.goto('/trading/tokens');
  await waitLoaded(page);
  const tokenBuy = page.getByTestId('token-block-BASED').getByRole('button', {
    name: 'Купить BASED',
  });
  await expect(tokenBuy).toBeVisible();
  await expect(tokenBuy).toHaveClass(/ui2-token-buy/);
  await expect(tokenBuy).toHaveText('');
  const tokenBuySize = await tokenBuy.evaluate((element) => {
    const style = getComputedStyle(element);
    return { width: style.width, height: style.height, radius: style.borderRadius };
  });
  expect(tokenBuySize).toMatchObject({ width: '28px', height: '28px', radius: '10px' });
  await tokenBuy.click();
  await expect(
    page.getByRole('dialog').last().getByRole('heading', { name: 'Создание ордера' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Narrow desktop: the market tape drops to 3 columns and the bots strip to 2x2 without clipping values.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/trading');
  await waitLoaded(page);
  await expect(page.locator('.toc-root')).toBeVisible();
  await expect(page.locator('.toc-market-row')).toHaveCount(7);
  const tiles1280 = await page.locator('.toc-market-row').evaluateAll((elements) =>
    elements.map((element) => ({
      top: Math.round(element.getBoundingClientRect().top),
      width: Math.round(element.getBoundingClientRect().width),
    })),
  );
  expect(new Set(tiles1280.map((tile) => tile.width)).size).toBe(1);
  expect(new Set(tiles1280.map((tile) => tile.top)).size).toBe(3);
  const botsStrip1280 = await page
    .locator('.toc-summary-card--bots .toc-stat-strip--4')
    .evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length);
  expect(botsStrip1280).toBe(2);
  const truncated1280 = await page
    .locator('.toc-market-row .toc-market-symbol, .toc-market-row .toc-market-cap')
    .evaluateAll((elements) =>
      elements.some((element) => element.scrollWidth > element.clientWidth + 1),
    );
  expect(truncated1280).toBe(false);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  // Mobile: indents stay consistent with Tokens and there is no page overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/trading');
  await waitLoaded(page);
  await expect(page.locator('.toc-root')).toBeVisible();
  const overviewMobileGeometry = await readPageGeometry();
  await page.goto('/trading/tokens');
  await waitLoaded(page);
  const tokensMobileGeometry = await readPageGeometry();
  expect(overviewMobileGeometry.paddingLeft).toBe(tokensMobileGeometry.paddingLeft);
  expect(overviewMobileGeometry.paddingRight).toBe(tokensMobileGeometry.paddingRight);
  expect(overviewMobileGeometry.headingLeft).toBeCloseTo(tokensMobileGeometry.headingLeft, 0);
  expect(overviewMobileGeometry.contentLeft).toBeCloseTo(tokensMobileGeometry.contentLeft, 0);

  await page.goto('/trading');
  await waitLoaded(page);
  await expect(page.locator('.toc-root')).toBeVisible();
  await expect(page.locator('.toc-summary-card--manual')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  expect(
    await page
      .locator('.toc-pos-scroll')
      .evaluate((element) => element.scrollWidth - element.clientWidth),
  ).toBeLessThanOrEqual(1);
  const mobileBuy = page.getByRole('button', { name: 'Купить BASED', exact: true });
  await mobileBuy.scrollIntoViewIfNeeded();
  await expect(mobileBuy).toBeInViewport();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  const botsCard = page.locator('.toc-summary-card--bots');
  const mobileBotsTitle = await botsCard.locator('.toc-card-title').boundingBox();
  const mobileBotsLink = await botsCard.locator('.toc-link').boundingBox();
  const mobileBotsCard = await botsCard.boundingBox();
  expect(mobileBotsTitle).not.toBeNull();
  expect(mobileBotsLink).not.toBeNull();
  expect(mobileBotsCard).not.toBeNull();
  // On 390px the header may wrap the link under the long title; keep it inside the card,
  // non-overlapping and genuinely tappable instead of requiring a single-line header.
  expect(mobileBotsLink!.y).toBeGreaterThanOrEqual(mobileBotsCard!.y);
  expect(mobileBotsLink!.x).toBeGreaterThanOrEqual(mobileBotsCard!.x);
  expect(mobileBotsLink!.x + mobileBotsLink!.width).toBeLessThanOrEqual(
    mobileBotsCard!.x + mobileBotsCard!.width + 1,
  );
  const botsHeaderOverlap =
    mobileBotsLink!.y < mobileBotsTitle!.y + mobileBotsTitle!.height &&
    mobileBotsTitle!.y < mobileBotsLink!.y + mobileBotsLink!.height &&
    mobileBotsLink!.x < mobileBotsTitle!.x + mobileBotsTitle!.width &&
    mobileBotsTitle!.x < mobileBotsLink!.x + mobileBotsLink!.width;
  expect(botsHeaderOverlap).toBe(false);
  const botsLink = botsCard.locator('.toc-link');
  await expect(botsLink).toBeVisible();
  await expect(botsLink).toHaveAttribute('href', '/trading/robots');
  await page.waitForTimeout(200);
  await shot('trading-overview-command-mobile.png');
  // Verify the wrapped mobile link is genuinely reachable and navigates to Robots.
  await botsLink.scrollIntoViewIfNeeded();
  await expect(botsLink).toBeInViewport();
  await botsLink.click();
  await expect(page).toHaveURL(/\/trading\/robots$/);
});
