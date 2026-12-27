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

test('creates a strategy preset and configures one strategy for a replay', async ({ page }) => {
  const email = `playwright-sandbox-factory-${Date.now()}@example.com`;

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

  await page.goto('/trading/sandbox');
  await expect(page.getByRole('heading', { name: 'Песочница', exact: true })).toBeVisible();
  await expect(page.locator('.fa-page')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Журнал прогонов/ }).first()).toBeVisible();

  await page.getByRole('button', { name: /^Стратегии и пресеты/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Стратегии и пресеты', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Новый пресет' }).first().click();
  const presetDrawer = page.getByRole('dialog', { name: 'Новый пресет' });
  await expect(presetDrawer).toBeVisible();
  await presetDrawer.getByLabel('Название пресета').fill('E2E momentum preset');
  await presetDrawer.getByRole('button', { name: 'Создать' }).click();
  await expect(page.getByText('Пресет создан.')).toBeVisible();
  const presetCard = page
    .locator('.sandbox-v2-preset-card')
    .filter({ hasText: 'E2E momentum preset' });
  await expect(presetCard).toBeVisible();
  await expect(presetCard).toContainText('Черновик');

  await page
    .locator('.fa-tabs')
    .getByRole('button', { name: /^Журнал прогонов/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Песочница', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Новый прогон' }).first().click();
  await expect(page.getByRole('heading', { name: 'Новый прогон', exact: true })).toBeVisible();
  const strategyTile = page.getByTestId('sandbox-v2-strategy-dca_dip');
  await expect(strategyTile).toBeVisible();
  await strategyTile.click();
  await expect(strategyTile).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Макс. докупок')).toBeVisible();
  await expect(page.getByTestId('sandbox-v2-wizard-step-1')).toHaveAttribute(
    'aria-selected',
    'true',
  );
});
