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

async function waitForPanelOpen(page: import('@playwright/test').Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const wrap = document.querySelector('.auth-panel-wrap');
        return wrap ? getComputedStyle(wrap).opacity : '0';
      }),
    )
    .toBe('1');
}

test('auth scene shows only the figure until clicked, then form emerges beside it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');

  await expect(page.getByText('Личный кабинет')).toHaveCount(0);
  await expect(page.getByText('Защищённый вход')).toHaveCount(0);
  await expect(page.locator('.auth-welcome')).toHaveCount(0);
  await expect(page.locator('.auth-visual-brand')).toHaveCount(0);
  await expect(page.locator('.auth-panel-brand')).toContainText('Nexter');

  const visual = page.locator('.auth-visual');
  const panel = page.locator('.auth-panel');
  const logo = page.locator('.auth-logo');
  await expect(visual).toBeVisible();
  await expect(logo.locator('canvas')).toBeVisible();
  await expect(panel).toBeHidden();
  await expect(page.getByLabel('Email')).toBeHidden();

  const closedBox = await logo.boundingBox();
  if (!closedBox) throw new Error('Auth logo is not visible');
  expect(Math.abs(closedBox.x + closedBox.width / 2 - 720)).toBeLessThan(24);

  const reveal = page.getByRole('button', { name: 'Открыть форму' });
  await expect(reveal).toHaveAttribute('aria-expanded', 'false');
  await reveal.click();
  await expect(page.getByRole('button', { name: 'Скрыть форму' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await waitForPanelOpen(page);
  await expect(panel).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Войти' })).toBeVisible();

  const logoBox = await logo.boundingBox();
  const panelBox = await panel.boundingBox();
  if (!logoBox || !panelBox) throw new Error('Auth scene blocks are not visible');
  const logoCenter = logoBox.x + logoBox.width / 2;
  const panelCenter = panelBox.x + panelBox.width / 2;
  expect(logoCenter).toBeLessThan(620);
  expect(panelCenter).toBeGreaterThan(820);
  expect(panelBox.x).toBeGreaterThan(logoBox.x + logoBox.width);
  expect(Math.abs(720 - logoCenter - (panelCenter - 720))).toBeLessThan(30);

  const panelStyle = await panel.evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundImage, backdrop: style.backdropFilter };
  });
  expect(panelStyle.background).toContain('rgba(');
  expect(panelStyle.backdrop).toContain('blur');

  await page.getByRole('button', { name: 'Скрыть форму' }).click();
  await expect(page.getByRole('button', { name: 'Открыть форму' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(panel).toBeHidden();
});

test('auth scene figure is centered and form emerges without overflow on mobile and setup', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');

  const panel = page.locator('.auth-panel');
  const logo = page.locator('.auth-logo');
  await expect(logo.locator('canvas')).toBeVisible();
  await expect(panel).toBeHidden();
  const closedBox = await logo.boundingBox();
  if (!closedBox) throw new Error('Mobile auth logo is not visible');
  expect(Math.abs(closedBox.x + closedBox.width / 2 - 195)).toBeLessThan(16);

  await page.getByRole('button', { name: 'Открыть форму' }).click();
  await waitForPanelOpen(page);
  await expect(panel).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const mobileLogoBox = await logo.boundingBox();
  const mobilePanelBox = await panel.boundingBox();
  if (!mobileLogoBox || !mobilePanelBox) throw new Error('Mobile auth blocks are not visible');
  expect(mobilePanelBox.width).toBeLessThanOrEqual(390);
  expect(mobileLogoBox.y + mobileLogoBox.height).toBeLessThan(mobilePanelBox.y);

  await page.goto('/setup');
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: 'Открыть форму' }).click();
  await waitForPanelOpen(page);
  await expect(page.getByRole('heading', { name: 'Первый запуск' })).toBeVisible();
  const setupOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(setupOverflow).toBeLessThanOrEqual(0);
  const setupToken = page.getByLabel('Setup token');
  await setupToken.scrollIntoViewIfNeeded();
  await expect(setupToken).toBeVisible();
  const scrollable = await page.evaluate(
    () => document.documentElement.scrollHeight > window.innerHeight,
  );
  expect(scrollable).toBe(true);
});

test('auth scene reveals the form without motion when reduced motion is preferred', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login');
  const panel = page.locator('.auth-panel');
  await expect(panel).toBeHidden();
  await page.getByRole('button', { name: 'Открыть форму' }).click();
  await expect(panel).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  const animation = await page
    .locator('.auth-panel-wrap')
    .evaluate((element) => getComputedStyle(element).animationName);
  expect(animation).toBe('none');
});

test('auth panel stays light and keeps gradient CTA under persisted Signal Dark and Studio themes', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('nexter-theme', 'signal-dark'));
  await page.goto('/login');
  await page.getByRole('button', { name: 'Открыть форму' }).click();
  await waitForPanelOpen(page);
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
