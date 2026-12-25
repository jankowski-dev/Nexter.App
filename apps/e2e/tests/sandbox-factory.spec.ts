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

  await page.goto('/trading/sandbox');
  await expect(page.getByRole('tab', { name: 'Песочница' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('heading', { name: 'Журнал экспериментов' })).toBeVisible();
  await expect(page.locator('.sandbox-v2.sandbox-v2--journal')).toBeVisible();

  await page.getByRole('button', { name: /Библиотека стратегий/ }).click();
  await expect(page.getByRole('heading', { name: 'Библиотека стратегий' })).toBeVisible();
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

  await page.getByRole('button', { name: 'Журнал', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Журнал экспериментов' })).toBeVisible();
  await page.getByRole('button', { name: 'Новый прогон' }).first().click();
  await expect(page.getByRole('heading', { name: 'Новый эксперимент' })).toBeVisible();
  await expect(
    page.getByText(/^Один прогон проверяет одну стратегию на сохранённых/),
  ).toBeVisible();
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
