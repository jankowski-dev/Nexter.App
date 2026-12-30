import { expect, type Page } from '@playwright/test';
import { generateSync } from 'otplib';
import { Client } from 'pg';

export const setupToken = process.env.SETUP_TOKEN ?? '';
export const testPassword = 'correct horse battery staple';
export const shotsDir = 'C:/Users/user/AppData/Local/Temp/opencode/t041-shots';

export const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export function minimalPdf(): Buffer {
  return Buffer.from(
    '%PDF-1.4\n1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>endobj\ntrailer<< /Root 1 0 R >>\n%%EOF\n',
    'latin1',
  );
}

export async function resetTables(): Promise<void> {
  if (process.env.NEXTER_TEST_DB !== '1') return;
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      'truncate table files, file_folders, prices, market_quotes, audit_log, sessions, settings, rate_limits, users restart identity cascade',
    );
  } finally {
    await client.end();
  }
}

export async function setupOwner(page: Page): Promise<void> {
  const email = `playwright-files-v2-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
  await page.goto('/setup');
  await page.getByLabel('Токен настройки').fill(setupToken);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль (минимум 12 символов)').fill(testPassword);
  await page.getByLabel('Повторите пароль').fill(testPassword);
  await page.getByRole('button', { name: 'Создать владельца' }).click();
  await page.getByRole('button', { name: 'Я сохранил коды — продолжить' }).click();
  const secret = (await page.locator('code').textContent())?.trim() ?? '';
  await page.getByLabel('Код из приложения').fill(generateSync({ secret }));
  await page.getByRole('button', { name: 'Включить 2FA' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

export async function openSignalLabFiles(page: Page): Promise<void> {
  await page.goto('/files?nexter-design=signal-lab');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.getByTestId('files-v2')).toBeVisible();
  await expect(page.getByTestId('header-stats')).not.toHaveText('Загрузка…');
}

export async function csrfToken(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  return cookies.find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
}

export async function apiCreateFolder(
  page: Page,
  name: string,
  parentId?: string | null,
): Promise<string> {
  const response = await page.request.post('/api/v1/file-folders', {
    headers: { 'x-csrf-token': await csrfToken(page) },
    data: { name, ...(parentId ? { parentId } : {}) },
  });
  expect(response.ok()).toBeTruthy();
  return ((await response.json()) as { id: string }).id;
}

export function folderTile(page: Page, name: string) {
  return page.locator('[data-tile="folder"]').filter({ has: page.locator('b', { hasText: name }) });
}

export function fileTile(page: Page, name: string) {
  return page.locator('[data-tile="file"]').filter({ has: page.locator(`b[title="${name}"]`) });
}

export async function uploadViaButton(
  page: Page,
  files: Array<{ name: string; mimeType: string; buffer: Buffer }>,
): Promise<void> {
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByTestId('upload-btn').click();
  const chooser = await chooserPromise;
  await chooser.setFiles(files);
}

export async function expectToast(page: Page, text: string | RegExp): Promise<void> {
  const toast = page.getByTestId('toast');
  if (typeof text === 'string') await expect(toast).toContainText(text);
  else await expect(toast).toHaveText(text);
}

export async function openFolder(page: Page, name: string): Promise<void> {
  await folderTile(page, name).first().dblclick();
  await expect(page.getByTestId('breadcrumb')).toContainText(name);
}

export async function selectFileTile(page: Page, name: string, ctrl = false): Promise<void> {
  await fileTile(page, name)
    .first()
    .click({ modifiers: ctrl ? ['Control'] : [] });
}

export function collectPageHealth(page: Page): {
  consoleErrors: string[];
  failedResponses: string[];
} {
  const consoleErrors: string[] = [];
  const failedResponses: string[] = [];
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (message.text().startsWith('Failed to load resource')) return;
    consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error)));
  page.on('response', (response) => {
    if (response.status() < 400) return;
    if (response.url().includes('/favicon.ico')) return;
    failedResponses.push(`${response.status()} ${response.url()}`);
  });
  page.on('requestfailed', (request) => {
    if (request.url().includes('/favicon.ico')) return;
    failedResponses.push(`FAILED ${request.url()}`);
  });
  return { consoleErrors, failedResponses };
}

export async function noHorizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    const main = document.querySelector('#main');
    return Math.max(
      doc.scrollWidth - window.innerWidth,
      body.scrollWidth - window.innerWidth,
      main ? main.scrollWidth - main.clientWidth : 0,
    );
  });
}
