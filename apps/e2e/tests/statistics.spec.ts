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
  } finally {
    await client.end();
  }
});

test('trading statistics renders the cockpit with presets and charts', async ({ page }) => {
  const email = `playwright-statistics-${Date.now()}@example.com`;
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
  await page.setViewportSize({ width: 1600, height: 1000 });

  const csrf =
    (await page.context().cookies()).find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  const assets = (
    (await (await page.request.get('/api/v1/assets')).json()) as {
      assets: Array<{ id: string; symbol: string; chainCode: string }>;
    }
  ).assets;
  const accounts = (
    (await (await page.request.get('/api/v1/accounts')).json()) as {
      accounts: Array<{ id: string; name: string; type: string }>;
    }
  ).accounts;
  const usdc = assets.find((asset) => asset.symbol === 'USDC' && asset.chainCode === 'bsc');
  const link = assets.find((asset) => asset.symbol === 'LINK' && asset.chainCode === 'bsc');
  const wallet = accounts.find(
    (account) => account.name === 'Tangem BSC' && account.type === 'wallet',
  );
  expect(usdc).toBeDefined();
  expect(link).toBeDefined();
  expect(wallet).toBeDefined();

  const watchlist = await page.request.post('/api/v1/watchlist', {
    headers: { 'x-csrf-token': csrf },
    data: { assetId: link?.id },
  });
  expect([201, 409]).toContain(watchlist.status());

  const headers = { 'x-csrf-token': csrf };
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
    const response = await page.request.get(`/api/v1/trade-groups?assetId=${link?.id}&limit=100`);
    expect(response.ok()).toBeTruthy();
    return (
      (await response.json()) as {
        data: Array<{ id: string; status: string; remainingAmount: string }>;
      }
    ).data;
  }

  async function createTransaction(data: Record<string, unknown>) {
    const response = await page.request.post('/api/v1/transactions', { headers, data });
    expect(response.status(), await response.text()).toBe(201);
  }

  // Previous day: +5 LINK for 100 USDC, sell 2 LINK for 30 USDC -> realized -10.
  await createTransaction({
    type: 'deposit',
    accountId: wallet?.id,
    assetId: usdc?.id,
    amount: '500',
    usdValue: '500',
    occurredAt: yesterdayAt,
  });
  await createTransaction({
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
  await createTransaction({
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
  await createTransaction({
    type: 'deposit',
    accountId: wallet?.id,
    assetId: usdc?.id,
    amount: '1000',
    usdValue: '1000',
    occurredAt: todayAt,
  });
  await createTransaction({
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
  await createTransaction({
    type: 'sell',
    accountId: wallet?.id,
    assetId: link?.id,
    tradeGroupId: todayGroup?.id,
    amount: '4',
    proceedsAssetId: usdc?.id,
    proceedsAmount: '80',
    occurredAt: todayAt,
  });

  await page.goto('/trading');
  await expect(page.getByRole('tab', { name: 'Статистика' })).toBeVisible();
  await page.getByRole('tab', { name: 'Статистика' }).click();
  await expect(page).toHaveURL(/\/trading\/statistics$/);

  const root = page.getByTestId('crypto-statistics');
  await expect(root).toBeVisible();
  await expect(root.getByTestId('statistics-kpi-realized')).toContainText('+10,00');
  await expect(root.getByTestId('statistics-kpi-realized')).toContainText('2 сделки');
  await expect(root.getByTestId('statistics-kpi-net')).toContainText('+10,00');
  await expect(root.getByTestId('statistics-kpi-winrate')).toContainText('50,0%');
  await expect(root.getByTestId('statistics-kpi-profit-factor')).toContainText('2,00');
  await expect(root.getByText('Весь период · сравнение недоступно')).toBeVisible();
  await expect(root.getByText('Эффективность по активам', { exact: true })).toBeVisible();
  await expect(root.getByText('LINK').first()).toBeVisible();
  await expect(root.getByText('33,3% к себестоимости').first()).toBeVisible();
  await expect(root.getByText('−25,0% к себестоимости').first()).toBeVisible();
  await expect(root.locator('.recharts-surface')).toHaveCount(2);
  await expect(root.locator('svg.recharts-surface').first()).toBeVisible();

  for (const label of ['Сегодня', 'Неделя', 'Месяц', 'Текущий год', 'Последний год', 'Всё время']) {
    await expect(root.getByRole('tab', { name: label, exact: true })).toBeVisible();
  }

  // Period filter tabs follow the Tokens/Files chip language and stay in normal flow.
  const periodBar = root.locator('.cs-period-bar');
  await expect
    .poll(() => periodBar.evaluate((element) => getComputedStyle(element).position))
    .toBe('static');
  const allTab = root.getByTestId('statistics-period-all');
  await expect(allTab).toHaveAttribute('role', 'tab');
  await expect(allTab).toHaveAttribute('aria-selected', 'true');
  await expect(allTab).toHaveClass(/rounded-full/);
  await expect(allTab).toHaveClass(/border-emerald-200/);
  await expect(allTab).toHaveClass(/bg-emerald-50/);
  await expect(root.getByTestId('statistics-period-day')).toHaveClass(/rounded-full/);
  await expect(root.getByTestId('statistics-period-day')).toHaveClass(/bg-white/);
  await expect(root.getByText(/Налоги не рассчитываются/)).toHaveCount(0);

  await expect.poll(async () => root.locator('path.cs-lc-bar').count()).toBeGreaterThan(0);

  // Week has two non-empty buckets: today's profit and yesterday's loss.
  const weekResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/reports/statistics?preset=week') &&
      response.status() === 200,
  );
  await root.getByTestId('statistics-period-week').click();
  await weekResponse;
  await expect(root.getByTestId('statistics-period-week')).toHaveAttribute('aria-selected', 'true');
  await expect(root.getByText('Детализация по дням').first()).toBeVisible();
  await expect
    .poll(async () => root.locator('path.cs-lc-bar[fill^="url(#cs-neg"]').count())
    .toBeGreaterThan(0);
  await expect
    .poll(async () => root.locator('path.cs-lc-bar[fill^="url(#cs-pos"]').count())
    .toBeGreaterThan(0);

  // Day compares with yesterday and shows the positive trade return.
  const dayResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/reports/statistics?preset=day') && response.status() === 200,
  );
  await root.getByTestId('statistics-period-day').click();
  await dayResponse;
  await expect(root.getByText('Сравнение с предыдущим периодом')).toBeVisible();
  await expect(root.getByText('Детализация по 4 часам').first()).toBeVisible();
  await expect(root.getByTestId('statistics-kpi-realized')).toContainText('+20,00');
  await expect(root.getByTestId('statistics-kpi-realized')).toContainText('+30,00');
  await expect(root.getByTestId('statistics-kpi-winrate')).toContainText('100,0%');
  await expect(root.getByText('+33,3% к себестоимости').first()).toBeVisible();

  const monthResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/reports/statistics?preset=month') &&
      response.status() === 200,
  );
  await root.getByTestId('statistics-period-month').click();
  await monthResponse;
  await expect(root.getByText('Детализация по 3 дням').first()).toBeVisible();
  await expect(root.getByText('Сравнение с предыдущим периодом')).toBeVisible();

  for (const preset of ['ytd', 'year'] as const) {
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/v1/reports/statistics?preset=${preset}`) &&
        response.status() === 200,
    );
    await root.getByTestId(`statistics-period-${preset}`).click();
    await responsePromise;
    await expect(root.getByTestId(`statistics-period-${preset}`)).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(root.getByText('Детализация по месяцам').first()).toBeVisible();
    await expect(root.locator('.recharts-surface')).toHaveCount(2);
  }

  await root.getByTestId('statistics-period-all').click();
  await expect(root.getByText('Весь период · сравнение недоступно')).toBeVisible();

  await root.getByRole('button', { name: 'Накопленный PL' }).click();
  await expect(root.getByText('Накопленный PL, $')).toBeVisible();
  await expect(root.getByText('Накопленный реализованный PL').first()).toBeVisible();
  // No horizontal overflow on desktop and mobile.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(mobileOverflow).toBeLessThanOrEqual(0);
  await expect(root.getByTestId('statistics-kpi-winrate')).toBeVisible();
  await expect(root.locator('svg.recharts-surface').first()).toBeVisible();
});
