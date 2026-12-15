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

test('auth logo is always animated and input does not alter it', async ({ page }) => {
  await page.goto('/login');
  const logo = page.locator('.auth-logo');
  await expect(logo).toBeVisible();
  const canvas = logo.locator('canvas');
  await expect(canvas).toBeVisible();
  await expect(logo).toHaveAttribute('aria-label', 'Nexter');
  await page.waitForTimeout(250);

  const pixelInfo = await canvas.evaluate((element) => {
    const canvasEl = element as HTMLCanvasElement;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return { nonEmpty: 0, width: canvasEl.width, height: canvasEl.height };
    const data = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height).data;
    let nonEmpty = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) nonEmpty += 1;
    return { nonEmpty, width: canvasEl.width, height: canvasEl.height };
  });
  expect(pixelInfo.width).toBeGreaterThan(50);
  expect(pixelInfo.nonEmpty).toBeGreaterThan(100);

  const frameOf = () => canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL());

  const beforeInputA = await frameOf();
  await page.waitForTimeout(400);
  const beforeInputB = await frameOf();
  expect(beforeInputB).not.toBe(beforeInputA);

  await page.getByRole('button', { name: 'Открыть форму' }).click();
  const email = page.getByLabel('Email');
  await email.click();
  await email.pressSequentially('playwright@example.com', { delay: 25 });
  await expect(logo).toHaveAttribute('aria-label', 'Nexter');
  const duringInputA = await frameOf();
  await page.waitForTimeout(400);
  const duringInputB = await frameOf();
  expect(duringInputB).not.toBe(duringInputA);

  await page.waitForTimeout(1000);
  await expect(logo).toHaveAttribute('aria-label', 'Nexter');
  const afterInputA = await frameOf();
  await page.waitForTimeout(400);
  const afterInputB = await frameOf();
  expect(afterInputB).not.toBe(afterInputA);
});
