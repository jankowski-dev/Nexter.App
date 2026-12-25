import { expect, test } from '@playwright/test';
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

test.setTimeout(120_000);

test('MVP-1 UI: dashboard, portfolio, trades, watchlist, settings and manual entry', async ({
  page,
}) => {
  const email = `playwright-phase5-${Date.now()}@example.com`;
  await page.setViewportSize({ width: 1440, height: 900 });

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

  const header = page.locator('header');
  await expect(header.getByRole('button', { name: 'Текущий пользователь' })).toHaveCount(0);
  const chainTrigger = header.getByRole('button', { name: /Сеть кошелька: BNB Smart Chain/ });
  await expect(chainTrigger).toBeVisible();
  await chainTrigger.click();
  const chainList = page.getByRole('listbox', { name: 'Сеть кошелька' });
  await expect(chainList.getByRole('option', { name: /BNB Smart Chain/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(chainList.getByRole('option', { name: /Ethereum/ })).toBeVisible();
  await chainList.getByRole('option', { name: /Ethereum/ }).click();
  await expect(header.getByRole('button', { name: /Сеть кошелька: Ethereum/ })).toBeVisible();
  await header.getByRole('button', { name: /Сеть кошелька: Ethereum/ }).click();
  await page
    .getByRole('listbox', { name: 'Сеть кошелька' })
    .getByRole('option', { name: /BNB Smart Chain/ })
    .click();
  await expect(chainTrigger).toBeVisible();
  await expect(header.getByRole('button', { name: 'Подключить' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Светлая тема' })).toHaveCount(0);
  await expect(header.getByRole('button', { name: 'Тёмная тема' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Заблокировать', exact: true })).toHaveCount(0);
  await expect(page.getByText('MVP-1 · BSC/Ethereum')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ Операция' })).toHaveCount(0);

  const cookies = await page.context().cookies();
  const csrf = cookies.find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  const assetsResponse = await page.request.get('/api/v1/assets');
  const assets = (
    (await assetsResponse.json()) as {
      assets: Array<{ id: string; symbol: string; contractAddress: string | null }>;
    }
  ).assets;
  const accountsResponse = await page.request.get('/api/v1/accounts');
  const accounts = (
    (await accountsResponse.json()) as {
      accounts: Array<{ id: string; name: string; type: string }>;
    }
  ).accounts;
  const based = assets.find((asset) => asset.symbol === 'BASED');
  const xny = assets.find((asset) => asset.symbol === 'XNY');
  const link = assets.find((asset) => asset.symbol === 'LINK');
  const usdt = assets.find((asset) => asset.symbol === 'USDT');
  const wallet = accounts.find((account) => account.name === 'Tangem BSC');
  expect(based).toBeDefined();
  expect(xny).toBeDefined();
  expect(link).toBeDefined();
  expect(usdt).toBeDefined();
  expect(wallet).toBeDefined();

  const post = (url: string, data: Record<string, unknown>) =>
    page.request.post(url, { headers: { 'x-csrf-token': csrf }, data });

  const marketDb = new Client({ connectionString: process.env.DATABASE_URL });
  await marketDb.connect();
  try {
    await marketDb.query(
      `insert into market_quotes
        (asset_id, price_usd, change_24h_pct, market_cap_usd, source, fetched_at, changed_at, updated_at)
       values ($1,'2.00','12.4','1500000000','test',now(),now(),now())
       on conflict (asset_id) do update set
         price_usd = excluded.price_usd,
         change_24h_pct = excluded.change_24h_pct,
         market_cap_usd = excluded.market_cap_usd,
         fetched_at = now(),
         changed_at = now(),
         updated_at = now()`,
      [based?.id],
    );
  } finally {
    await marketDb.end();
  }

  await page.request.post(`/api/v1/prices/${based?.id}`, {
    headers: { 'x-csrf-token': csrf },
    data: { priceUsd: '2.00' },
  });
  await post('/api/v1/transactions', {
    type: 'deposit',
    accountId: wallet?.id,
    assetId: usdt?.id,
    amount: '1000',
    usdValue: '1000',
  });
  await post('/api/v1/watchlist', { assetId: based?.id });
  const watchlistResponse = await page.request.get('/api/v1/watchlist');
  const watchlistBody = (await watchlistResponse.json()) as {
    data: Array<{ id: string; asset: { symbol: string } }>;
  };
  const basedWatchlist = watchlistBody.data.find((entry) => entry.asset.symbol === 'BASED');
  expect(basedWatchlist).toBeDefined();
  for (const days of [1, 7]) {
    const chart = await page.request.get(
      `/api/v1/watchlist/${basedWatchlist?.id}/chart?days=${days}`,
    );
    expect(chart.status()).toBe(200);
    const chartBody = (await chart.json()) as { granularity?: string };
    expect(['hour', 'day']).toContain(chartBody.granularity);
  }
  await post('/api/v1/transactions', {
    type: 'buy',
    accountId: wallet?.id,
    assetId: based?.id,
    amount: '100',
    quoteAssetId: usdt?.id,
    quoteAmount: '100',
  });
  await post('/api/v1/transactions', {
    type: 'sell',
    accountId: wallet?.id,
    assetId: based?.id,
    amount: '40',
    proceedsAssetId: usdt?.id,
    proceedsAmount: '100',
    usdValue: '100',
  });
  await post('/api/v1/transactions', {
    type: 'buy',
    accountId: wallet?.id,
    assetId: based?.id,
    amount: '10',
    quoteAssetId: usdt?.id,
    quoteAmount: '10',
  });
  await post('/api/v1/transactions', {
    type: 'income',
    accountId: wallet?.id,
    assetId: usdt?.id,
    amount: '10',
    usdValue: '10',
  });
  await post('/api/v1/transactions', {
    type: 'adjustment',
    accountId: wallet?.id,
    assetId: usdt?.id,
    amount: '5',
    usdValue: '5',
    reason: 'Playwright adjustment',
  });
  await page.request.post(`/api/v1/prices/${link?.id}`, {
    headers: { 'x-csrf-token': csrf },
    data: { priceUsd: '1.00' },
  });
  await page.request.post('/api/v1/watchlist', {
    headers: { 'x-csrf-token': csrf },
    data: { assetId: link?.id },
  });
  expect(
    (
      await post('/api/v1/transactions', {
        type: 'buy',
        accountId: wallet?.id,
        assetId: link?.id,
        amount: '10',
        quoteAssetId: usdt?.id,
        quoteAmount: '10',
      })
    ).status(),
  ).toBe(201);
  const linkGroups = (await (
    await page.request.get(`/api/v1/trade-groups?assetId=${link?.id}&view=active`)
  ).json()) as { data: Array<{ id: string }> };
  expect(linkGroups.data[0]?.id).toBeTruthy();
  expect(
    (
      await post('/api/v1/transactions', {
        type: 'sell',
        accountId: wallet?.id,
        assetId: link?.id,
        tradeGroupId: linkGroups.data[0]?.id,
        amount: '10',
        proceedsAssetId: usdt?.id,
        proceedsAmount: '12',
        usdValue: '12',
      })
    ).status(),
  ).toBe(201);

  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Капитал', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Задачи на сегодня' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Задачи на сегодня' })).toBeVisible();
  await expect(page.getByText('Совокупный капитал')).toBeVisible();
  await expect(page.getByText('Средний расход', { exact: true })).toHaveCount(0);
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Signal Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Интерфейс', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal');
  await page.getByRole('button', { name: 'Signal', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal');
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Капитал', exact: true })).toBeVisible();

  const nav = page.getByRole('navigation', { name: 'Основная навигация' });
  for (const label of ['Dashboard', 'Trading', 'Finance', 'Workspace', 'Settings']) {
    await expect(nav.getByRole('link', { name: label })).toBeVisible();
  }
  await expect(nav.getByRole('link', { name: 'Notifications' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Tasks' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Notes' })).toHaveCount(0);

  await page.locator('[data-notification-bell]').click();
  await expect(page.getByRole('button', { name: 'Прочитать все' }).last()).toBeVisible();
  await page.keyboard.press('Escape');

  // Orders: single mock list with pills, row details and the order card drawer.
  await page.goto('/trading/orders');
  await expect(page.getByRole('heading', { name: 'Ордера', exact: true })).toBeVisible();
  for (const label of ['Все', 'Активные', 'Закрытые', 'Убыточные', 'Прибыльные']) {
    await expect(
      page
        .locator('.fa-pill')
        .filter({ hasText: new RegExp(`^${label}`) })
        .first(),
    ).toBeVisible();
  }
  const linkOrderRow = page.locator('.fa-list-row').filter({ hasText: 'LINK' }).first();
  await expect(linkOrderRow).toBeVisible();
  await linkOrderRow.getByRole('button', { name: 'Детали' }).click();
  await expect(linkOrderRow.getByRole('button', { name: 'Скрыть' })).toBeVisible();
  await linkOrderRow.getByRole('button', { name: 'Открыть карточку ордера' }).click();
  const orderDrawer = page.locator('.drawer-panel');
  await expect(orderDrawer).toBeVisible();
  await expect(orderDrawer).toContainText('LINK');
  await orderDrawer.getByLabel('Закрыть').click();
  await expect(page.locator('.drawer-panel')).toHaveCount(0);
  await page
    .locator('.fa-pill')
    .filter({ hasText: /^Убыточные/ })
    .click();
  await expect(page.locator('.fa-pill').filter({ hasText: /^Убыточные/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.fa-list-row').filter({ hasText: 'LINK' })).toHaveCount(0);
  await page
    .locator('.fa-pill')
    .filter({ hasText: /^Прибыльные/ })
    .click();
  await expect(page.locator('.fa-list-row').filter({ hasText: 'LINK' }).first()).toBeVisible();
  await page
    .locator('.fa-pill')
    .filter({ hasText: /^Закрытые/ })
    .click();
  await expect(page.locator('.fa-list-row').filter({ hasText: 'LINK' }).first()).toBeVisible();

  // Trading journal: mock list, pills, detail modal and manual operation.
  await page.goto('/trading/operations');
  await expect(page).toHaveURL(/\/trading\/journal$/);
  await expect(page.getByRole('heading', { name: 'Журнал', exact: true })).toBeVisible();
  await expect(page.getByLabel('Сортировка журнала')).toBeVisible();
  const journalPill = (label: string) =>
    page
      .locator('.fa-pill')
      .filter({ hasText: new RegExp(`^${label}`) })
      .first();
  await journalPill('Пополнение').click();
  await expect(journalPill('Пополнение')).toHaveAttribute('aria-pressed', 'true');
  const depositRow = page.locator('.fa-list-row').filter({ hasText: 'Пополнение' }).first();
  await expect(depositRow).toBeVisible();
  await depositRow.click();
  const depositModal = page.locator('.overlay .modal').filter({ hasText: 'Проводки' });
  await expect(depositModal).toBeVisible();
  await expect(depositModal.getByText('Проводки', { exact: true })).toHaveCount(1);
  await depositModal.locator('.modal-x').click();
  await expect(depositModal).toHaveCount(0);

  // Crypto statistics: mock pills and KPI cards.
  await page.goto('/finance/statistics?view=crypto');
  await expect(page).toHaveURL(/\/trading\/statistics$/);
  const cryptoStats = page.getByTestId('crypto-statistics');
  await expect(cryptoStats).toBeVisible({ timeout: 15_000 });
  await expect(cryptoStats.getByTestId('statistics-period-all')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(cryptoStats.locator('.fa-kpi')).toHaveCount(8);
  await cryptoStats.getByTestId('statistics-period-week').click();
  await expect(cryptoStats.getByTestId('statistics-period-week')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // Finance statistics: default year preset and period pills.
  await page.goto('/finance/statistics');
  await expect(page.getByTestId('finance-stats-period-year')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByTestId('finance-stats-period-month').click();
  await expect(page.getByTestId('finance-stats-period-month')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByText('Средний расход / день')).toBeVisible();

  await page.goto('/trading/sandbox');
  await expect(page.getByRole('heading', { name: 'Песочница', exact: true })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', {
      name: 'Песочница',
    }),
  ).toHaveCount(0);

  // Trading overview: literal mock cards, positions and order actions.
  await page.goto('/trading');
  await expect(page.getByRole('heading', { name: 'Обзор', exact: true })).toBeVisible();
  await expect(page.locator('.fa-tab.active')).toHaveText(/Обзор/);
  await expect(page.locator('.soft-card.ice.trade-manual-card')).toContainText('Ручная торговля');
  await expect(page.locator('.fa-pos-panel')).toBeVisible();
  await expect(page.locator('.fa-pos-row.head')).toContainText('Количество');
  const basedRow = page.getByTestId('command-position-BASED');
  await expect(basedRow).toBeVisible();
  await expect(basedRow.getByRole('button', { name: 'Купить BASED', exact: true })).toBeVisible();
  await basedRow.getByRole('button', { name: 'Купить BASED', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const basedRowToggle = basedRow.getByRole('button', { name: 'Раскрыть ордера BASED' });
  await basedRowToggle.click();
  const firstOrder = page.getByRole('button', { name: 'Ордер BASED №1', exact: true });
  const secondOrder = page.getByRole('button', { name: 'Ордер BASED №2', exact: true });
  await expect(firstOrder).toBeVisible();
  await expect(secondOrder).toBeVisible();
  await expect(firstOrder).toContainText('Средняя');
  await expect(firstOrder).toContainText('Кол-во');
  await expect(page.getByText('% всех сделок')).toHaveCount(0);
  await expect(page.getByText('График стоимости')).toHaveCount(0);

  await firstOrder.getByRole('button', { name: 'Закрыть ордер BASED №1', exact: true }).click();
  const singleSellDrawer = page.getByRole('dialog').last();
  await expect(singleSellDrawer.getByRole('heading', { name: 'Закрытие ордера' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Продать · 1' })).toHaveCount(0);

  await firstOrder.click();
  await expect(page.getByRole('button', { name: 'Продать · 1' })).toBeVisible();
  await firstOrder.click();
  await expect(page.getByRole('button', { name: 'Продать · 1' })).toHaveCount(0);

  await firstOrder.click();
  await secondOrder.click({ modifiers: ['Shift'] });
  await expect(page.getByRole('button', { name: 'Продать · 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Продать · 2' }).click();
  const sellDrawer = page.getByRole('dialog').last();
  await expect(sellDrawer.getByRole('heading', { name: 'Закрытие 2 ордеров' })).toBeVisible();
  await expect(sellDrawer.getByTestId('trade-data-panel')).toContainText('Текущая сделка');
  await expect(sellDrawer.getByTestId('trade-token-input')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await post('/api/v1/watchlist', { assetId: xny?.id });
  await page.goto('/trading');
  await expect(page.locator('.fin-cap-card.trade-cap-card')).toBeVisible();
  await expect(page.locator('.soft-card.ice.trade-manual-card')).toContainText('Активных ордеров');
  await expect(page.locator('.soft-card.lavender.trade-bots-card')).toContainText('за всё время');
  await expect(page.locator('.fa-market-tile').first()).toBeVisible();
  await page.getByRole('link', { name: /^Токены/ }).click();
  await expect(page).toHaveURL(/\/trading\/tokens$/);
  await expect(page.locator('.fa-pill').filter({ hasText: /^Избранное/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByTestId('token-block-BASED').click();
  const basedTokenDrawer = page.getByRole('dialog');
  await expect(basedTokenDrawer).toBeVisible();
  await expect(basedTokenDrawer.getByText('PL за всё время')).toBeVisible();
  await expect(basedTokenDrawer.getByRole('button', { name: 'Купить' })).toBeVisible();
  await basedTokenDrawer.getByRole('button', { name: 'Купить' }).click();
  const tokenOrderDialog = page.getByRole('dialog').last();
  await expect(tokenOrderDialog.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page
    .getByTestId('token-block-XNY')
    .getByRole('button', { name: /^Купить/ })
    .click();
  const tradeDialog = page.getByRole('dialog');
  await expect(tradeDialog.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
  await tradeDialog.getByRole('button', { name: 'Переключить на ручной режим' }).click();
  const manualOrderForm = tradeDialog.locator('#manual-order-form');
  await expect(manualOrderForm).toBeVisible();
  await expect(tradeDialog.getByTestId('trade-source-select')).toContainText('USDT');
  await manualOrderForm
    .locator('select')
    .nth(0)
    .selectOption(wallet?.id ?? '');
  await tradeDialog.getByTestId('trade-token-input').fill('1');
  await tradeDialog.getByTestId('trade-usd-input').fill('2');
  await tradeDialog.getByRole('button', { name: 'Сохранить покупку' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Tokens: add drawer, edit drawer without legacy description/tag fields, icon upload and delete.
  await page.goto('/trading/tokens');
  await expect(page.locator('.fa-tab.active')).toHaveText(/Токены/);
  await page.getByRole('button', { name: 'Новый актив' }).click();
  const addTokenDrawer = page.getByRole('dialog');
  await expect(addTokenDrawer.getByRole('heading', { name: 'Добавить токен' })).toBeVisible();
  await addTokenDrawer.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByTestId('token-block-BASED').click();
  const existingTokenDrawer = page.getByRole('dialog');
  await expect(existingTokenDrawer).toHaveAttribute('aria-label', 'Токен BASED');
  await existingTokenDrawer.getByRole('button', { name: 'Изменить токен' }).click();
  const watchDialog = page.getByRole('dialog');
  await expect(watchDialog.getByLabel('Описание')).toHaveCount(0);
  await expect(watchDialog.getByText('Группы', { exact: true })).toHaveCount(0);
  await expect(watchDialog.getByLabel('Теги (через запятую)')).toHaveCount(0);
  await expect(watchDialog.getByLabel('Twitter / X')).toHaveCount(0);
  await expect(watchDialog.getByLabel('Инвесторы (через запятую)')).toHaveCount(0);
  await expect(watchDialog.getByLabel('Приоритет')).toHaveCount(0);
  await expect(watchDialog.getByRole('button', { name: 'Загрузить' })).toBeVisible();
  await watchDialog.locator('input[aria-label="Файл иконки токена"]').setInputFiles({
    name: 'based-icon.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP4z8DwH4QZYAwAR8oH+WdZbrcAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await watchDialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/settings/general');
  await expect(page.getByRole('heading', { name: 'Общие', exact: true })).toBeVisible();
  await page.getByLabel('Часовой пояс (IANA)').fill('Europe/Moscow');
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await page.reload();
  await expect(page.getByLabel('Часовой пояс (IANA)')).toHaveValue('Europe/Moscow');

  await page.goto('/settings/export');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV' }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('transactions');

  await page.goto('/trading/operations');
  await page.getByRole('button', { name: 'Новая операция' }).click();
  const manualDialog = page.getByRole('dialog');
  await expect(manualDialog.getByRole('heading', { name: 'Новая операция' })).toBeVisible();
  await manualDialog.getByRole('button', { name: 'Пополнение' }).click();
  await manualDialog
    .locator('select')
    .nth(0)
    .selectOption(wallet?.id ?? '');
  await manualDialog.getByRole('button', { name: 'Актив' }).click();
  await manualDialog.getByRole('option', { name: /USDT/ }).click();
  await manualDialog.getByLabel('Количество USDT').fill('5');
  await manualDialog.getByLabel('Сколько USD потрачено на токены').fill('5');
  await manualDialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/trading/tokens');
  await page.getByTestId('token-block-BASED').click();
  const drawerToDelete = page.getByRole('dialog');
  await drawerToDelete.getByRole('button', { name: 'Удалить токен' }).click();
  const deleteTokenDialog = page.getByRole('dialog', { name: 'Удалить токен из базы?' });
  await expect(deleteTokenDialog).toBeVisible();
  await deleteTokenDialog.getByRole('button', { name: 'Удалить' }).click();
  await expect(page.getByTestId('token-block-BASED')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Показать архивные токены' })).toHaveCount(0);

  // Workspace: mock tabs, filters, view toggles and states.
  await page.goto('/workspace/tasks');
  await expect(page.getByRole('tab', { name: 'Задачи', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByLabel('Поиск по рабочему пространству')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Плитка' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Список' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Фильтр: Открытые/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Сортировка:/ })).toBeVisible();
  await page.getByRole('button', { name: /^Фильтр:/ }).click();
  for (const label of ['Открытые', 'Выполненные', 'Все задачи']) {
    await expect(page.getByRole('menuitemradio', { name: new RegExp(`^${label}`) })).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Новая задача' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Предыдущий месяц' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Следующий месяц' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Сегодня' })).toBeVisible();
  await page.getByRole('button', { name: 'Список' }).click();
  await expect(page.getByRole('button', { name: 'Список' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('tab', { name: 'Заметки', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Заметки', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('button', { name: /^Фильтр: Все/ })).toBeVisible();
  await page.getByRole('button', { name: /^Фильтр:/ }).click();
  await expect(page.getByRole('menuitemradio', { name: /^С аудио/ })).toBeVisible();
  await expect(page.getByRole('menuitemradio', { name: /^С файлами/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Новая заметка' }).first()).toBeVisible();

  await page.goto('/workspace/secrets');
  await expect(page.getByRole('tab', { name: 'Секреты', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByPlaceholder('Мастер-пароль')).toBeVisible();

  await page.goto('/workspace/files');
  await expect(page.getByRole('tab', { name: 'Файлы', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Новый файл' }).first()).toBeVisible();

  await page.goto('/trading/tokens');
  await expect(page.locator('.fa-tab.active')).toHaveText(/Токены/);
  await page.goto('/finance/statistics?view=crypto');
  await expect(page).toHaveURL(/\/trading\/statistics$/);
  await expect(page.getByTestId('crypto-statistics')).toBeVisible({ timeout: 15_000 });

  for (const removed of ['/portfolio', '/statistics', '/tasks']) {
    await page.goto(removed);
    await expect(page.getByText('Страница не найдена')).toBeVisible();
  }
});
