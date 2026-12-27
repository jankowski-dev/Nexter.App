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
  const email = `playwright-owner-batch-${Date.now()}@example.com`;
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

test('owner batch: finance modal concepts, capital settings, journal entry drawer and asset picker', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const shotsDir = process.env.UI2_SHOTS_DIR;
  if (shotsDir) mkdirSync(shotsDir, { recursive: true });
  const shot = async (name: string) => {
    if (shotsDir) await page.screenshot({ path: join(shotsDir, name), fullPage: false });
  };

  const cookies = await page.context().cookies();
  const csrf = cookies.find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  const post = (url: string, data: Record<string, unknown>) =>
    page.request.post(url, { headers: { 'x-csrf-token': csrf }, data });

  const accounts = (await (await page.request.get('/api/v1/accounts')).json()) as {
    accounts: Array<{ id: string; name: string; chainId: string | null }>;
  };
  const wallet = accounts.accounts.find((account) => account.name === 'Tangem BSC');
  expect(wallet).toBeDefined();

  // Finance accounts/categories seed
  const card = await post('/api/v1/finance/accounts', {
    name: 'Карта',
    kind: 'card',
    currency: 'BYN',
    openingBalance: '100',
    openingDate: '2026-05-27',
    fxRate: '1',
  });
  expect(card.status()).toBe(201);
  const investment = await post('/api/v1/finance/accounts', {
    name: 'Инвестиционный',
    kind: 'investment',
    currency: 'BYN',
    openingBalance: '5000',
    openingDate: '2026-05-27',
    fxRate: '1',
  });
  expect(investment.status()).toBe(201);
  const cash = await post('/api/v1/finance/accounts', {
    name: 'Наличные',
    kind: 'cash',
    currency: 'BYN',
    openingBalance: '250',
    openingDate: '2026-05-27',
    fxRate: '1',
  });
  expect(cash.status()).toBe(201);
  await post('/api/v1/finance/categories', { name: 'Доход', kind: 'income' });
  await post('/api/v1/finance/categories', { name: 'Продукты', kind: 'expense' });

  // Trading seed: buy BASED so the journal has an existing operation.
  const assets = (await (await page.request.get('/api/v1/assets')).json()) as {
    assets: Array<{ id: string; symbol: string; chainId: string }>;
  };
  const bySymbol = new Map(
    assets.assets
      .filter((asset) => asset.chainId === wallet!.chainId)
      .map((asset) => [asset.symbol, asset]),
  );
  const usdt = bySymbol.get('USDT');
  const based = bySymbol.get('BASED');
  expect(usdt).toBeDefined();
  expect(based).toBeDefined();
  await post(`/api/v1/prices/${usdt!.id}`, { priceUsd: '1.00' });
  await post('/api/v1/watchlist', { assetId: based!.id });
  await post('/api/v1/transactions', {
    type: 'deposit',
    accountId: wallet!.id,
    assetId: usdt!.id,
    amount: '500',
    usdValue: '500',
  });
  await post(`/api/v1/prices/${based!.id}`, { priceUsd: '2.00' });
  const buy = await post('/api/v1/transactions', {
    type: 'buy',
    accountId: wallet!.id,
    assetId: based!.id,
    amount: '50',
    quoteAssetId: usdt!.id,
    quoteAmount: '100',
  });
  expect(buy.status(), await buy.text()).toBe(201);

  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');

  // Finance overview: real totals and the primary create action.
  await page.goto('/finance');
  await waitLoaded(page);
  await expect(page.locator('.capital-card')).toContainText('5 350,00');
  await expect(page.getByRole('button', { name: 'Новая операция' })).toBeVisible();
  await expect(page.locator('.recent-card')).toHaveCount(0);
  await expect(page.locator('.totals-strip')).toHaveCount(0);
  await expect(page.locator('.fx-note')).toHaveCount(0);
  await page.waitForTimeout(200);
  await shot('finance-overview-ui2.png');

  // Finance operation modal (expense) in the airy mock modal shell.
  await page.getByRole('button', { name: 'Новая операция' }).click();
  const operationModal = page.locator('.modal.fin-operation-modal');
  await expect(operationModal).toBeVisible();
  await expect(operationModal.getByLabel('Сумма')).toBeVisible();
  await operationModal.getByRole('button', { name: /^Категория:/ }).click();
  await expect(operationModal.getByRole('listbox', { name: 'Категории' })).toBeVisible();
  await operationModal.getByRole('option', { name: /Продукты/ }).click();
  await expect(operationModal.getByRole('button', { name: 'Категория: Продукты' })).toBeVisible();
  await page.waitForTimeout(150);
  await shot('finance-modal-operation-ui2.png');

  await operationModal.getByRole('tab', { name: 'Перевод', exact: true }).click();
  await expect(operationModal.getByLabel('Откуда', { exact: true })).toBeVisible();
  await expect(operationModal.getByLabel('Куда', { exact: true })).toBeVisible();
  await page.waitForTimeout(150);
  await shot('finance-modal-transfer-ui2.png');
  await page.keyboard.press('Escape');
  await expect(operationModal).toHaveCount(0);

  // Finance accounts: new account modal.
  await page.goto('/finance/accounts');
  await waitLoaded(page);
  await expect(page.locator('.accounts-summary')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Новая операция' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Новый счёт' }).click();
  const accountModal = page.locator('.fin-account-modal');
  await expect(accountModal).toBeVisible();
  await expect(accountModal.getByLabel('Название счёта')).toBeVisible();
  await expect(accountModal.locator('.m-kind-tile.active')).toContainText('Карта');
  await expect(accountModal.getByRole('button', { name: 'BYN', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.waitForTimeout(150);
  await shot('finance-modal-account-ui2.png');
  await page.keyboard.press('Escape');
  await expect(accountModal).toHaveCount(0);

  await page.getByRole('button', { name: 'Получить кредит' }).first().click();
  const creditModal = page.locator('.fin-credit-modal');
  await expect(creditModal).toBeVisible();
  await expect(creditModal.getByRole('tab', { name: 'Новый кредит' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.waitForTimeout(150);
  await shot('finance-modal-credit-ui2.png');
  await page.keyboard.press('Escape');
  await expect(creditModal).toHaveCount(0);

  // Category modal: create a category with a mock swatch.
  await page.getByTestId('finance-categories-tab').click();
  await page.getByRole('button', { name: 'Новая категория' }).first().click();
  const categoryModal = page.locator('.fin-category-modal');
  await expect(categoryModal).toBeVisible();
  await categoryModal.getByLabel('Название категории').fill('Кафе');
  await categoryModal
    .getByRole('button', { name: /^Цвет #/ })
    .nth(1)
    .click();
  await expect(categoryModal.getByLabel('Название категории')).toHaveValue('Кафе');
  await page.waitForTimeout(150);
  await shot('finance-modal-category-ui2.png');
  await categoryModal.getByRole('button', { name: 'Создать категорию' }).click();
  await expect(categoryModal).toHaveCount(0);
  await expect(page.getByText('Кафе').first()).toBeVisible();

  // Capital settings block in Settings → Finance.
  await page.goto('/settings/finance');
  await waitLoaded(page);
  const capitalSwitch = page.getByRole('switch', {
    name: 'Учитывать счёт Инвестиционный в капитале',
  });
  await capitalSwitch.scrollIntoViewIfNeeded();
  await expect(capitalSwitch).toHaveAttribute('aria-checked', 'true');
  await shot('finance-settings-capital-ui2.png');
  await capitalSwitch.click();
  await expect(capitalSwitch).toHaveAttribute('aria-checked', 'false');
  await page.goto('/finance');
  await waitLoaded(page);
  await expect(page.locator('.capital-card')).toContainText('350,00');

  // Finance journal: quick-create action is present, no summary strip or info note.
  await page.goto('/finance/journal');
  await waitLoaded(page);
  await expect(page.getByRole('button', { name: 'Новая операция' })).toBeVisible();
  await expect(page.locator('.summary-strip')).toHaveCount(0);
  await expect(page.locator('.info-line')).toHaveCount(0);

  // Trading Journal: mock detail modal and the existing operation dialog asset picker.
  await page.goto('/trading/journal');
  await waitLoaded(page);
  const journalRow = page.locator('.fa-list-row').first();
  await expect(journalRow).toBeVisible();
  await journalRow.click();
  const entryModal = page.locator('.overlay .modal').filter({ hasText: 'Проводки' });
  await expect(entryModal).toBeVisible();
  await expect(entryModal).toContainText('Проводки');
  await page.waitForTimeout(150);
  await shot('journal-entry-drawer-ui2.png');
  await entryModal.locator('.modal-x').click();
  await expect(entryModal).toHaveCount(0);

  await page.getByRole('button', { name: 'Новая операция' }).click();
  const manualModal = page.locator('.om-journal-modal');
  await expect(manualModal).toBeVisible();
  const assetTrigger = manualModal.getByRole('button', { name: 'Отдаю' });
  await assetTrigger.click();
  const assetPopover = manualModal.locator('.om-asset-popover');
  await expect(assetPopover).toBeVisible();
  await expect(manualModal.getByRole('listbox', { name: 'Отдаю' })).toBeVisible();
  await manualModal.getByLabel('Поиск актива: Отдаю').fill('USD');
  await manualModal.getByRole('option', { name: /USDT/ }).click();
  await expect(assetTrigger).toContainText('USDT');
  await assetTrigger.click();
  await manualModal.getByLabel('Поиск актива: Отдаю').fill('USDT');
  await page.waitForTimeout(150);
  await shot('journal-asset-picker-ui2.png');
  await page.keyboard.press('Escape');
  await expect(assetPopover).toHaveCount(0);
  await expect(manualModal).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(manualModal).toHaveCount(0);

  // Mobile: Finance modals fit within 390px without horizontal overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/finance');
  await waitLoaded(page);
  await page.getByRole('button', { name: 'Новая операция' }).click();
  const mobileModal = page.locator('.fin-operation-modal');
  await expect(mobileModal).toBeVisible();
  expect(
    await mobileModal.evaluate((panel) => panel.scrollWidth - panel.clientWidth),
  ).toBeLessThanOrEqual(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await shot('finance-modal-operation-mobile.png');
  await page.keyboard.press('Escape');
});
