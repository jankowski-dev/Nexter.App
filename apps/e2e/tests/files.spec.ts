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

  await page.goto('/workspace/files');
  await expect(page.getByRole('tab', { name: 'Файлы' })).toHaveAttribute('aria-selected', 'true');
  const fileChooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Новый файл' }).first().click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles({
    name: 'quarterly-report.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello files'),
  });
  await expect(page.getByText('quarterly-report.txt')).toBeVisible();
  await expect(page.getByText('Загружен')).toBeVisible();
  await expect(page.locator('[data-file-card]')).toHaveCount(1);
  await expect(page.locator('[data-file-kind="documents"]')).toBeVisible();

  await page.getByRole('button', { name: /Документы/ }).click();
  await expect(page.getByText('quarterly-report.txt')).toBeVisible();
  await page.getByRole('button', { name: /Изображения/ }).click();
  await expect(page.getByText('quarterly-report.txt')).toHaveCount(0);
  await page.getByRole('button', { name: /Все/ }).click();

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
