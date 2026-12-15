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

  await expect(page.getByRole('heading', { name: 'Вход в Nexter' })).toBeVisible();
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
