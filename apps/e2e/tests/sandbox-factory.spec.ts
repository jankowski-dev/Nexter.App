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

  await page.goto('/trading/sandbox#strategies');
  await expect(page.getByRole('heading', { name: 'Стратегии', exact: true })).toBeVisible();
  const sandboxTabs = page.getByRole('tablist', { name: 'Разделы песочницы' });
  await expect(sandboxTabs.getByRole('tab')).toHaveCount(2);
  await expect(sandboxTabs.getByRole('tab', { name: 'Стратегии' })).toBeVisible();
  await expect(sandboxTabs.getByRole('tab', { name: 'Прогон' })).toBeVisible();
  for (const legacyTab of ['Обзор', 'Запуски', 'Журнал', 'Отчёты']) {
    await expect(sandboxTabs.getByRole('tab', { name: legacyTab })).toHaveCount(0);
  }

  await page.getByRole('button', { name: 'Новый пресет' }).click();
  const presetDrawer = page.getByRole('dialog').filter({ hasText: 'Новый пресет' });
  await expect(presetDrawer).toBeVisible();
  await presetDrawer.getByLabel('Название').fill('E2E momentum preset');
  await presetDrawer.getByRole('button', { name: 'Создать' }).click();
  await expect(page.getByText('Пресет создан.')).toBeVisible();
  await expect(page.getByText('E2E momentum preset')).toBeVisible();
  await expect(page.getByText('Черновик')).toBeVisible();

  await page.getByRole('tab', { name: 'Прогон' }).click();
  await page.getByRole('button', { name: 'Новый прогон' }).click();
  const replayDrawer = page.getByRole('dialog').filter({ hasText: 'Новый прогон' });
  await expect(replayDrawer).toBeVisible();
  const strategySelect = replayDrawer.getByLabel('Стратегия прогона');
  await expect(strategySelect).toBeVisible();
  await strategySelect.selectOption('dca_dip');
  await expect(replayDrawer.getByText('Макс. докупок')).toBeVisible();
  await expect(replayDrawer.getByText('Один прогон проверяет одну стратегию')).toBeVisible();
});
