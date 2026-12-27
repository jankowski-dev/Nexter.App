import { expect, test, type Page } from '@playwright/test';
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

async function setupOwner(page: Page): Promise<void> {
  const email = `playwright-trading-perf-${Date.now()}@example.com`;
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

const TAB_CONTENT: Record<string, { label: string; path: string; ready: string }> = {
  overview: { label: 'Обзор', path: '/trading', ready: '.fa-page' },
  tokens: { label: 'Токены', path: '/trading/tokens', ready: '.fa-page' },
  orders: { label: 'Ордера', path: '/trading/orders', ready: '.fa-page' },
  journal: { label: 'Журнал', path: '/trading/journal', ready: '.fa-page' },
  statistics: {
    label: 'Статистика',
    path: '/trading/statistics',
    ready: '[data-testid="crypto-statistics"]',
  },
  robots: {
    label: 'Роботы',
    path: '/trading/robots',
    ready: '.fa-page',
  },
  sandbox: {
    label: 'Песочница',
    path: '/trading/sandbox',
    ready: '.fa-page',
  },
};

async function waitReady(page: Page, key: keyof typeof TAB_CONTENT): Promise<void> {
  const target = TAB_CONTENT[key]!;
  await page.waitForURL((url) => url.pathname === target.path, { timeout: 15_000 });
  await page.locator(target.ready).first().waitFor({ state: 'visible', timeout: 15_000 });
  await expect(page.getByRole('status', { name: 'Загрузка страницы' })).toHaveCount(0);
}

async function clickTab(
  page: Page,
  key: keyof typeof TAB_CONTENT,
): Promise<{ ms: number; paths: string[] }> {
  const target = TAB_CONTENT[key]!;
  const paths: string[] = [];
  const onRequest = (request: { url: () => string }) => {
    const url = request.url();
    if (url.includes('/api/')) paths.push(new URL(url).pathname);
  };
  page.on('request', onRequest);
  const started = Date.now();
  const tabLink = page
    .locator('[data-trading-tabs-row]')
    .getByRole('link', { name: new RegExp(`^${target.label}`) });
  if ((await tabLink.count()) > 0) {
    await tabLink.click();
  } else {
    // Sandbox uses its own sub-tabs (mock layout); return via the main Trading rail link.
    await page
      .getByRole('navigation', { name: 'Основная навигация' })
      .getByRole('link', { name: 'Trading' })
      .click();
  }
  await waitReady(page, key);
  const ms = Date.now() - started;
  page.off('request', onRequest);
  return { ms, paths };
}

test('Trading tab switches stay fast, reuse auth and avoid duplicate page fetches', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal');
  await expect(page.locator('html')).toHaveAttribute('data-ui', 'v2');

  await page.goto('/trading');
  await waitReady(page, 'overview');
  await page.waitForTimeout(400);

  const authRequests: string[] = [];
  const onRequest = (request: { url: () => string }) => {
    const url = request.url();
    if (url.includes('/api/')) authRequests.push(new URL(url).pathname);
  };
  page.on('request', onRequest);

  // First visit to Tokens reuses idle/intent prefetch (at most one default-group fetch) and does not load token reports.
  const tokens = await clickTab(page, 'tokens');
  expect(tokens.paths.filter((path) => path === '/api/v1/watchlist').length).toBeLessThanOrEqual(1);
  expect(tokens.paths).not.toContain('/api/v1/reports');
  expect(tokens.paths).not.toContain('/api/v1/auth/me');

  // Visiting every Trading tab must not re-check /auth/me per navigation.
  const orders = await clickTab(page, 'orders');
  const journal = await clickTab(page, 'journal');
  const statistics = await clickTab(page, 'statistics');
  const robots = await clickTab(page, 'robots');
  const sandbox = await clickTab(page, 'sandbox');
  const overview = await clickTab(page, 'overview');
  expect([orders, journal, statistics, robots, sandbox, overview]).toHaveLength(6);
  expect(
    [
      ...tokens.paths,
      ...orders.paths,
      ...journal.paths,
      ...statistics.paths,
      ...robots.paths,
      ...sandbox.paths,
      ...overview.paths,
    ].filter((path) => path === '/api/v1/auth/me'),
  ).toHaveLength(0);

  // Cached revisits are interactive immediately (guards against the old 1s overlay minimum).
  const revisitTokens = await clickTab(page, 'tokens');
  const revisitOrders = await clickTab(page, 'orders');
  const revisitJournal = await clickTab(page, 'journal');
  const revisitOverview = await clickTab(page, 'overview');
  expect(revisitTokens.paths).toHaveLength(0);
  expect(revisitOrders.paths).toHaveLength(0);
  expect(revisitJournal.paths).toHaveLength(0);
  expect(revisitOverview.paths).toHaveLength(0);
  expect(revisitTokens.ms).toBeLessThan(900);
  expect(revisitOrders.ms).toBeLessThan(900);
  expect(revisitJournal.ms).toBeLessThan(900);
  expect(revisitOverview.ms).toBeLessThan(900);
  expect(authRequests).not.toContain('/api/v1/auth/me');

  page.off('request', onRequest);
});
