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

test('morph logo is static at rest, animates on auth input and freezes when input stops', async ({
  page,
}) => {
  await page.goto('/login');
  const logo = page.locator('.auth-logo');
  await expect(logo).toBeVisible();
  const canvas = logo.locator('canvas');
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(300);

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

  await expect(logo).toHaveAttribute('aria-label', 'Nexter');
  const restFrame = await frameOf();
  await page.waitForTimeout(350);
  expect(await frameOf()).toBe(restFrame);

  const email = page.getByLabel('Email');
  await email.click();
  await email.pressSequentially('playwright@example.com', { delay: 25 });
  await expect(logo).toHaveAttribute('aria-label', 'Nexter — ввод данных');
  await page.waitForTimeout(450);
  const movingFrame = await frameOf();
  expect(movingFrame).not.toBe(restFrame);

  await expect(logo).toHaveAttribute('aria-label', 'Nexter');
  const frozenA = await frameOf();
  await page.waitForTimeout(400);
  const frozenB = await frameOf();
  expect(frozenB).toBe(frozenA);

  await email.press('Backspace');
  await expect(logo).toHaveAttribute('aria-label', 'Nexter — ввод данных');
  await page.waitForTimeout(300);
  expect(await frameOf()).not.toBe(frozenA);
});
