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
  await expect(
    page.getByRole('progressbar', { name: 'Выполнение задач на сегодня' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Задачи на сегодня' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Привычки' })).toBeVisible();
  await expect(
    page.getByRole('progressbar', { name: 'Выполнение задач на сегодня' }),
  ).toBeVisible();
  await expect(page.getByText('Капитал', { exact: true })).toBeVisible();
  await expect(page.getByText('Средний расход', { exact: true })).toBeVisible();
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Тёмная', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Интерфейс и поведение' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Светлая', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.goto('/dashboard');
  await expect(
    page.getByRole('progressbar', { name: 'Выполнение задач на сегодня' }),
  ).toBeVisible();

  const nav = page.getByRole('navigation', { name: 'Основная навигация' });
  for (const label of ['Dashboard', 'Trading', 'Finance', 'Workspace', 'Settings']) {
    await expect(nav.getByRole('link', { name: label })).toBeVisible();
  }
  await expect(nav.getByRole('link', { name: 'Notifications' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Tasks' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Notes' })).toHaveCount(0);

  await page.locator('[data-notification-bell]').click();
  await expect(page.getByRole('button', { name: 'Прочитать все' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Прочитать все' })).toHaveCount(0);

  await page.goto('/trading/orders');
  await expect(page.getByTestId('orders-tab-closed')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Закрытые ордера' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Активные' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Сортировка: По дате' })).toBeVisible();
  await page
    .getByRole('button', { name: /Открыть сделку LINK/ })
    .first()
    .click();
  const orderDrawer = page.getByRole('dialog');
  await expect(orderDrawer.getByRole('heading', { name: /Ордер · LINK/ })).toBeVisible();
  await expect(orderDrawer.getByText('Продаж', { exact: true })).toBeVisible();
  await expect(orderDrawer.getByText('В работе', { exact: true })).toBeVisible();
  await expect(orderDrawer.getByText('Операции сделки')).toHaveCount(0);
  await expect(orderDrawer.getByText('Лоты', { exact: true })).toHaveCount(0);
  await expect(orderDrawer.getByRole('button', { name: 'Продать' })).toHaveCount(0);
  await orderDrawer.getByLabel('Закрыть').click();
  await page.getByTestId('orders-tab-losing').click();
  await expect(page.getByRole('heading', { name: 'Убыточные ордера' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Открыть сделку LINK/ })).toHaveCount(0);
  await page.getByTestId('orders-tab-profitable').click();
  await expect(page.getByRole('heading', { name: 'Прибыльные ордера' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Открыть сделку LINK/ })).toBeVisible();
  await page.getByRole('button', { name: 'Сортировка: По дате' }).click();
  await page.getByRole('menuitemradio', { name: 'По прибыли' }).click();
  await expect(page.getByRole('button', { name: 'Сортировка: По прибыли' })).toBeVisible();
  await page.getByTestId('orders-tab-closed').click();
  await expect(page.getByRole('heading', { name: 'Закрытые ордера' })).toBeVisible();

  await page.goto('/trading/operations');
  await expect(page).toHaveURL(/\/trading\/journal$/);
  await expect(page.getByRole('tab', { name: 'Обмен' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Сортировка: По дате' })).toBeVisible();
  await page.getByRole('tab', { name: 'Пополнение' }).click();
  await expect(page.getByRole('heading', { name: 'Пополнение' })).toBeVisible();
  const depositRow = page.locator('[role="button"]').filter({ hasText: 'Пополнение' }).first();
  await expect(depositRow).toBeVisible();
  await depositRow.click();
  const depositDrawer = page.getByRole('dialog');
  await expect(depositDrawer.getByRole('heading', { name: 'Пополнение' })).toBeVisible();
  await expect(depositDrawer.getByText('Проводки')).toBeVisible();
  await expect(depositDrawer.getByText('Детали')).toBeVisible();
  await expect(depositDrawer.getByText('Проводки')).toHaveCount(1);
  await expect(depositDrawer.getByText('Детали')).toHaveCount(1);
  await depositDrawer.getByLabel('Закрыть').click();
  await expect(page.getByText('Пополнение').first()).toBeVisible();

  await page.goto('/finance/statistics?view=crypto');
  await expect(page.getByRole('tab', { name: 'Крипта' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Итоги за период')).toBeVisible();
  await expect(page.getByRole('button', { name: '12 месяцев' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Всё время' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText('Разбивка по активам')).toHaveCount(0);
  await page.getByRole('button', { name: '30 дней' }).click();
  await expect(page.getByText('Профит-фактор').first()).toBeVisible();
  await expect(page.getByText('Чистые пополнения')).toBeVisible();
  await expect(page.getByText('Чистая прибыль за период')).toHaveCount(0);
  await expect(page.getByText('Реализованный PL по FIFO и ключевые метрики периода.')).toHaveCount(
    0,
  );
  await expect(page.getByText('Последние 12 месяцев выбранного периода.')).toHaveCount(0);
  await expect(page.getByText('PL, сборы, газ и количество операций.')).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Операции' })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Сальдо' })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole('heading', { name: 'Реализованный PL по месяцам' })).toBeVisible();
  const pnlChart = page.getByRole('img', { name: 'Реализованный PL по месяцам' });
  await expect(pnlChart).toBeVisible();
  const pnlPoint = pnlChart.getByRole('button').first();
  await expect(pnlPoint).toBeVisible({ timeout: 15_000 });
  await pnlPoint.hover();
  await expect(page.getByTestId('pnl-tooltip')).toBeVisible();
  await expect(page.getByText('Наведите на месяц')).toHaveCount(0);

  await page.getByRole('button', { name: 'Свой период' }).click();
  await page.getByRole('button', { name: /Начало периода/ }).click();
  await page.getByRole('button', { name: '2026-12-31' }).click();
  await page.getByRole('button', { name: /Конец периода/ }).click();
  await page.getByRole('button', { name: '2026-12-01' }).click();
  await expect(page.getByText('Дата начала не может быть позже даты конца.')).toBeVisible();
  await page
    .getByRole('tablist', { name: 'Разделы статистики' })
    .getByRole('tab', { name: 'Финансы' })
    .click();
  await expect(page.getByText('Средний расход в день')).toBeVisible();

  await page.goto('/trading/sandbox');
  await expect(page.getByRole('tab', { name: 'Песочница' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(
    page.getByRole('navigation', { name: 'Основная навигация' }).getByRole('link', {
      name: 'Песочница',
    }),
  ).toHaveCount(0);

  await page.goto('/trading');
  await expect(page.getByRole('heading', { name: 'Trading' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Обзор' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Портфель по токенам')).toBeVisible();
  await expect(page.getByText('Кол-во').first()).toBeVisible();
  const basedRow = page.getByRole('button', { name: /ордера BASED/ });
  await expect(basedRow.getByRole('button', { name: 'Купить' })).toBeVisible();
  await basedRow.getByRole('button', { name: 'Купить' }).click();
  await expect(page.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await basedRow.click();
  const firstOrder = page.getByRole('button', { name: 'Ордер BASED №1', exact: true });
  const secondOrder = page.getByRole('button', { name: 'Ордер BASED №2', exact: true });
  await expect(firstOrder).toBeVisible();
  await expect(secondOrder).toBeVisible();
  await expect(firstOrder.getByText('Курс покупки')).toBeVisible();
  await expect(firstOrder.getByText('Токены')).toBeVisible();
  await expect(firstOrder.getByText(/^[+-]\d+,\d{2}%$/)).toBeVisible();
  await expect(page.getByText('% всех сделок')).toHaveCount(0);
  await expect(page.getByText('График стоимости')).toHaveCount(0);

  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(firstOrder.getByText('Текущий курс')).toHaveCount(0);
  const buyBox = await basedRow.getByRole('button', { name: 'Купить' }).boundingBox();
  const sellBox = await firstOrder.getByRole('button', { name: 'Продать' }).boundingBox();
  if (!buyBox || !sellBox) throw new Error('Action button is not visible');
  expect(Math.abs(buyBox.x + buyBox.width - (sellBox.x + sellBox.width))).toBeLessThan(2);

  await page.setViewportSize({ width: 1440, height: 900 });
  await firstOrder.getByRole('button', { name: 'Продать' }).click();
  const singleSellDrawer = page.getByRole('dialog').last();
  await expect(singleSellDrawer.getByRole('heading', { name: 'Закрытие ордера' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Продать · 1' })).toHaveCount(0);

  const orderTopBefore = await firstOrder.evaluate(
    (element) =>
      element.getBoundingClientRect().top + (globalThis as unknown as { scrollY: number }).scrollY,
  );
  await firstOrder.click();
  await expect(page.getByRole('button', { name: 'Продать · 1' })).toBeVisible();
  const orderTopSelected = await firstOrder.evaluate(
    (element) =>
      element.getBoundingClientRect().top + (globalThis as unknown as { scrollY: number }).scrollY,
  );
  expect(Math.abs(orderTopSelected - orderTopBefore)).toBeLessThan(1);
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
  expect(
    await sellDrawer
      .locator('[data-drawer-body]')
      .evaluate((element) => element.scrollHeight <= element.clientHeight + 1),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/trading');
  await expect(page.getByRole('tab', { name: 'Ордера' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Журнал' })).toBeVisible();

  await post('/api/v1/watchlist', { assetId: xny?.id });

  await page.goto('/trading');
  await expect(page.getByText('Избранное')).toHaveCount(0);
  await expect(page.getByText('Свободный капитал', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Ручная торговля')).toBeVisible();
  await expect(page.getByText('Рынок сегодня')).toBeVisible();
  await expect(page.getByText('Автоматическая торговля')).toBeVisible();
  await expect(page.getByTestId('pl-today-manual')).toBeVisible();
  await expect(page.getByTestId('pl-today-bots')).toBeVisible();
  await expect(page.getByText('Активные ордера')).toBeVisible();
  await expect(page.getByText('Запущенные роботы')).toBeVisible();
  await page.getByRole('tab', { name: 'Токены', exact: true }).click();
  await expect(page.getByRole('tab', { name: /^Избранное/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByTestId('token-block-BASED').click();
  const basedTokenDrawer = page.getByRole('dialog');
  await expect(basedTokenDrawer.getByText('24ч', { exact: true })).toBeVisible();
  await expect(basedTokenDrawer.getByRole('button', { name: '1д' })).toBeVisible();
  await expect(basedTokenDrawer.getByRole('button', { name: '7д' })).toBeVisible();
  await expect(basedTokenDrawer.getByText('PL за всё время')).toBeVisible();
  await expect(basedTokenDrawer.getByRole('button', { name: 'Купить' })).toBeVisible();
  await basedTokenDrawer.getByRole('button', { name: 'Купить' }).click();
  const tokenOrderDialog = page.getByRole('dialog');
  await expect(tokenOrderDialog.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByTestId('token-block-XNY').getByRole('button', { name: 'Купить' }).click();
  const tradeDialog = page.getByRole('dialog');
  await expect(tradeDialog.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
  await expect(tradeDialog.getByRole('switch', { name: 'Включить Автоматика' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expect(tradeDialog.getByTestId('trade-automation-block')).toHaveCount(0);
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
  await expect(tradeDialog.getByTestId('trade-token-input')).toHaveValue('1');
  await expect(tradeDialog.getByTestId('trade-usd-input')).toHaveValue('2');
  await tradeDialog.getByRole('button', { name: 'Сохранить покупку' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/trading/tokens');
  await expect(page.getByRole('tab', { name: 'Токены', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('button', { name: 'Новый актив' }).click();
  const addTokenDrawer = page.getByRole('dialog');
  await expect(addTokenDrawer.getByRole('heading', { name: 'Добавить токен' })).toBeVisible();
  await expect(addTokenDrawer.getByLabel('Адрес контракта')).toBeVisible();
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
  await watchDialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByTestId('token-block-BASED').click();
  const tokenDrawer = page.getByRole('dialog');
  await expect(tokenDrawer).toHaveAttribute('aria-label', 'Токен BASED');
  await expect(tokenDrawer.getByText('Playwright thesis')).toHaveCount(0);
  await expect(tokenDrawer.getByRole('img', { name: 'BNB Smart Chain' })).toBeVisible();
  await expect(tokenDrawer.getByText('Ссылки')).toHaveCount(0);
  await expect(tokenDrawer.getByText('Инвесторы')).toHaveCount(0);
  await expect(tokenDrawer.getByText('Приоритет')).toHaveCount(0);

  await tokenDrawer.getByRole('button', { name: 'Изменить токен' }).click();
  const editDialog = page.getByRole('dialog');
  await expect(editDialog.getByLabel('Описание')).toHaveCount(0);
  await editDialog.getByLabel('Файл иконки токена').setInputFiles({
    name: 'based-icon.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP4z8DwH4QZYAwAR8oH+WdZbrcAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await expect(editDialog.locator('img[src^="data:image/"]')).toBeVisible();
  await editDialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByTestId('token-block-BASED').click();
  const updatedDrawer = page.getByRole('dialog');
  await expect(updatedDrawer).toHaveAttribute('aria-label', 'Токен BASED');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('img[src^="data:image/"]').first()).toBeVisible();

  await page.goto('/settings/general');
  await expect(page.getByRole('heading', { name: 'Общие настройки' })).toBeVisible();
  await expect(page.getByText('Учёт').first()).toBeVisible();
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
  await manualDialog
    .locator('select')
    .nth(1)
    .selectOption(usdt?.id ?? '');
  await manualDialog.getByLabel('Количество USDT').fill('5');
  await manualDialog.getByLabel('Сколько USD потрачено на токены').fill('5');
  await manualDialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/trading');
  await expect(page.locator('img[src^="data:image/"]').first()).toBeVisible();

  await page.goto('/trading/tokens');
  await page.getByTestId('token-block-BASED').click();
  const drawerToDelete = page.getByRole('dialog');
  await drawerToDelete.getByRole('button', { name: 'Удалить токен' }).click();
  const deleteTokenDialog = page.getByRole('dialog', { name: 'Удалить токен из базы?' });
  await expect(deleteTokenDialog).toBeVisible();
  await deleteTokenDialog.getByRole('button', { name: 'Удалить' }).click();
  await expect(page.getByTestId('token-block-BASED')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Показать архивные токены' })).toHaveCount(0);

  await page.goto('/workspace/tasks');
  await expect(page.getByRole('tab', { name: 'Задачи', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tab', { name: 'Задачи', exact: true }).locator('svg')).toHaveCount(
    1,
  );
  await expect(page.getByPlaceholder('Введите запрос для поиска')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Плитка' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Список' })).toBeVisible();
  await expect(page.getByRole('tab', { name: /^Открытые/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tab', { name: /^Выполненные/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: /^Все задачи/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Сортировка: По изменению' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Новая задача' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Предыдущий месяц' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Следующий месяц' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Сегодня' })).toHaveCount(0);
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
  await expect(page.getByRole('tab', { name: /^Все заметки/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tab', { name: /^С аудио/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: /^С файлами/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Новая заметка' }).first()).toBeVisible();

  await page.goto('/workspace/secrets');
  await expect(page.getByRole('tab', { name: 'Секреты' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByPlaceholder('Мастер-пароль')).toBeVisible();

  await page.goto('/workspace/files');
  await expect(page.getByRole('tab', { name: 'Файлы' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Новый файл' }).first()).toBeVisible();

  await page.goto('/trading/tokens');
  await expect(page.getByRole('tab', { name: 'Токены', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.goto('/finance/statistics?view=crypto');
  await expect(page.getByRole('tab', { name: 'Крипта' })).toHaveAttribute('aria-selected', 'true');

  for (const removed of ['/portfolio', '/statistics', '/tasks']) {
    await page.goto(removed);
    await expect(page.getByText('Страница не найдена')).toBeVisible();
  }
});
