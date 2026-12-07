import { expect, test } from '@playwright/test';
import { generateSync } from 'otplib';
import { Client } from 'pg';

const setupToken = process.env.SETUP_TOKEN ?? '';
const password = 'correct horse battery staple';

test.skip(process.env.NEXTER_TEST_DB !== '1', 'local only');

test.beforeAll(async () => {
  if (process.env.NEXTER_TEST_DB !== '1') return;
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      'truncate table files, prices, market_quotes, audit_log, sessions, settings, rate_limits, users restart identity cascade',
    );
  } finally {
    await client.end();
  }
});

function key(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

test('copy task', async ({ page }) => {
  const email = `playwright-copy-${Date.now()}@example.com`;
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
  await page.goto('/workspace/tasks');

  const today = new Date();
  const todayKey = key(today);
  const targetDay = today.getDate() < 28 ? today.getDate() + 1 : 1;
  const target = new Date(today.getFullYear(), today.getMonth(), targetDay);
  const tomorrowKey = key(target);

  await page.getByRole('button', { name: 'Новая задача' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Название').fill('Копируемая задача');
  await dialog.getByLabel('Срок').click();
  await dialog.getByRole('button', { name: todayKey }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const todayCell = page.locator(`[data-date="${todayKey}"]`);
  const targetCell = page.locator(`[data-date="${tomorrowKey}"]`);
  await expect(todayCell.getByRole('button', { name: /Копируемая задача/ })).toBeVisible();

  await todayCell.getByRole('button', { name: /Копируемая задача/ }).click({ button: 'right' });
  await page.getByRole('button', { name: 'Копировать задачу' }).click();
  await expect(page.getByText(/скопирована/)).toBeVisible();
  await todayCell.click({ position: { x: 10, y: 105 } });
  await expect(todayCell.getByRole('button', { name: /Копируемая задача/ })).toHaveCount(2);

  await page.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByText(/скопирована/)).toHaveCount(0);

  const source = todayCell.getByRole('button', { name: /Копируемая задача/ }).first();
  await page.keyboard.down('Alt');
  await source.dragTo(targetCell);
  await page.keyboard.up('Alt');
  await expect(targetCell.getByRole('button', { name: /Копируемая задача/ })).toBeVisible();
});
