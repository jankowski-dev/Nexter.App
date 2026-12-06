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

test('studio and financial appearances toggle and roll back to light', async ({ page }) => {
  const email = `playwright-studio-${Date.now()}@example.com`;

  await page.goto('/setup');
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

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Студия', exact: true }).click();

  await expect(page.locator('html')).toHaveAttribute('data-design', 'studio');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'studio');

  await page.goto('/workspace/notes');
  await expect(page.locator('.studio-workspace')).toHaveCount(1);
  await expect(page.getByText('Заметок нет')).toBeVisible();
  await expect(page.getByRole('status', { name: 'Загрузка страницы' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Заметки' })).toHaveAttribute('aria-selected', 'true');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/workspace/notes');
  await expect(page.locator('.studio-workspace')).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: 'Мобильная навигация' })).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Светлая', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).not.toHaveAttribute('data-design', 'studio');

  await page.goto('/workspace/notes');
  await expect(page.locator('.studio-workspace')).toHaveCount(0);

  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Финансовый', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'financial');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'financial');

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/workspace/notes');
  await expect(page.locator('.financial-workspace')).toHaveCount(1);
  await expect(page.locator('.financial-rail')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Workspace' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Заметки' })).toHaveAttribute('aria-selected', 'true');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/workspace/notes');
  await expect(page.locator('.financial-workspace')).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: 'Мобильная навигация' })).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Светлая', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).not.toHaveAttribute('data-design', 'financial');

  await page.goto('/workspace/notes');
  await expect(page.locator('.financial-workspace')).toHaveCount(0);
});
