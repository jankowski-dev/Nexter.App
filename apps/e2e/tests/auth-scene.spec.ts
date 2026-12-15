import { expect, test } from '@playwright/test';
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

test('auth scene renders split visual and form panel on desktop and mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');

  await expect(page.getByText('Личный кабинет')).toHaveCount(0);
  await expect(page.getByText('Защищённый вход')).toHaveCount(0);
  await expect(page.locator('.auth-welcome')).toHaveCount(0);
  await expect(page.locator('.auth-visual-brand')).toHaveCount(0);
  await expect(page.locator('.auth-panel-brand')).toContainText('Nexter');
  const visual = page.locator('.auth-visual');
  const panel = page.locator('.auth-panel');
  await expect(visual).toBeVisible();
  await expect(panel).toBeVisible();
  await expect(visual.locator('.auth-logo canvas')).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Войти' })).toBeVisible();

  const visualBox = await visual.boundingBox();
  const panelBox = await panel.boundingBox();
  if (!visualBox || !panelBox) throw new Error('Auth scene blocks are not visible');
  expect(panelBox.x).toBeGreaterThan(visualBox.x + visualBox.width / 2);
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(1440);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(panel).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const mobilePanelBox = await panel.boundingBox();
  if (!mobilePanelBox) throw new Error('Auth panel is not visible on mobile');
  expect(mobilePanelBox.width).toBeLessThanOrEqual(390);
  await expect(page.getByLabel('Email')).toBeVisible();
});

test('auth panel stays light and keeps gradient CTA under persisted dark and studio themes', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('nexter-theme', 'dark'));
  await page.goto('/login');
  await page.getByLabel('Email').fill('nobody@example.com');
  await page.getByLabel('Пароль').fill('wrong-password-123');
  await page.getByRole('button', { name: 'Войти' }).click();
  const alert = page.locator('.auth-panel [role="alert"]');
  await expect(alert).toBeVisible();

  const darkStyles = await page.evaluate(() => {
    const alertEl = document.querySelector('.auth-panel [role="alert"]');
    const linkEl = document.querySelector('.auth-panel a');
    const buttonEl = document.querySelector('.auth-panel .ui-button');
    return {
      alert: alertEl ? getComputedStyle(alertEl).color : '',
      link: linkEl ? getComputedStyle(linkEl).color : '',
      button: buttonEl ? getComputedStyle(buttonEl).backgroundImage : '',
    };
  });
  expect(darkStyles.alert).toBe('rgb(180, 35, 69)');
  expect(darkStyles.link).toBe('rgb(91, 63, 214)');
  expect(darkStyles.button).toContain('linear-gradient');

  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'light';
    document.documentElement.dataset.design = 'studio';
  });
  const studioButton = await page
    .locator('.auth-panel .ui-button')
    .evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(studioButton).toContain('linear-gradient');
  await page.getByLabel('Email').click();
  await expect
    .poll(() =>
      page.getByLabel('Email').evaluate((element) => getComputedStyle(element).borderColor),
    )
    .toBe('rgb(106, 75, 232)');
});
