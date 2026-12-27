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

  // Signal is the default theme (UI 2.0 always on); open Trading Overview.
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-ui', 'v2');

  await page.route('**/api/v1/market/ticker', async (route) => {
    await route.fulfill({
      json: {
        items: [
          {
            id: 'bitcoin',
            symbol: 'BTC',
            name: 'Bitcoin',
            priceUsd: '92400',
            change24hPct: '2.14',
          },
        ],
      },
    });
  });

  await page.goto('/trading');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('.fa-page.trading-section-layout')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Обзор', exact: true })).toBeVisible();
  await expect(page.locator('.fa-tab.active')).toHaveText(/Обзор/);
  await expect(page.locator('.toc-root, .toc-command, .toc-ops-card')).toHaveCount(0);

  // Shell fidelity: white mock canvas, self-hosted Inter fonts, mock title metrics and
  // an inner #main scroller matching the local mock's .content scroll region.
  await page.evaluate(() => document.fonts.ready);
  const shellFidelity = await page.evaluate(() => {
    const main = document.getElementById('main');
    const title = document.querySelector('.fa-page .display-title');
    const pageFrame = document.querySelector('.fa-page');
    const content = document.querySelector('[data-trading-content]');
    const mainStyle = main ? getComputedStyle(main) : null;
    const titleStyle = title ? getComputedStyle(title) : null;
    return {
      htmlFontSize: getComputedStyle(document.documentElement).fontSize,
      bodyFontSize: getComputedStyle(document.body).fontSize,
      mainBackground: mainStyle?.backgroundColor ?? null,
      mainOverflowY: mainStyle?.overflowY ?? null,
      mainPadding: mainStyle?.padding ?? null,
      pageGap: pageFrame ? getComputedStyle(pageFrame).gap : null,
      contentGap: content ? getComputedStyle(content).gap : null,
      mainScrollHeight: main?.scrollHeight ?? 0,
      mainClientHeight: main?.clientHeight ?? 0,
      titleWeight: titleStyle?.fontWeight ?? null,
      titleLineHeightRatio:
        titleStyle && titleStyle.lineHeight.endsWith('px') && titleStyle.fontSize.endsWith('px')
          ? parseFloat(titleStyle.lineHeight) / parseFloat(titleStyle.fontSize)
          : null,
      interLoaded: document.fonts.check('12px Inter'),
      interTightLoaded: document.fonts.check('29px "Inter Tight"'),
    };
  });
  expect(shellFidelity.htmlFontSize).toBe('16px');
  expect(shellFidelity.bodyFontSize).toBe('13.5px');
  expect(shellFidelity.mainBackground).toBe('rgb(255, 255, 255)');
  expect(shellFidelity.mainOverflowY).toBe('auto');
  expect(shellFidelity.mainPadding).toBe('24px 28px 34px');
  expect(shellFidelity.pageGap).toBe('18px');
  expect(shellFidelity.contentGap).toBe('18px');
  expect(shellFidelity.mainScrollHeight).toBeGreaterThan(shellFidelity.mainClientHeight);
  expect(shellFidelity.titleWeight).toBe('300');
  expect(shellFidelity.titleLineHeightRatio).toBeCloseTo(1.05, 2);
  expect(shellFidelity.interLoaded).toBe(true);
  expect(shellFidelity.interTightLoaded).toBe(true);

  const signalTicker = page.locator('header.signal-topbar .signal-ticker');
  await expect(signalTicker).toBeVisible();
  const signalTickerItem = signalTicker.locator('.fa-ticker-item').first();
  await expect(signalTickerItem.locator('b')).toHaveText('BTC');
  await expect(signalTickerItem.locator('.fa-ticker-price')).toHaveText('92\u00A0400 $');
  await expect(signalTickerItem.locator('.fa-ticker-chg')).toHaveText('[+2,14%]');
  await expect(signalTickerItem.locator('.fa-ticker-chg')).toHaveClass(/pos/);
  const signalTickerPriceFont = await signalTickerItem
    .locator('.fa-ticker-price')
    .evaluate((element) => getComputedStyle(element).fontFamily);
  expect(signalTickerPriceFont).toContain('Inter');
  expect(signalTickerPriceFont).not.toContain('JetBrains Mono');

  const mainScroller = page.locator('#main');
  await mainScroller.evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 420);
  await expect.poll(() => mainScroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await mainScroller.evaluate((element) => {
    element.scrollTop = 0;
  });

  // Literal mock top row: capital, manual trading and paper robots cards.
  const topCards = page.locator('.fin-overview-top.trade-overview-top > *');
  await expect(topCards).toHaveCount(3);
  await expect(page.locator('.fin-cap-card.trade-cap-card')).toBeVisible();
  await expect(page.locator('.soft-card.ice.trade-manual-card')).toBeVisible();
  await expect(page.locator('.soft-card.lavender.trade-bots-card')).toBeVisible();
  const topCardBoxes = await topCards.evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        background: getComputedStyle(element).backgroundColor,
      };
    }),
  );
  expect(topCardBoxes).toHaveLength(3);
  expect(topCardBoxes[0]!.x).toBeLessThan(topCardBoxes[1]!.x);
  expect(topCardBoxes[1]!.x).toBeLessThan(topCardBoxes[2]!.x);
  expect(Math.abs(topCardBoxes[0]!.y - topCardBoxes[1]!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(topCardBoxes[1]!.y - topCardBoxes[2]!.y)).toBeLessThanOrEqual(1);
  expect(topCardBoxes.every((card) => card.width > 280 && card.height > 100)).toBe(true);
  expect(new Set(topCardBoxes.map((card) => card.background)).size).toBe(3);

  const capitalCard = page.locator('.fin-cap-card.trade-cap-card');
  await expect(capitalCard).toContainText('Капитал портфеля');
  await expect(capitalCard).toContainText('к пополнению');
  await expect(capitalCard).toContainText('PL за сегодня');

  const manualCard = page.locator('.soft-card.ice.trade-manual-card');
  await expect(manualCard).toContainText('Ручная торговля');
  await expect(manualCard).toContainText('2 позиции');
  await expect(manualCard.locator('.stat-grid.trade-stat-grid > div')).toHaveCount(6);
  for (const label of [
    'Текущий плюс/минус',
    'Текущая стоимость',
    'Инвестиции',
    'Свободные стейблы',
    'Общие инвестиции',
    'Активных ордеров',
  ]) {
    await expect(manualCard.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(manualCard).toContainText('340,00 $');
  await expect(manualCard).toContainText('315,00 $');
  await expect(manualCard).toContainText('1 160,00 $');
  await expect(manualCard).toContainText('1 500,00 $');
  await expect(manualCard).toContainText(/[−-]25,00 \$/);

  const botsCard = page.locator('.soft-card.lavender.trade-bots-card');
  await expect(botsCard).toContainText('Автоматическая торговля · paper');
  await expect(botsCard).toContainText('за всё время');
  await expect(botsCard).toContainText('Роботов пока нет.');

  // Literal mock positions panel and rows.
  const positionsSection = page.locator('#trading-positions');
  await expect(positionsSection).toBeVisible();
  await expect(positionsSection.locator('.section-title')).toHaveText('Позиции и ордера');
  const positionsPanel = positionsSection.locator('.fa-pos-panel');
  await expect(positionsPanel).toBeVisible();
  const positionsHead = positionsPanel.locator('.fa-pos-row.head');
  await expect(positionsHead).toContainText('Актив');
  await expect(positionsHead).toContainText('Количество');
  await expect(positionsHead).toContainText('Средняя');
  await expect(positionsHead).toContainText('Текущая');
  await expect(positionsHead).toContainText('Стоимость');
  await expect(positionsHead).toContainText('PL');
  await expect(positionsHead).toContainText('Доля');
  const basedRow = page.getByTestId('command-position-BASED');
  const linkRow = page.getByTestId('command-position-LINK');
  await expect(basedRow).toBeVisible();
  await expect(linkRow).toBeVisible();
  await expect(basedRow).toContainText('BASED');
  await expect(basedRow).toContainText('2 ордера');
  await expect(basedRow).toContainText('150');
  await expect(basedRow.getByRole('button', { name: 'Купить BASED', exact: true })).toBeVisible();
  await expect(basedRow.getByRole('button', { name: 'Закрыть BASED', exact: true })).toBeVisible();
  await expect(linkRow.getByRole('button', { name: 'Купить LINK', exact: true })).toBeVisible();

  // Market today: seven watchlist tiles on one row at 1440, open token drawer on click.
  const marketPanel = page.locator('.panel').filter({ hasText: 'Рынок сегодня' });
  await expect(marketPanel).toBeVisible();
  await expect(marketPanel.getByRole('heading', { name: 'Рынок сегодня' })).toBeVisible();
  const marketTiles = marketPanel.locator('.fa-market-tile');
  await expect(marketTiles).toHaveCount(7);
  await expect(marketTiles.first()).toContainText('USDC');
  const marketTileTops = await marketTiles.evaluateAll((elements) =>
    elements.map((element) => Math.round(element.getBoundingClientRect().top)),
  );
  expect(new Set(marketTileTops).size).toBe(1);
  await expect(marketPanel.getByText('Купить', { exact: true })).toHaveCount(0);
  const truncatedMarketText = await marketTiles.evaluateAll((elements) =>
    elements.some((element) => element.scrollWidth > element.clientWidth + 1),
  );
  expect(truncatedMarketText).toBe(false);
  await marketTiles.first().click();
  const tokenDialog = page.getByRole('dialog', { name: 'Токен USDC' });
  await expect(tokenDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Recent journal postings card remains at the bottom with a working manual action.
  const journalCard = page.locator('.journal-ops-panel');
  await expect(journalCard).toBeVisible();
  await expect(journalCard.getByRole('heading', { name: 'Операции журнала' })).toBeVisible();
  await expect(journalCard.locator('.ops-list .op-row').first()).toBeVisible();
  await expect(journalCard.locator('.ops-list .op-row')).toHaveCount(4);
  await expect(journalCard.getByRole('link', { name: 'Весь журнал' })).toHaveAttribute(
    'href',
    '/trading/journal',
  );
  await journalCard.getByRole('button', { name: 'Новая операция' }).click();
  await expect(
    page.getByRole('dialog').last().getByRole('heading', { name: 'Новая операция' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await shot('trading-overview-signal-light.png');

  // Position filters use the mock tab chips.
  await expect(page.getByRole('tab', { name: 'Все', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('tab', { name: 'Убыточные', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Убыточные', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByTestId('command-position-BASED')).toBeVisible();
  await expect(page.getByTestId('command-position-LINK')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Прибыльные', exact: true }).click();
  await expect(page.getByTestId('command-position-BASED')).toHaveCount(0);
  await expect(page.getByTestId('command-position-LINK')).toBeVisible();
  await page.getByRole('tab', { name: 'Все', exact: true }).click();
  await expect(page.getByTestId('command-position-BASED')).toBeVisible();
  await expect(page.getByTestId('command-position-LINK')).toBeVisible();

  // Expand BASED orders and verify order metrics and multi-close selection.
  const basedExpanded = page.getByTestId('command-position-BASED');
  await basedExpanded.getByRole('button', { name: 'Раскрыть ордера BASED' }).click();
  const firstOrder = page.getByRole('button', { name: 'Ордер BASED №1', exact: true });
  const secondOrder = page.getByRole('button', { name: 'Ордер BASED №2', exact: true });
  await expect(firstOrder).toBeVisible();
  await expect(secondOrder).toBeVisible();
  await expect(firstOrder.getByText('Средняя', { exact: true })).toBeVisible();
  await expect(firstOrder.getByText('Кол-во', { exact: true })).toBeVisible();
  await expect(firstOrder.getByText('Инвестировано', { exact: true })).toBeVisible();
  await expect(firstOrder.getByText('Сейчас', { exact: true })).toBeVisible();
  await expect(firstOrder.locator('.toc-order-cell')).toHaveCount(4);
  const orderBoxes = await firstOrder.locator('.toc-order-cell').evaluateAll((elements) =>
    elements.map((element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    }),
  );
  expect(orderBoxes.every((box) => box.width > 40 && box.height > 20)).toBe(true);
  const basedBox = await basedExpanded.boundingBox();
  const firstOrderBox = await firstOrder.boundingBox();
  expect(basedBox).not.toBeNull();
  expect(firstOrderBox).not.toBeNull();
  expect(firstOrderBox!.x).toBeGreaterThanOrEqual(basedBox!.x - 1);
  expect(firstOrderBox!.x + firstOrderBox!.width).toBeLessThanOrEqual(
    basedBox!.x + basedBox!.width + 1,
  );

  await firstOrder.click();
  await expect(page.getByRole('button', { name: 'Продать · 1', exact: true })).toBeVisible();
  await firstOrder.click();
  await expect(page.getByRole('button', { name: 'Продать · 1', exact: true })).toHaveCount(0);
  await firstOrder.click();
  await secondOrder.click({ modifiers: ['Shift'] });
  await expect(page.getByRole('button', { name: 'Продать · 2', exact: true })).toBeVisible();
  await shot('trading-overview-signal-orders.png');
  await page.getByRole('button', { name: 'Продать · 2', exact: true }).click();
  const multiCloseDialog = page.getByRole('dialog').last();
  await expect(multiCloseDialog.getByRole('heading', { name: 'Закрытие 2 ордеров' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Продать · 2', exact: true })).toBeVisible();
  await positionsSection.locator('.section-title').click();
  await expect(page.getByRole('button', { name: 'Продать · 2', exact: true })).toHaveCount(0);

  await firstOrder.getByRole('button', { name: 'Закрыть ордер BASED №1', exact: true }).click();
  const singleCloseDialog = page.getByRole('dialog').last();
  await expect(singleCloseDialog.getByRole('heading', { name: 'Закрытие ордера' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await basedExpanded.getByRole('button', { name: 'Купить BASED', exact: true }).click();
  await expect(
    page.getByRole('dialog').last().getByRole('heading', { name: 'Создание ордера' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await basedExpanded.getByRole('button', { name: 'Закрыть BASED', exact: true }).click();
  await expect(
    page.getByRole('dialog').last().getByRole('heading', { name: 'Закрытие 2 ордеров' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Открыть карточку ордера' }).click();
  const orderTicket = page.locator('.signal-order-modal');
  await expect(orderTicket).toBeVisible();
  await expect(orderTicket).toContainText('BASED');
  await expect(orderTicket.getByRole('heading', { name: 'Закрытие ордера' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.signal-order-modal')).toHaveCount(0);

  // Collapse BASED, expand LINK and toggle forgetting.
  await basedExpanded.getByRole('button', { name: 'Свернуть ордера BASED' }).click();
  await expect(page.getByRole('button', { name: 'Ордер BASED №1', exact: true })).toHaveCount(0);
  const linkExpanded = page.getByTestId('command-position-LINK');
  await linkExpanded.getByRole('button', { name: 'Раскрыть ордера LINK' }).click();
  const linkForget = page.getByRole('switch', { name: 'Забыть позицию LINK' });
  await expect(linkForget).toHaveAttribute('aria-checked', 'false');
  await linkForget.click();
  const hiddenLink = page.getByTestId('command-position-LINK');
  await expect(hiddenLink).toHaveAttribute('data-hidden', 'true');
  const linkReturn = page.getByRole('switch', { name: 'Забыть позицию LINK' });
  await expect(linkReturn).toHaveAttribute('aria-checked', 'true');
  await linkReturn.click();
  await expect(page.getByTestId('command-position-LINK')).not.toHaveAttribute(
    'data-hidden',
    'true',
  );
  await expect(page.getByRole('switch', { name: 'Забыть позицию LINK' })).toHaveAttribute(
    'aria-checked',
    'false',
  );

  // Unified Trading frame: every tab keeps the same page geometry.
  const readPageGeometry = () =>
    page.evaluate(() => {
      const main = document.querySelector('#main') as HTMLElement;
      const layout = main.querySelector('.fa-page.trading-section-layout') as HTMLElement;
      const heading = layout.querySelector('h1') as HTMLElement;
      const tabsRow = layout.querySelector('.fa-tabs') as HTMLElement;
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
    await expect(page.locator('.fa-page.trading-section-layout')).toBeVisible();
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
    expect(geometry.tabsTop - geometry.headingBottom, `${path} title->tabs gap`).toBeGreaterThan(8);
    expect(geometry.nextTop! - geometry.tabsBottom, `${path} tabs->next gap`).toBeGreaterThan(8);
  }

  // Tokens use the compact primary buy button from the mock.
  await page.goto('/trading/tokens');
  await waitLoaded(page);
  const tokenBuy = page
    .getByTestId('token-block-BASED')
    .getByRole('button', { name: 'Купить BASED', exact: true });
  await expect(tokenBuy).toBeVisible();
  await expect(tokenBuy).toHaveClass(/fa-btn/);
  await expect(tokenBuy).toHaveText('Купить');
  const tokenBuySize = await tokenBuy.evaluate((element) => {
    const style = getComputedStyle(element);
    return { width: style.width, height: style.height, radius: style.borderRadius };
  });
  expect(tokenBuySize).toMatchObject({ height: '28px', radius: '8px' });
  expect(parseFloat(tokenBuySize.width)).toBeGreaterThanOrEqual(40);
  await tokenBuy.click();
  await expect(
    page.getByRole('dialog').last().getByRole('heading', { name: 'Создание ордера' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Narrow desktop: mock layout remains aligned and has no horizontal overflow.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/trading');
  await waitLoaded(page);
  await expect(page.locator('.fa-page.trading-section-layout')).toBeVisible();
  await expect(marketTiles).toHaveCount(7);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  const topCards1280 = await topCards.evaluateAll((elements) =>
    elements.map((element) => Math.round(element.getBoundingClientRect().width)),
  );
  expect(topCards1280.every((width) => width > 200)).toBe(true);

  // Mobile: indents stay consistent with Tokens and there is no page overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/trading');
  await waitLoaded(page);
  await expect(page.locator('.fa-page.trading-section-layout')).toBeVisible();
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
  await expect(page.locator('.fa-page.trading-section-layout')).toBeVisible();
  await expect(page.locator('.soft-card.ice.trade-manual-card')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  const mobileBuy = page.getByRole('button', { name: 'Купить BASED', exact: true });
  await mobileBuy.scrollIntoViewIfNeeded();
  await expect(mobileBuy).toBeInViewport();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  const mobileBotsCard = page.locator('.soft-card.lavender.trade-bots-card');
  await expect(mobileBotsCard).toBeVisible();
  const mobileBotsBox = await mobileBotsCard.boundingBox();
  expect(mobileBotsBox).not.toBeNull();
  expect(mobileBotsBox!.x + mobileBotsBox!.width).toBeLessThanOrEqual(390);
  const mobileTiles = page.locator('.fa-market-tile');
  await expect(mobileTiles).toHaveCount(7);
  const mobileTileTops = await mobileTiles.evaluateAll((elements) =>
    elements.map((element) => Math.round(element.getBoundingClientRect().top)),
  );
  expect(new Set(mobileTileTops).size).toBeGreaterThan(1);
  await shot('trading-overview-signal-mobile.png');
  await page
    .getByRole('link', { name: /^Токены/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/trading\/tokens$/);
});
