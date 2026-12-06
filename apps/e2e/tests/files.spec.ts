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
      'truncate table files, prices, market_quotes, audit_log, sessions, settings, rate_limits, users restart identity cascade',
    );
  } finally {
    await client.end();
  }
});

test('uploads, searches, downloads and deletes a file through the Files UI', async ({ page }) => {
  const email = `playwright-files-${Date.now()}@example.com`;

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

  await page.goto('/workspace/files');
  await expect(page.getByRole('tab', { name: 'Files' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Новый файл' }).first().click();

  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Выбрать файл').setInputFiles({
    name: 'quarterly-report.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello files'),
  });
  await dialog.getByRole('button', { name: 'Загрузить' }).click();
  await expect(page.getByText('quarterly-report.txt')).toBeVisible();
  await expect(page.getByText('Загружен')).toBeVisible();

  await page.getByLabel('Поиск по рабочему пространству').fill('quarterly');
  await expect(page.getByText('quarterly-report.txt')).toBeVisible();
  await page.getByLabel('Поиск по рабочему пространству').fill('missing');
  await expect(page.getByText('quarterly-report.txt')).toHaveCount(0);
  await page.getByLabel('Поиск по рабочему пространству').fill('');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать quarterly-report.txt' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('quarterly-report.txt');

  await page.getByRole('button', { name: 'Удалить quarterly-report.txt' }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm.getByRole('heading', { name: 'Удалить файл?' })).toBeVisible();
  await confirm.getByRole('button', { name: 'Удалить' }).click();
  await expect(page.getByText('quarterly-report.txt')).toHaveCount(0);
});
