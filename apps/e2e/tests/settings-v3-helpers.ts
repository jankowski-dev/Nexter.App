import { expect, type Page } from '@playwright/test';
import { generateSync } from 'otplib';
import { Client } from 'pg';

export const setupToken = process.env.SETUP_TOKEN ?? '';
export const testPassword = 'correct horse battery staple';

export async function resetTables(): Promise<void> {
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
}

export async function setupOwner(page: Page): Promise<void> {
  const email = `playwright-settings-v3-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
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

export async function enterV3(page: Page, path = '/settings/interface'): Promise<void> {
  await page.goto(`${path}${path.includes('?') ? '&' : '?'}nexter-design=signal-lab`);
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.locator('.sl-v3-page')).toBeVisible();
}

export async function openV3(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.locator('.sl-v3-page')).toBeVisible();
}

export async function expandAll(page: Page): Promise<void> {
  const collapsed = page.locator('.sl-v3-band-head[aria-expanded="false"]');
  if ((await collapsed.count()) === 0) return;
  const expandAllButton = page.getByRole('button', { name: 'Развернуть все' });
  if ((await expandAllButton.count()) > 0) {
    await expandAllButton.click();
  } else {
    while ((await collapsed.count()) > 0) await collapsed.first().click();
  }
  await page.waitForTimeout(450);
}

export async function csrfToken(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  return cookies.find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
}

export async function createGroup(page: Page, name: string): Promise<{ id: string; name: string }> {
  const response = await page.request.post('/api/v1/watchlist/groups', {
    headers: { 'x-csrf-token': await csrfToken(page) },
    data: { name },
  });
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as { id: string; name: string };
}

export async function helpWrapMetrics(
  page: Page,
  selector: string,
): Promise<{ lines: number; tailWords: number; tail: string }> {
  return page.locator(selector).evaluate((el) => {
    const text = (el.textContent ?? '').trim();
    const node = el.firstChild;
    if (!node || !node.textContent || !text) return { lines: 0, tailWords: 0, tail: '' };
    const words = text.split(/\s+/);
    let offset = 0;
    const lines = new Map<number, string[]>();
    for (const word of words) {
      const start = node.textContent.indexOf(word, offset);
      offset = start + word.length;
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, offset);
      const rect = range.getBoundingClientRect();
      const bucket = Math.round(rect.top / 4) * 4;
      const bucketWords = lines.get(bucket) ?? [];
      bucketWords.push(word);
      lines.set(bucket, bucketWords);
    }
    const ordered = [...lines.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, bucketWords]) => bucketWords);
    const last = ordered[ordered.length - 1] ?? [];
    return { lines: ordered.length, tailWords: last.length, tail: last.join(' ') };
  });
}
