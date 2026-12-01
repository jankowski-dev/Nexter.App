import { expect, test, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { generateSync } from 'otplib';
import { Client } from 'pg';

const setupToken = process.env.SETUP_TOKEN ?? '';
const password = 'correct horse battery staple';
const bscRpcUrl = process.env.BSC_RPC_URL ?? '';
const LINK_BSC_CONTRACT = '0xf8a0bf9cf54bb92f17374d9e9a321e6a111a51bd';

let rpcServer: Server | null = null;

function abiString(value: string): string {
  const hex = Buffer.from(value, 'utf8').toString('hex');
  const padded = hex.padEnd(Math.ceil(hex.length / 64) * 64, '0');
  const length = (hex.length / 2).toString(16).padStart(64, '0');
  return `0x${(32).toString(16).padStart(64, '0')}${length}${padded}`;
}

function rpcCallResult(data: string): string {
  if (data.startsWith('0x06fdde03')) return abiString('Chainlink');
  if (data.startsWith('0x95d89b41')) return abiString('LINK');
  if (data.startsWith('0x313ce567')) return `0x${(18).toString(16).padStart(64, '0')}`;
  return `0x${'0'.repeat(64)}`;
}

function startMockBscRpc(url: URL): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      if (request.method === 'GET') {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ ok: true }));
        return;
      }

      let body = '';
      request.on('data', (chunk: Buffer) => {
        body += chunk.toString();
      });
      request.on('end', () => {
        let payload: { id?: unknown; method?: unknown; params?: unknown } = {};
        try {
          payload = JSON.parse(body) as typeof payload;
        } catch {
          response.writeHead(400, { 'content-type': 'application/json' });
          response.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700 } }));
          return;
        }

        const method = typeof payload.method === 'string' ? payload.method : '';
        const params = Array.isArray(payload.params) ? payload.params : [];
        const call = (params[0] ?? {}) as { data?: unknown };
        const data = typeof call.data === 'string' ? call.data : '';
        const result =
          method === 'eth_chainId'
            ? '0x38'
            : method === 'eth_call'
              ? rpcCallResult(data)
              : `0x${'0'.repeat(64)}`;

        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ jsonrpc: '2.0', id: payload.id ?? 1, result }));
      });
    });

    server.once('error', reject);
    server.listen(Number(url.port), url.hostname, () => resolve(server));
  });
}

async function selectGroupFilter(page: Page, groupId: string): Promise<void> {
  const filter = page.locator('select[aria-label="Группа токенов"]');
  await filter.selectOption(groupId);
}

test.skip(
  process.env.NEXTER_TEST_DB !== '1' || !bscRpcUrl,
  'Set NEXTER_TEST_DB=1, DATABASE_URL and BSC_RPC_URL (the suite starts a mock BSC RPC at that URL).',
);

test.beforeAll(async () => {
  if (process.env.NEXTER_TEST_DB !== '1') return;

  rpcServer = await startMockBscRpc(new URL(bscRpcUrl));

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    await client.query(
      'truncate table prices, market_quotes, audit_log, sessions, settings, rate_limits, users restart identity cascade',
    );
    await client.query(
      "delete from assets where chain_id = (select id from chains where code = 'bsc') and symbol not in ('USDC', 'XNY', 'BASED', 'APR', 'POP', 'LINK', 'BNB', 'USDT')",
    );
  } finally {
    await client.end();
  }
});

test.afterAll(async () => {
  if (!rpcServer) return;
  await new Promise<void>((resolve) => {
    rpcServer?.close(() => resolve());
  });
  rpcServer = null;
});

test('adds one token to two groups from the contract search', async ({ page }) => {
  const email = `playwright-token-groups-${Date.now()}@example.com`;

  await page.goto('/setup');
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

  const csrf =
    (await page.context().cookies()).find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  const headers = { 'x-csrf-token': csrf };

  const robotsResponse = await page.request.post('/api/v1/watchlist/groups', {
    headers,
    data: { name: 'Роботы' },
  });
  expect(robotsResponse.ok()).toBeTruthy();
  const robots = (await robotsResponse.json()) as { id: string };

  const groupsResponse = await page.request.get('/api/v1/watchlist/groups');
  const groups = (
    (await groupsResponse.json()) as {
      groups: Array<{ id: string; name: string; isDefault: boolean }>;
    }
  ).groups;
  const defaultGroup = groups.find((group) => group.isDefault);
  expect(defaultGroup).toBeDefined();

  const assetsResponse = await page.request.get('/api/v1/assets');
  const assets = (
    (await assetsResponse.json()) as {
      assets: Array<{ symbol: string; chainCode: string; contractAddress: string | null }>;
    }
  ).assets;
  const link = assets.find(
    (asset) =>
      asset.symbol === 'LINK' &&
      asset.chainCode === 'bsc' &&
      asset.contractAddress?.toLowerCase() === LINK_BSC_CONTRACT,
  );
  expect(link).toBeDefined();

  await page.goto('/watchlist');
  await page.getByRole('button', { name: 'Добавить актив' }).first().click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Добавить токен' })).toBeVisible();
  await dialog.getByLabel('Адрес контракта').fill(LINK_BSC_CONTRACT);
  await dialog.getByRole('button', { name: 'Найти' }).click();

  const robotsCheckbox = dialog.getByRole('checkbox', { name: 'Роботы' });
  await expect(robotsCheckbox).toBeVisible();
  await dialog.getByRole('checkbox', { name: 'Избранное' }).check();
  await robotsCheckbox.check();
  await dialog.getByRole('button', { name: 'Добавить в группу' }).click();

  await expect(dialog).toHaveCount(0);

  const tokenBlock = page.getByTestId('token-block-LINK');
  await expect(tokenBlock).toBeVisible();
  await expect(tokenBlock.getByText('Избранное', { exact: true })).toBeVisible();
  await expect(tokenBlock.getByText('Роботы', { exact: true })).toBeVisible();

  await selectGroupFilter(page, defaultGroup?.id ?? '');
  await expect(tokenBlock).toBeVisible();

  await selectGroupFilter(page, robots.id);
  await expect(tokenBlock).toBeVisible();
});
