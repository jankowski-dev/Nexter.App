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

test('UI 2.0 experiment toggles locally and rolls back immediately', async ({ page }) => {
  const email = `playwright-ui-v2-${Date.now()}@example.com`;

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

  const configResponse = await page.request.get('/ui-config.js');
  expect(configResponse.ok()).toBe(true);
  expect(configResponse.headers()['cache-control']).toContain('no-store');
  expect(await configResponse.text()).toContain('window.__NEXTER_UI_V2_ENABLED__ = true');

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');

  const html = page.locator('html');
  const lightButton = page.getByRole('button', { name: 'Светлая', exact: true });
  const enableButton = page.getByRole('button', { name: 'Включить UI 2.0', exact: true });

  await expect(html).not.toHaveAttribute('data-ui', 'v2');
  await expect(enableButton).toBeVisible();
  await expect(page.getByText('UI 2.0 (эксперимент)')).toBeVisible();

  const shellButton = page.locator('aside .ui-button').first();
  const shellStyleBefore = await shellButton.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      height: style.height,
      background: style.backgroundColor,
      color: style.color,
      radius: style.borderRadius,
    };
  });
  const tokensBefore = await html.evaluate((element) =>
    getComputedStyle(element).getPropertyValue('--nx-bg').trim(),
  );
  expect(tokensBefore).toBe('');

  await enableButton.click();
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-ui-version')))
    .toBe('v2');
  await expect(page.getByRole('button', { name: 'Выключить UI 2.0', exact: true })).toBeVisible();

  const tokensAfter = await html.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      bg: style.getPropertyValue('--nx-bg').trim(),
      primary: style.getPropertyValue('--nx-primary').trim(),
      danger: style.getPropertyValue('--nx-danger').trim(),
      radius: style.getPropertyValue('--nx-radius-md').trim(),
    };
  });
  expect(tokensAfter).toEqual({
    bg: '#f5f6fa',
    primary: '#5b4cf0',
    danger: '#e11d48',
    radius: '12px',
  });

  const shellStyleAfter = await shellButton.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      height: style.height,
      background: style.backgroundColor,
      color: style.color,
      radius: style.borderRadius,
    };
  });
  expect(shellStyleAfter).toEqual(shellStyleBefore);

  await page.reload();
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(page.getByRole('button', { name: 'Выключить UI 2.0', exact: true })).toBeVisible();

  await lightButton.click();
  await expect(html).not.toHaveAttribute('data-ui', 'v2');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-ui-version')))
    .toBe('legacy');
  await expect(page.getByRole('button', { name: 'Включить UI 2.0', exact: true })).toBeVisible();

  await page.reload();
  await expect(html).not.toHaveAttribute('data-ui', 'v2');

  await enableButton.click();
  await expect(html).toHaveAttribute('data-ui', 'v2');

  await page.route('**/ui-config.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: 'window.__NEXTER_UI_V2_ENABLED__ = false;\n',
    }),
  );
  await page.reload();
  await expect(html).not.toHaveAttribute('data-ui', 'v2');
  await expect(page.getByText('UI 2.0 отключён на сервере')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Включить UI 2.0', exact: true })).toBeDisabled();

  await page.unroute('**/ui-config.js');
  await page.reload();
  await expect(html).toHaveAttribute('data-ui', 'v2');
});
