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

test('manual buy, partial sell, income, adjustment, trade detail and export through the UI', async ({
  page,
}) => {
  const email = `playwright-manual-${Date.now()}@example.com`;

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
  const based = assets.find((asset) => asset.symbol === 'BASED' && asset.chainCode === 'bsc');
  const usdt = assets.find((asset) => asset.symbol === 'USDT' && asset.chainCode === 'bsc');
  const wallet = accounts.find(
    (account) => account.name === 'Tangem BSC' && account.type === 'wallet',
  );
  expect(based).toBeDefined();
  expect(usdt).toBeDefined();
  expect(wallet).toBeDefined();

  await page.request.post(`/api/v1/prices/${based?.id}`, {
    headers: { 'x-csrf-token': csrf },
    data: { priceUsd: '2.00' },
  });
  await page.request.post('/api/v1/transactions', {
    headers: { 'x-csrf-token': csrf },
    data: {
      type: 'deposit',
      accountId: wallet?.id,
      assetId: usdt?.id,
      amount: '1000',
      usdValue: '1000',
    },
  });

  async function openBuyDrawer() {
    await page.goto('/trading/tokens');
    await page.getByTestId('token-block-BASED').getByRole('button', { name: 'Купить' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Переключить на ручной режим' }).click();
    await expect.poll(() => page.evaluate('document.body.style.overflow')).toBe('hidden');
    return dialog;
  }

  async function openOperation(mode: 'Корректировка' | 'Пополнение' | 'Вывод') {
    await page.goto('/trading/operations');
    await page.getByRole('button', { name: 'Новая операция' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Новая операция' })).toBeVisible();
    await dialog.getByRole('button', { name: mode }).click();
    return dialog;
  }

  // Manual buy through the buy order modal.
  await page.request.post('/api/v1/watchlist', {
    headers: { 'x-csrf-token': csrf },
    data: { assetId: based?.id },
  });
  let dialog = await openBuyDrawer();
  const manualForm = dialog.locator('#manual-order-form');
  await expect(dialog.getByTestId('trade-source-select')).toContainText('USDT');
  await manualForm
    .locator('select')
    .nth(0)
    .selectOption(wallet?.id ?? '');
  await dialog.getByRole('switch', { name: 'Включить Автоматика' }).click();
  await dialog.getByTestId('trade-take-profit-input').fill('10');
  await dialog.getByTestId('trade-stop-loss-input').fill('5');
  await dialog.getByTestId('trade-usd-input').fill('200');
  await expect(dialog.getByTestId('trade-token-input')).toHaveValue('100');
  await dialog.getByRole('button', { name: 'Сохранить покупку' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate('document.body.style.overflow')).toBe('');

  // Adjustment lives in the unified manual operation dialog.
  dialog = await openOperation('Корректировка');
  await dialog
    .locator('select')
    .nth(0)
    .selectOption(wallet?.id ?? '');
  await dialog.getByRole('button', { name: 'Актив' }).click();
  await dialog.getByRole('option', { name: /USDT/ }).click();
  await dialog.getByLabel('Количество USDT').fill('5');
  await dialog.getByLabel('USD-стоимость').fill('5');
  await dialog.getByLabel('Причина').fill('Playwright adjustment');
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Deposit and withdrawal use the same operation dialog.
  dialog = await openOperation('Пополнение');
  await dialog
    .locator('select')
    .nth(0)
    .selectOption(wallet?.id ?? '');
  await dialog.getByRole('button', { name: 'Актив' }).click();
  await dialog.getByRole('option', { name: /USDT/ }).click();
  await dialog.getByLabel('Количество USDT').fill('50');
  await dialog.getByLabel('Сколько USD потрачено на токены').fill('50');
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  dialog = await openOperation('Вывод');
  await dialog
    .locator('select')
    .nth(0)
    .selectOption(wallet?.id ?? '');
  await dialog.getByRole('button', { name: 'Актив' }).click();
  await dialog.getByRole('option', { name: /USDT/ }).click();
  await dialog.getByLabel('Количество USDT').fill('10');
  await dialog.getByLabel('Сколько USD получено').fill('10');
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const journalPill = (label: string) =>
    page.locator('.fa-pill').filter({ hasText: label }).first();
  await journalPill('Пополнение').click();
  await expect(journalPill('Пополнение')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Пополнение', { exact: true }).first()).toBeVisible();
  await journalPill('Вывод').click();
  await expect(journalPill('Вывод')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Вывод', { exact: true }).first()).toBeVisible();

  // The trade journal opens the sell drawer; the order detail is summary-only now.
  await page.goto('/trading');
  const basedRow = page.getByRole('button', { name: /ордера BASED/ });
  await basedRow.click();
  const basedOrder = page.getByRole('button', { name: 'Ордер BASED №1', exact: true });
  // UI 2.0 order rows expose the sell action as «Закрыть» (opens the close-order drawer).
  const sellOrderButton = basedOrder.getByRole('button', {
    name: 'Закрыть ордер BASED №1',
    exact: true,
  });
  await sellOrderButton.click();
  let sellDrawer = page.getByRole('dialog');
  await expect(sellDrawer.getByRole('heading', { name: 'Закрытие ордера' })).toBeVisible();
  const sellPanel = sellDrawer.getByTestId('trade-data-panel');
  await expect(sellPanel).toContainText('Текущая сделка');
  await expect(sellPanel).toContainText('Тейки и стоп');
  await expect(sellPanel).toContainText('+10% / −5%');
  await expect(sellDrawer.getByRole('switch', { name: 'Включить Автоматика' })).toHaveCount(0);
  await expect(sellDrawer.getByTestId('trade-token-input')).toHaveValue('100');
  // Partial manual sell from the selected trade.
  await sellDrawer.getByRole('button', { name: 'Переключить на ручной режим' }).click();
  const firstManualForm = sellDrawer.locator('#manual-order-form');
  await expect(firstManualForm).toBeVisible();
  await expect(sellDrawer.getByTestId('trade-source-select')).toContainText('USDT');
  await firstManualForm
    .locator('select')
    .nth(0)
    .selectOption(wallet?.id ?? '');
  const sellTokenInput = sellDrawer.getByTestId('trade-token-input');
  const sellUsdInput = sellDrawer.getByTestId('trade-usd-input');
  await sellTokenInput.fill('999');
  await expect(sellDrawer.getByText(/Нельзя продать больше остатка/).first()).toBeVisible();
  await sellDrawer.getByRole('button', { name: 'Сохранить продажу' }).click();
  await expect(sellDrawer.getByText(/Нельзя продать больше остатка/).first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await sellTokenInput.fill('40');
  await expect(sellUsdInput).toHaveValue('80');
  await sellDrawer.getByRole('button', { name: 'Сохранить продажу' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await sellOrderButton.click();
  sellDrawer = page.getByRole('dialog');
  await expect(sellDrawer.getByText('60 BASED', { exact: true }).first()).toBeVisible();
  await sellDrawer.getByRole('button', { name: 'Переключить на ручной режим' }).click();
  const secondManualForm = sellDrawer.locator('#manual-order-form');
  await expect(secondManualForm).toBeVisible();
  await expect(sellDrawer.getByTestId('trade-source-select')).toContainText('USDT');
  await secondManualForm
    .locator('select')
    .nth(0)
    .selectOption(wallet?.id ?? '');
  await sellDrawer.getByTestId('trade-token-input').fill('10');
  await expect(sellDrawer.getByTestId('trade-usd-input')).toHaveValue('20');
  await sellDrawer.getByRole('button', { name: 'Сохранить продажу' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await sellOrderButton.click();
  sellDrawer = page.getByRole('dialog');
  await expect(sellDrawer.getByText('50 BASED', { exact: true }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Manual exchange records a swap operation and appears in the journal.
  await page.goto('/trading/operations');
  await page.getByRole('button', { name: 'Новая операция' }).click();
  const exchangeDialog = page.getByRole('dialog');
  await exchangeDialog.getByRole('button', { name: 'Отдаю' }).click();
  await exchangeDialog.getByRole('option', { name: /BASED/ }).click();
  await exchangeDialog.getByRole('button', { name: 'Получаю' }).click();
  await exchangeDialog.getByRole('option', { name: /USDT/ }).click();
  await exchangeDialog.getByLabel('Количество BASED').fill('1');
  await exchangeDialog.getByLabel('Количество USDT').fill('2');
  await exchangeDialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await journalPill('Обмен').click();
  await expect(journalPill('Обмен')).toHaveAttribute('aria-pressed', 'true');
  const exchangeRow = page.getByText('Обмен', { exact: true }).first();
  await expect(exchangeRow).toBeVisible();
  await expect(page.getByText(/BASED/).first()).toBeVisible();
  await page.getByLabel('Сортировка журнала').selectOption('date_asc');
  await expect(page.getByLabel('Сортировка журнала')).toHaveValue('date_asc');
  await page.getByLabel('Сортировка журнала').selectOption('date_desc');
  await journalPill('Все').click();
  await expect(page.locator('.fa-list-row').filter({ hasText: 'Покупка' }).first()).toBeVisible();

  // Audit page shows the mutations created above.
  await page.goto('/settings/audit');
  await expect(page.getByRole('heading', { name: 'Аудит' })).toBeVisible();
  await expect(page.getByText('accounting.transaction_created').first()).toBeVisible();

  // JSON export downloads a real file.
  await page.goto('/settings/export');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'JSON' }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('transactions');
  expect(download.suggestedFilename()).toContain('.json');

  await page.goto('/settings/ai');
  await page.getByLabel('API-ключ').fill('sk-test-e2e-only');
  await page.getByLabel('Включить ИИ-модуль').check();
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Ключ сохранён')).toBeVisible();
  await expect(page.getByText('Модуль включён')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Проверить подключение' })).toBeEnabled();
});
