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

test('UI 2.0 is always on for Signal and toggles locally only for Studio', async ({ page }) => {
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
  const signalButton = page.getByRole('button', { name: 'Signal', exact: true });
  const signalDarkButton = page.getByRole('button', { name: 'Signal Dark', exact: true });
  const studioButton = page.getByRole('button', { name: 'Студия', exact: true });
  const enableButton = page.getByRole('button', { name: 'Включить UI 2.0', exact: true });
  const disableButton = page.getByRole('button', { name: 'Выключить UI 2.0', exact: true });

  // Signal White is the default theme; UI 2.0 is always active and has no toggle.
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect(signalButton).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByText('Signal всегда работает на UI 2.0. Переключатель действует только для Студии.'),
  ).toBeVisible();
  await expect(enableButton).toHaveCount(0);
  await expect(disableButton).toHaveCount(0);

  const signalTokens = await html.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      bg: style.getPropertyValue('--nx-bg').trim(),
      primary: style.getPropertyValue('--nx-primary').trim(),
      danger: style.getPropertyValue('--nx-danger').trim(),
      radius: style.getPropertyValue('--nx-radius-md').trim(),
    };
  });
  expect(signalTokens).toEqual({
    bg: '#f3f5f9',
    primary: '#1f4fff',
    danger: '#b9334b',
    radius: '14px',
  });

  // Signal keeps UI 2.0 tokens even when the server kill switch is off.
  await page.route('**/ui-config.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: 'window.__NEXTER_UI_V2_ENABLED__ = false;\n',
    }),
  );
  await page.reload();
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await page.unroute('**/ui-config.js');
  await page.reload();
  await expect(html).toHaveAttribute('data-ui', 'v2');

  // Studio starts in legacy mode and keeps the opt-in UI 2.0 toggle.
  await studioButton.click();
  await expect(html).toHaveAttribute('data-design', 'studio');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).not.toHaveAttribute('data-ui', 'v2');
  await expect(html).not.toHaveAttribute('data-ui-scope');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('nexter-theme'))).toBe('studio');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-ui-version')))
    .toBe('legacy');
  await expect(enableButton).toBeVisible();
  await expect(disableButton).toHaveCount(0);

  const shell = page.locator('aside').first();
  const shellStyleBefore = await shell.evaluate((element) => {
    const style = getComputedStyle(element);
    return { width: style.width, background: style.backgroundColor };
  });
  const studioButtonLegacy = await studioButton.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      height: style.height,
      background: style.backgroundColor,
      radius: style.borderRadius,
    };
  });
  expect(studioButtonLegacy.height).toBe('40px');
  expect(studioButtonLegacy.background).not.toBe('rgb(91, 76, 240)');
  const tokensBefore = await html.evaluate((element) =>
    getComputedStyle(element).getPropertyValue('--nx-bg').trim(),
  );
  expect(tokensBefore).toBe('');

  await enableButton.click();
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-ui-version')))
    .toBe('v2');
  await expect(disableButton).toBeVisible();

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

  await page.waitForTimeout(250);
  const studioButtonUi2 = await studioButton.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      height: style.height,
      background: style.backgroundColor,
      radius: style.borderRadius,
    };
  });
  expect(studioButtonUi2).toMatchObject({
    height: '36px',
    background: 'rgb(91, 76, 240)',
    radius: '12px',
  });

  const shellStyleAfter = await shell.evaluate((element) => {
    const style = getComputedStyle(element);
    return { width: style.width, background: style.backgroundColor };
  });
  expect(shellStyleAfter).toEqual(shellStyleBefore);

  await page.reload();
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-design', 'studio');
  await expect(disableButton).toBeVisible();

  await disableButton.click();
  await expect(html).not.toHaveAttribute('data-ui', 'v2');
  await expect(html).not.toHaveAttribute('data-ui-scope');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-ui-version')))
    .toBe('legacy');
  await expect(enableButton).toBeVisible();

  await page.reload();
  await expect(html).not.toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-design', 'studio');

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
  await expect(enableButton).toBeDisabled();

  await page.unroute('**/ui-config.js');
  await page.reload();
  await expect(html).toHaveAttribute('data-ui', 'v2');

  // Switching back to Signal restores the always-on Signal theme.
  await page.getByRole('button', { name: 'Signal', exact: true }).click();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect(signalDarkButton).toHaveAttribute('aria-pressed', 'false');
});
