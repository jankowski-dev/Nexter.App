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

async function setupOwner(page: import('@playwright/test').Page): Promise<void> {
  const email = `playwright-design-platform-${Date.now()}@example.com`;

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
}

test('design platform: settings picker, fallback and escape hatch keep Signal usable', async ({
  page,
}) => {
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const html = page.locator('html');

  await page.goto('/settings/interface');
  await expect(html).toHaveAttribute('data-design', 'signal');
  const designGroup = page.getByRole('group', { name: 'Дизайн' });
  await expect(designGroup).toBeVisible();
  await expect(designGroup.getByRole('button')).toHaveCount(2);
  const signalDesign = designGroup.getByRole('button', { name: 'Дизайн Signal', exact: true });
  await expect(signalDesign).toHaveAttribute('aria-pressed', 'true');
  await expect(
    designGroup.getByRole('button', { name: 'Дизайн Signal Lab', exact: true }),
  ).toBeVisible();
  // The 1:1 Signal theme tiles remain intact below the design selector.
  await expect(page.locator('.fa-theme-row .fa-theme-tile')).toHaveCount(2);

  // A stored unknown design id is migrated to the built-in Signal fallback.
  await page.evaluate(() => localStorage.setItem('nexter-design', 'missing-design'));
  await page.reload();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-design')))
    .toBe('signal');

  // Escape hatch: even with an invalid design override the app stays on Signal and cleans the URL.
  await page.goto('/dashboard?nexter-design=missing-design');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(page.getByRole('heading', { name: 'Капитал', exact: true })).toBeVisible();

  // Valid escape hatch persists the chosen installed design and strips the query param.
  await page.goto('/settings/interface?nexter-design=signal');
  await expect(page).toHaveURL(/\/settings\/interface$/);
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-design')))
    .toBe('signal');
  await expect(
    designGroup.getByRole('button', { name: 'Дизайн Signal', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');

  // Production build has no dev-only design lab route.
  await page.goto('/_design');
  await expect(page.getByRole('heading', { name: 'Страница не найдена' })).toBeVisible();
});
