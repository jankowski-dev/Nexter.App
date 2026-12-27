import { expect, test } from '@playwright/test';
import { generateSync } from 'otplib';
import { Client } from 'pg';

const setupToken = process.env.SETUP_TOKEN ?? '';
const password = 'correct horse battery staple';

test.skip(
  process.env.NEXTER_TEST_DB !== '1',
  'Set NEXTER_TEST_DB=1 and use a dedicated test database; this suite truncates auth tables.',
);

async function resetAuthTables(): Promise<void> {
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

test.beforeAll(async () => {
  if (process.env.NEXTER_TEST_DB !== '1') return;
  await resetAuthTables();
});

async function setupOwner(page: import('@playwright/test').Page): Promise<void> {
  const email = `playwright-themes-${Date.now()}@example.com`;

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

test('Signal Light and Signal Dark are the only themes and preferences persist', async ({
  page,
}) => {
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  const configResponse = await page.request.get('/ui-config.js');
  expect(configResponse.ok()).toBe(true);
  expect(configResponse.headers()['cache-control']).toContain('no-store');
  const configBody = await configResponse.text();
  expect(configBody.trim()).toMatch(/^window\.__NEXTER_HEALTH_ENABLED__ = (true|false);$/);

  await page.goto('/settings/interface');
  const html = page.locator('html');
  const signalButton = page.getByRole('button', { name: 'Signal', exact: true });
  const signalDarkButton = page.getByRole('button', { name: 'Signal Dark', exact: true });

  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-page-scope', 'settings-workspace');
  await expect(signalButton).toHaveAttribute('aria-pressed', 'true');
  await expect(signalDarkButton).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.fa-theme-row .fa-theme-tile')).toHaveCount(2);
  expect(
    await html.evaluate((element) => {
      const dataset = (element as HTMLElement).dataset;
      return {
        legacyUi: Object.prototype.hasOwnProperty.call(dataset, 'ui'),
        legacyUiScope: Object.prototype.hasOwnProperty.call(dataset, 'uiScope'),
      };
    }),
  ).toEqual({ legacyUi: false, legacyUiScope: false });

  const lightTokens = await html.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      bg: style.getPropertyValue('--nx-bg').trim(),
      primary: style.getPropertyValue('--nx-primary').trim(),
      danger: style.getPropertyValue('--nx-danger').trim(),
      radius: style.getPropertyValue('--nx-radius-md').trim(),
    };
  });
  expect(lightTokens).toEqual({
    bg: '#f3f5f9',
    primary: '#1f4fff',
    danger: '#b9334b',
    radius: '14px',
  });

  // Signal appearance preferences persist, apply to the document and reset cleanly.
  await expect(page.getByText('Текущая тема: Светлая · плотность: Комфортная')).toBeVisible();
  await page.getByRole('button', { name: 'Плотная', exact: true }).click();
  await expect(html).toHaveAttribute('data-density', 'dense');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-signal-density')))
    .toBe('dense');
  await page.getByRole('button', { name: 'Акцент шалфей' }).click();
  await expect(html).toHaveAttribute('data-accent', 'sage');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--cobalt')))
    .toBe('#2f7a57');
  await page.getByRole('switch', { name: 'Тикер в шапке' }).click();
  await expect(html).toHaveAttribute('data-ticker', 'off');
  await expect(page.locator('header.signal-topbar .signal-ticker')).toHaveCount(0);
  await page.getByRole('switch', { name: 'Уменьшить анимации' }).click();
  await expect(html).toHaveAttribute('data-motion', 'reduce');
  await page.getByRole('button', { name: 'Сбросить оформление' }).click();
  await expect(html).toHaveAttribute('data-density', 'comfortable');
  await expect(html).toHaveAttribute('data-accent', 'cobalt');
  await expect(html).toHaveAttribute('data-ticker', 'on');
  await expect(html).toHaveAttribute('data-motion', 'normal');
  await expect(page.getByText('Текущая тема: Светлая · плотность: Комфортная')).toBeVisible();

  // Signal Dark keeps the Signal shell, persists across reloads and switches tokens.
  await signalDarkButton.click();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveAttribute('data-page-scope', 'settings-workspace');
  await expect(signalDarkButton).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-theme')))
    .toBe('signal-dark');
  await page.reload();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'dark');

  const darkVisuals = await page.evaluate(() => {
    const main = document.querySelector('.signal-main') as HTMLElement | null;
    const panel = document.querySelector('#main .fa-set-panel') as HTMLElement | null;
    const title = document.querySelector('#main .fa-set-panel h2') as HTMLElement | null;
    return {
      mainBackground: main ? getComputedStyle(main).backgroundColor : '',
      panelBackground: panel ? getComputedStyle(panel).backgroundColor : '',
      panelBorder: panel ? getComputedStyle(panel).borderColor : '',
      titleColor: title ? getComputedStyle(title).color : '',
      bgToken: getComputedStyle(document.documentElement).getPropertyValue('--nx-bg').trim(),
    };
  });
  expect(darkVisuals.bgToken).toBe('#0e1420');
  expect(darkVisuals.mainBackground).toBe('rgb(14, 20, 32)');
  expect(darkVisuals.panelBackground).toBe('rgb(21, 29, 43)');
  expect(darkVisuals.panelBorder).toBe('rgb(38, 50, 72)');
  expect(darkVisuals.titleColor).toBe('rgb(236, 242, 255)');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/workspace/notes');
  await expect(page.getByRole('navigation', { name: 'Мобильная навигация' })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await signalButton.click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-page-scope', 'settings-workspace');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('nexter-theme'))).toBe('signal');
});

test('legacy stored themes and UI version migrate once to Signal', async ({ page }) => {
  await resetAuthTables();
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  const html = page.locator('html');

  const legacyUiVersionKey = ['nexter', 'ui', 'version'].join('-');
  const legacyThemes: Array<[string, 'signal' | 'signal-dark']> = [
    ['light', 'signal'],
    ['financial', 'signal'],
    ['stu' + 'dio', 'signal'],
    ['dark', 'signal-dark'],
  ];

  for (const [stored, expected] of legacyThemes) {
    await page.evaluate(
      ({ storedTheme, versionKey }) => {
        localStorage.setItem('nexter-theme', storedTheme);
        localStorage.setItem(versionKey, 'v2');
      },
      { storedTheme: stored, versionKey: legacyUiVersionKey },
    );
    await page.reload();

    await expect(html).toHaveAttribute('data-design', 'signal');
    await expect(html).toHaveAttribute('data-theme', expected === 'signal-dark' ? 'dark' : 'light');
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('nexter-theme')))
      .toBe(expected);
    expect(await page.evaluate((key) => localStorage.getItem(key), legacyUiVersionKey)).toBeNull();
    const hasLegacyUi = await html.evaluate((element) =>
      Object.prototype.hasOwnProperty.call((element as HTMLElement).dataset, 'ui'),
    );
    expect(hasLegacyUi).toBe(false);
  }
});
