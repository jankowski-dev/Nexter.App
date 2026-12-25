import { expect, test, type Page } from '@playwright/test';
import { Client } from 'pg';

test.skip(process.env.NEXTER_TEST_DB !== '1', 'Requires a disposable test database.');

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

async function waitForStudioPanelOpen(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const wrap = document.querySelector('.auth-panel-wrap');
        return wrap ? getComputedStyle(wrap).opacity : '0';
      }),
    )
    .toBe('1');
}

test('Signal auth is an airy split layout with the brand and login form visible at once', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');

  const auth = page.locator('.fa-auth');
  const brand = page.locator('.fa-auth-brand');
  const panel = page.locator('.fa-auth-panel');
  await expect(auth).toBeVisible();
  await expect(brand).toBeVisible();
  await expect(panel).toBeVisible();

  await expect(
    page.getByRole('heading', { name: 'Спокойный контроль личного капитала.' }),
  ).toBeVisible();
  await expect(brand.locator('.logo-row')).toContainText('Nexter');
  await expect(page.locator('.fa-auth-preview')).toBeVisible();
  await expect(page.getByText('Личный кабинет')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Вход в Nexter' })).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByLabel('Пароль')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Войти' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Забыли пароль?' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Резервный код' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Открыть форму' })).toHaveCount(0);
  await expect(page.locator('.auth-visual')).toHaveCount(0);

  const brandBox = await brand.boundingBox();
  const panelBox = await panel.boundingBox();
  if (!brandBox || !panelBox) throw new Error('Signal auth columns are not visible');
  expect(Math.round(brandBox.x)).toBe(0);
  expect(panelBox.x).toBeGreaterThanOrEqual(brandBox.x + brandBox.width - 1);
  expect(Math.round(brandBox.width + panelBox.width)).toBe(1440);
  expect((await page.locator('.fa-auth-card').boundingBox())?.width).toBe(400);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('Signal auth stacks cleanly on mobile and keeps setup usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');

  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Войти' })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0);

  await page.goto('/setup');
  await expect(page.getByRole('heading', { name: 'Создание кабинета' })).toBeVisible();
  await expect(page.getByLabel('Токен настройки')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(0);
  await expect(page.getByLabel('Повторите пароль')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Создать владельца' })).toBeVisible();
});

test('Studio keeps the legacy click-to-reveal auth scene', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nexter-theme', 'studio'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');

  const visual = page.locator('.auth-visual');
  const panel = page.locator('.auth-panel');
  const logo = page.locator('.auth-logo');
  await expect(visual).toBeVisible();
  await expect(logo.locator('canvas')).toBeVisible();
  await expect(panel).toBeHidden();
  await expect(page.getByLabel('Email')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Открыть форму' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );

  await page.getByRole('button', { name: 'Открыть форму' }).click();
  await expect(page.getByRole('button', { name: 'Скрыть форму' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await waitForStudioPanelOpen(page);
  await expect(panel).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Войти' })).toBeVisible();

  await page.getByRole('button', { name: 'Скрыть форму' }).click();
  await expect(page.getByRole('button', { name: 'Открыть форму' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(panel).toBeHidden();
});

test('Signal Dark auth uses dark brand surfaces and readable error and action colors', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('nexter-theme', 'signal-dark'));
  await page.goto('/login');

  await expect(page.getByLabel('Email')).toBeVisible();
  const darkStyles = await page.evaluate(() => {
    const brand = document.querySelector('.fa-auth-brand');
    const panel = document.querySelector('.fa-auth-panel');
    const button = document.querySelector('.fa-auth-card .fa-btn.submit');
    const input = document.querySelector('.fa-auth-card .fa-input');
    return {
      brand: brand ? getComputedStyle(brand).backgroundImage : '',
      panelBg: panel ? getComputedStyle(panel).backgroundColor : '',
      buttonBg: button ? getComputedStyle(button).backgroundColor : '',
      buttonColor: button ? getComputedStyle(button).color : '',
      inputBg: input ? getComputedStyle(input).backgroundColor : '',
    };
  });
  expect(darkStyles.brand).toContain('linear-gradient');
  expect(darkStyles.panelBg).toBe('rgb(21, 29, 43)');
  expect(darkStyles.buttonBg).toBe('rgb(31, 79, 255)');
  expect(darkStyles.buttonColor).toBe('rgb(255, 255, 255)');
  expect(darkStyles.inputBg).toBe('rgb(23, 39, 66)');

  await page.getByLabel('Email').fill('nobody@example.com');
  await page.getByLabel('Пароль').fill('wrong-password-123');
  await page.getByRole('button', { name: 'Войти' }).click();
  const alert = page.locator('.fa-auth-card .fa-auth-error[role="alert"]');
  await expect(alert).toBeVisible();
  const alertColor = await alert.evaluate((element) => getComputedStyle(element).color);
  expect(alertColor).toBe('rgb(255, 143, 161)');
});
