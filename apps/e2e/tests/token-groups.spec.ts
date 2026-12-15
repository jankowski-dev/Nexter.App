import { expect, test, type Page } from '@playwright/test';
import { generateSync } from 'otplib';
import { Client } from 'pg';

const setupToken = process.env.SETUP_TOKEN ?? '';
const password = 'correct horse battery staple';
const LINK_BSC_CONTRACT = '0xf8a0bf9cf54bb92f17374d9e9a321e6a111a51bd';

async function selectGroupTab(page: Page, name: string): Promise<void> {
  await page
    .getByRole('tablist', { name: 'Группы токенов' })
    .getByRole('tab', { name: new RegExp(`^${name}`) })
    .click();
}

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

test('adds one token to two groups from the contract search', async ({ page }) => {
  const email = `playwright-token-groups-${Date.now()}@example.com`;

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

  const csrf =
    (await page.context().cookies()).find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  const headers = { 'x-csrf-token': csrf };

  const robotsResponse = await page.request.post('/api/v1/watchlist/groups', {
    headers,
    data: { name: 'Роботы' },
  });
  expect(robotsResponse.ok()).toBeTruthy();

  const groupsResponse = await page.request.get('/api/v1/watchlist/groups');
  const groups = (
    (await groupsResponse.json()) as {
      groups: Array<{ id: string; name: string; isDefault: boolean }>;
    }
  ).groups;
  const defaultGroup = groups.find((group) => group.isDefault);
  expect(defaultGroup).toBeDefined();

  const assetsResponse = await page.request.get('/api/v1/assets');
  const assets = (
    (await assetsResponse.json()) as {
      assets: Array<{ symbol: string; chainCode: string; contractAddress: string | null }>;
    }
  ).assets;
  const link = assets.find(
    (asset) =>
      asset.symbol === 'LINK' &&
      asset.chainCode === 'bsc' &&
      asset.contractAddress?.toLowerCase() === LINK_BSC_CONTRACT,
  );
  expect(link).toBeDefined();

  await page.goto('/trading/tokens');
  await page.getByRole('button', { name: 'Новый актив' }).first().click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Добавить токен' })).toBeVisible();
  await dialog.getByLabel('Адрес контракта').fill(LINK_BSC_CONTRACT);
  await dialog.getByRole('button', { name: 'Найти' }).click();

  const robotsCheckbox = dialog.getByRole('checkbox', { name: 'Роботы' });
  await expect(robotsCheckbox).toBeVisible();
  await dialog.getByRole('checkbox', { name: 'Избранное' }).check();
  await robotsCheckbox.check();
  await dialog.getByRole('button', { name: 'Добавить в группу' }).click();

  await expect(dialog).toHaveCount(0);

  const tokenBlock = page.getByTestId('token-block-LINK');
  await expect(tokenBlock).toBeVisible();
  const groupTabs = page.getByRole('tablist', { name: 'Группы токенов' });
  await expect(groupTabs.getByRole('tab', { name: /^Избранное/ })).toBeVisible();
  await expect(groupTabs.getByRole('tab', { name: /^Роботы/ })).toBeVisible();

  await selectGroupTab(page, 'Избранное');
  await expect(tokenBlock).toBeVisible();

  await selectGroupTab(page, 'Роботы');
  await expect(tokenBlock).toBeVisible();
});
