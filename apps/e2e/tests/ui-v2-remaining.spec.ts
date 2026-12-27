import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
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
    await client.query(
      "delete from assets where chain_id = (select id from chains where code = 'bsc') and symbol not in ('USDC', 'XNY', 'BASED', 'APR', 'POP', 'LINK', 'BNB', 'USDT')",
    );
  } finally {
    await client.end();
  }
});

async function setupOwner(page: Page): Promise<void> {
  const email = `playwright-ui-v2-remaining-${Date.now()}@example.com`;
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

async function waitLoaded(page: Page): Promise<void> {
  await expect(page.getByRole('status', { name: 'Загрузка страницы' })).toHaveCount(0);
}

test('UI 2.0 covers Dashboard, Robots, Sandbox, Import, trade detail, borderless notes/tasks and journal modal', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const shotsDir = process.env.UI2_SHOTS_DIR;
  if (shotsDir) mkdirSync(shotsDir, { recursive: true });
  const shot = async (name: string) => {
    if (shotsDir) await page.screenshot({ path: join(shotsDir, name), fullPage: true });
  };

  const cookies = await page.context().cookies();
  const csrf = cookies.find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  const post = (url: string, data: Record<string, unknown>) =>
    page.request.post(url, { headers: { 'x-csrf-token': csrf }, data });
  const assets = (
    (await (await page.request.get('/api/v1/assets')).json()) as {
      assets: Array<{ id: string; symbol: string; chainId: string }>;
    }
  ).assets;
  const accounts = (
    (await (await page.request.get('/api/v1/accounts')).json()) as {
      accounts: Array<{ id: string; name: string; chainId: string | null }>;
    }
  ).accounts;
  const wallet = accounts.find((account) => account.name === 'Tangem BSC');
  const bySymbol = new Map(
    assets
      .filter((asset) => asset.chainId === wallet?.chainId)
      .map((asset) => [asset.symbol, asset]),
  );
  const usdt = bySymbol.get('USDT');
  const based = bySymbol.get('BASED');
  expect(usdt).toBeDefined();
  expect(based).toBeDefined();

  await post(`/api/v1/prices/${usdt!.id}`, { priceUsd: '1.00' });
  const depositResponse = await post('/api/v1/transactions', {
    type: 'deposit',
    accountId: wallet!.id,
    assetId: usdt!.id,
    amount: '500',
    usdValue: '500',
  });
  expect(depositResponse.status(), await depositResponse.text()).toBe(201);
  const watchResponse = await post('/api/v1/watchlist', { assetId: based!.id });
  expect(watchResponse.status(), await watchResponse.text()).toBeLessThan(300);
  await post(`/api/v1/prices/${based!.id}`, { priceUsd: '2.00' });
  const buyResponse = await post('/api/v1/transactions', {
    type: 'buy',
    accountId: wallet!.id,
    assetId: based!.id,
    amount: '50',
    quoteAssetId: usdt!.id,
    quoteAmount: '100',
  });
  expect(buyResponse.status(), await buyResponse.text()).toBe(201);
  const groups = (await (
    await page.request.get(`/api/v1/trade-groups?assetId=${based!.id}&view=active`)
  ).json()) as { data: Array<{ id: string }> };
  const tradeGroupId = groups.data[0]?.id;
  expect(tradeGroupId).toBeTruthy();

  const groupNote = await post('/api/v1/notes', {
    title: 'Текущая доработка Nexter',
    body: '1. Проверить UI',
  });
  expect(groupNote.status()).toBeLessThan(300);
  const botResponse = await post('/api/v1/trading-bots/bots', {
    name: 'Momentum BSC',
    strategyKey: 'momentum_breakout',
    tokenAssetIds: [based!.id],
    budgetUsd: '100',
  });
  if (botResponse.status() >= 300) {
    console.log('BOT_CREATE_FAILED', botResponse.status(), await botResponse.text());
  }

  // Signal White is the default theme and always runs on UI 2.0.
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-ui', 'v2');

  // Dashboard
  await page.goto('/dashboard');
  await waitLoaded(page);
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await page.waitForTimeout(200);
  await shot('remaining-dashboard.png');

  // Notes from Dashboard: title/body must be borderless on hover and focus.
  await page.locator('[data-note-row]').first().click();
  const noteDrawer = page.locator('.ws-note-canvas');
  await expect(noteDrawer).toBeVisible();
  if ((await noteDrawer.locator('textarea[aria-label="Текст заметки"]').count()) === 0) {
    await noteDrawer.getByRole('button', { name: 'Редактировать' }).click();
  }
  const noteTitle = noteDrawer.locator('input[aria-label="Заголовок заметки"]');
  await noteTitle.hover();
  await noteTitle.focus();
  const noteFieldStyles = await noteDrawer.evaluate((panel) => {
    const title = panel.querySelector('input[aria-label="Заголовок заметки"]') as HTMLElement;
    const body = panel.querySelector('textarea[aria-label="Текст заметки"]') as HTMLElement;
    const read = (element: HTMLElement) => {
      const style = getComputedStyle(element);
      return {
        borderTopWidth: style.borderTopWidth,
        borderRightWidth: style.borderRightWidth,
        borderBottomWidth: style.borderBottomWidth,
        borderLeftWidth: style.borderLeftWidth,
        boxShadow: style.boxShadow,
        outlineStyle: style.outlineStyle,
      };
    };
    return { title: read(title), body: read(body) };
  });
  expect(noteFieldStyles.title).toMatchObject({
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    boxShadow: 'none',
    outlineStyle: 'none',
  });
  expect(noteFieldStyles.body).toMatchObject({
    borderTopWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    borderRightWidth: '0px',
    boxShadow: 'none',
    outlineStyle: 'none',
  });
  await shot('remaining-note-drawer.png');
  await page.keyboard.press('Escape');
  await expect(noteDrawer).toHaveCount(0);

  // Tasks drawer: borderless title and description.
  await page.goto('/workspace/tasks');
  await waitLoaded(page);
  await page.getByRole('button', { name: 'Новая задача' }).first().click();
  const taskDrawer = page.locator('.ws-task-drawer');
  await expect(taskDrawer).toBeVisible();
  const taskTitle = taskDrawer.locator('input[aria-label="Название задачи"]');
  await taskTitle.hover();
  await taskTitle.focus();
  const taskFieldStyles = await taskDrawer.evaluate((panel) => {
    const title = panel.querySelector('input[aria-label="Название задачи"]') as HTMLElement;
    const body = panel.querySelector('textarea[aria-label="Описание"]') as HTMLElement;
    const read = (element: HTMLElement) => {
      const style = getComputedStyle(element);
      return {
        borderTopWidth: style.borderTopWidth,
        borderBottomWidth: style.borderBottomWidth,
        boxShadow: style.boxShadow,
        outlineStyle: style.outlineStyle,
      };
    };
    return { title: read(title), body: read(body) };
  });
  expect(taskFieldStyles.title).toMatchObject({
    borderTopWidth: '0px',
    borderBottomWidth: '0px',
    boxShadow: 'none',
    outlineStyle: 'none',
  });
  expect(taskFieldStyles.body).toMatchObject({
    borderTopWidth: '0px',
    borderBottomWidth: '0px',
    boxShadow: 'none',
    outlineStyle: 'none',
  });
  await page.keyboard.press('Escape');
  await expect(taskDrawer).toHaveCount(0);

  // Robots
  await page.goto('/trading/robots');
  await waitLoaded(page);
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await expect(page.locator('.trading-section-layout')).toBeVisible();
  await page.waitForTimeout(200);
  await shot('remaining-robots.png');
  await page.getByRole('button', { name: 'Добавить робота' }).first().click();
  const botDrawer = page.locator('.drawer-panel');
  await expect(botDrawer).toBeVisible();
  await page.waitForTimeout(150);
  await shot('remaining-robot-drawer.png');
  await page.keyboard.press('Escape');
  await expect(botDrawer).toHaveCount(0);

  // Sandbox
  await page.goto('/trading/sandbox');
  await waitLoaded(page);
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await expect(page.locator('.trading-section-layout')).toBeVisible();
  await page.waitForTimeout(200);
  await shot('remaining-sandbox.png');

  // Import + trade detail are inside UI 2.0 scope.
  await page.goto('/import');
  await waitLoaded(page);
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await shot('remaining-import.png');
  await page.goto(`/trading/trades/${tradeGroupId}`);
  await waitLoaded(page);
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await expect(page.getByRole('heading', { name: /BASED · сделка/ })).toBeVisible();
  await shot('remaining-trade-detail.png');

  // Journal manual-operation modal
  await page.goto('/trading/journal');
  await waitLoaded(page);
  await page.getByRole('button', { name: 'Новая операция' }).click();
  const journalModal = page.locator('.om-journal-modal');
  await expect(journalModal).toBeVisible();
  const journalTabs = journalModal.locator('.jop-tabs button');
  await expect(journalTabs).toHaveCount(4);
  await expect(journalTabs.filter({ hasText: 'Корректировка' })).toHaveCount(1);
  await expect(journalModal.locator('.om-seg-extra')).toHaveCount(0);
  await page.waitForTimeout(150);
  await shot('remaining-journal-modal.png');
  await journalModal.getByRole('button', { name: 'Пополнение' }).click();
  await expect(journalModal).toHaveClass(/om-modal--deposit/);
  await shot('remaining-journal-modal-deposit.png');
  await journalModal.getByRole('button', { name: 'Корректировка' }).click();
  await expect(journalModal.getByLabel('Причина')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Mobile overflow for newly covered pages.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    '/dashboard',
    '/trading/robots',
    '/trading/sandbox',
    `/trading/trades/${tradeGroupId}`,
  ]) {
    await page.goto(path);
    await waitLoaded(page);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
      `${path} mobile overflow`,
    ).toBeLessThanOrEqual(0);
  }
  await page.goto('/dashboard');
  await waitLoaded(page);
  await page.waitForTimeout(150);
  await shot('remaining-dashboard-mobile.png');
});
