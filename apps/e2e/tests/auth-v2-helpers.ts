import type { Page } from '@playwright/test';
import { Client } from 'pg';

export const setupToken = process.env.SETUP_TOKEN ?? '';
export const testPassword = 'correct horse battery staple';
export const shotsDir = 'C:/Users/user/AppData/Local/Temp/opencode/t042-shots';

export async function resetAuthTables(): Promise<void> {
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
}

export async function enableSignalLab(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('nexter-design', 'signal-lab'));
}

export async function fillCode(page: Page, code: string): Promise<void> {
  await page.getByLabel('Цифра 1 из 6').click();
  await page.keyboard.type(code);
}

export async function readRecoveryCodes(page: Page): Promise<string[]> {
  const values = await page.locator('.sl-auth-codes code').allTextContents();
  return values.map((value) => value.trim()).filter(Boolean);
}

export async function resetTotpStep(): Promise<void> {
  if (process.env.NEXTER_TEST_DB !== '1') return;
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('update users set last_totp_step = null');
  } finally {
    await client.end();
  }
}
