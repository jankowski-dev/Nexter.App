import { expect, test } from '@playwright/test';
import { generateSync } from 'otplib';
import { Client } from 'pg';

const setupToken = process.env.SETUP_TOKEN ?? '';
const password = 'correct horse battery staple';
const wallet = '0x1111111111111111111111111111111111111111';
const usdc = '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d';
const based = '0x1d28d989f9e3ccb8b15d0cec601734514f958e4d';

test.skip(
  process.env.NEXTER_TEST_DB !== '1',
  'Set NEXTER_TEST_DB=1 and use a dedicated test database; this suite truncates auth tables.',
);

test.beforeAll(async () => {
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

test('buy drawer preview and manual operations UI', async ({ page }) => {
  const email = `playwright-swap-${Date.now()}@example.com`;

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
  await page.setViewportSize({ width: 1440, height: 900 });

  const swapsEnabled = true;

  await page.route('**/api/v1/swap/config', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        enabled: swapsEnabled,
        killSwitch: !swapsEnabled,
        providerConfigured: true,
        providerMode: 'gateway',
        walletConnectProjectId: '11111111111111111111111111111111',
        buildEnabled: true,
        executionEnabled: true,
        rpcConfigured: true,
        walletAllowlistConfigured: false,
        chains: [
          {
            code: 'bsc',
            chainId: 56,
            name: 'BNB Smart Chain',
            tokens: [
              { symbol: 'USDC', name: 'USD Coin', address: usdc, decimals: 18, native: false },
              { symbol: 'BASED', name: 'BASED', address: based, decimals: 18, native: false },
              {
                symbol: 'BNB',
                name: 'BNB',
                address: '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE',
                decimals: 18,
                native: true,
              },
            ],
            rpcConfigured: true,
            executionEnabled: true,
          },
        ],
        quoteTtlSeconds: 15,
        maxPriceImpactBps: 200,
        stepUpThresholdUsd: '500.00',
        defaultSlippageBps: 50,
        maxSlippageBps: 200,
      }),
    });
  });

  await page.route('**/api/v1/swap/preview', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        chain: 'bsc',
        tokenIn: { symbol: 'USDC', name: 'USD Coin', address: usdc, decimals: 18, native: false },
        tokenOut: { symbol: 'BASED', name: 'BASED', address: based, decimals: 18, native: false },
        amountIn: '1.000000000000000000',
        amountOut: '2.000000000000000000',
        minOut: '1.990000000000000000',
        slippageBps: 50,
        priceImpactBps: 10,
        amountInUsd: '1.00',
        amountOutUsd: '1.02',
        gasUsd: '0.01',
        routeId: 'route-ui',
        fetchedAt: new Date().toISOString(),
      }),
    });
  });

  await page.route('**/api/v1/swap/quote', async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        id: '11111111-1111-4111-8111-111111111111',
        chain: 'bsc',
        walletAddress: wallet,
        accountId: null,
        tokenIn: { symbol: 'USDC', name: 'USD Coin', address: usdc, decimals: 18, native: false },
        tokenOut: { symbol: 'BASED', name: 'BASED', address: based, decimals: 18, native: false },
        amountIn: '1.000000000000000000',
        amountOut: '2.000000000000000000',
        executedAmountIn: null,
        executedAmountOut: null,
        amountInUsd: '1.00',
        amountOutUsd: '0.99',
        minOut: '1.990000000000000000',
        slippageBps: 50,
        priceImpactBps: 10,
        gasUsd: '0.05000000',
        routeId: 'route-ui',
        status: 'QUOTED',
        reconciliationState: 'PENDING',
        reconciliationCheckedAt: null,
        reconciliationError: null,
        matchedBy: null,
        quoteExpiresAt: new Date(Date.now() + 15_000).toISOString(),
        builtAt: null,
        builtBlockNumber: null,
        deadline: null,
        submittedAt: null,
        confirmedAt: null,
        cancelledAt: null,
        confirmations: 0,
        txHash: null,
        blockNumber: null,
        networkFeeWei: null,
        networkFeeUsd: null,
        accountingTransactionId: null,
        tradeGroupId: null,
        createdAt: new Date().toISOString(),
        routerAddress: '0x6131B5fae19EA4f9D964eAc0408E4408b66337b5',
        calldata: null,
        transactionValue: null,
        gasEstimate: null,
        closeGroupIds: [],
        errors: [],
        events: [],
      }),
    });
  });

  const assets = (
    (await (await page.request.get('/api/v1/assets')).json()) as {
      assets: Array<{ id: string; symbol: string; chainCode: string }>;
    }
  ).assets;
  const basedAssetId = assets.find(
    (asset) => asset.symbol === 'BASED' && asset.chainCode === 'bsc',
  )?.id;
  const linkAssetId = assets.find(
    (asset) => asset.symbol === 'LINK' && asset.chainCode === 'bsc',
  )?.id;
  expect(basedAssetId).toBeDefined();
  expect(linkAssetId).toBeDefined();

  const csrf =
    (await page.context().cookies()).find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  await page.request.post('/api/v1/watchlist', {
    headers: { 'x-csrf-token': csrf },
    data: { assetId: basedAssetId },
  });

  await page.reload();
  await page.goto('/trading/tokens');
  const basedBlock = page.getByTestId('token-block-BASED');
  await expect(basedBlock).toBeVisible();
  await basedBlock.getByRole('button', { name: 'Купить' }).click();

  const buyDrawer = page.getByRole('dialog');
  await expect(buyDrawer.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
  const tradeHeader = buyDrawer.getByTestId('trade-header');
  await expect(tradeHeader).toContainText('BASED');
  await expect(tradeHeader).toContainText('BNB Smart Chain');
  await expect(tradeHeader).toContainText('Создание ордера');
  await expect(tradeHeader.getByTestId('trade-header-network-badge')).toBeVisible();
  await expect(buyDrawer.getByRole('button', { name: 'Закрыть' })).toHaveCount(0);
  await expect(
    buyDrawer.getByRole('button', { name: 'Переключить на ручной режим' }),
  ).toBeVisible();
  const drawerBody = buyDrawer.locator('[data-drawer-body]');
  expect(
    await drawerBody.evaluate((element) => element.scrollHeight <= element.clientHeight + 1),
  ).toBe(true);
  await expect(buyDrawer.getByPlaceholder('0x…')).toHaveCount(0);
  const amountInput = buyDrawer.getByTestId('trade-amount-input');
  await expect(amountInput).toHaveAttribute('placeholder', '999');
  await amountInput.fill('1');
  await expect(buyDrawer.getByText('Получите BASED')).toBeVisible();
  const receiveCard = buyDrawer.getByTestId('trade-receive-card');
  await expect(receiveCard).toContainText('Минимум');
  await expect(receiveCard).toContainText('Газ');
  await expect(receiveCard).toContainText('Price impact');
  await expect(receiveCard).toContainText('Проскальзывание');
  await expect(buyDrawer.getByText('2', { exact: true }).first()).toBeVisible();
  await expect(buyDrawer.getByTitle('Разница к рынку')).toBeVisible();

  await buyDrawer.getByRole('button', { name: 'Вводить в BASED' }).click();
  await expect(buyDrawer.getByRole('button', { name: 'Вводить в USDC' })).toBeVisible();
  await expect(amountInput).toHaveAttribute('aria-label', 'Количество BASED');
  await buyDrawer.getByRole('button', { name: 'Вводить в USDC' }).click();
  await expect(buyDrawer.getByRole('button', { name: 'Вводить в BASED' })).toBeVisible();
  await amountInput.fill('1');

  await buyDrawer.getByTestId('stablecoin-select-trigger').click();
  await expect(buyDrawer.getByRole('listbox', { name: 'Выбор стейблкоина' })).toBeVisible();
  await expect(buyDrawer.getByRole('option', { name: /USDC/ })).toBeVisible();
  await page.keyboard.press('Escape');

  const delayedSwitch = buyDrawer.getByRole('switch', { name: 'Включить Отложенная покупка' });
  await expect(delayedSwitch).toHaveAttribute('aria-checked', 'false');
  await delayedSwitch.click();
  await expect(delayedSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(amountInput).toBeDisabled();
  const delayedBlock = buyDrawer.getByTestId('trade-block-trade-delayed');
  const delayedAmountInput = buyDrawer.getByTestId('trade-delayed-amount-input');
  const delayedTriggerInput = buyDrawer.getByTestId('trade-delayed-trigger-input');
  await expect(delayedAmountInput).toBeVisible();
  await expect(delayedTriggerInput).toBeVisible();
  await delayedBlock.getByRole('button', { name: 'Вводить в BASED' }).click();
  await expect(delayedBlock.getByRole('button', { name: 'Вводить в USDC' })).toBeVisible();
  await delayedAmountInput.fill('10');
  await delayedTriggerInput.fill('2');
  await expect(delayedAmountInput).toHaveValue('10');
  await expect(buyDrawer.getByRole('button', { name: 'Создать отложенную покупку' })).toBeEnabled();
  await delayedBlock.getByRole('button', { name: 'Вводить в USDC' }).click();
  await expect(delayedAmountInput).toHaveValue('20');
  await expect(delayedTriggerInput).toHaveValue('2');
  await delayedSwitch.click();
  await expect(delayedSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(amountInput).toBeEnabled();

  const takeProfitSwitch = buyDrawer.getByRole('switch', { name: /Тейк-профит/ });
  const stopLossSwitch = buyDrawer.getByRole('switch', { name: /Стоп-лосс/ });
  await expect(takeProfitSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(stopLossSwitch).toHaveAttribute('aria-checked', 'false');
  await takeProfitSwitch.click();
  await expect(takeProfitSwitch).toHaveAttribute('aria-checked', 'true');
  const takeProfitInput = buyDrawer.getByTestId('trade-protection-sky-input');
  await expect(takeProfitInput).toBeVisible();
  await takeProfitInput.fill('10');
  await stopLossSwitch.click();
  await expect(stopLossSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(buyDrawer.getByTestId('trade-protection-rose-input')).toBeVisible();

  await expect(buyDrawer.getByRole('button', { name: 'Подключить кошелёк' })).toBeVisible();

  const manualForm = buyDrawer.locator('#manual-order-form');
  await buyDrawer.getByRole('button', { name: 'Переключить на ручной режим' }).click();
  await expect(
    buyDrawer.getByRole('button', { name: 'Переключить на ончейн режим' }),
  ).toBeVisible();
  await expect(manualForm).toBeVisible();
  await manualForm.getByLabel('Количество BASED').fill('2');
  await buyDrawer.getByRole('button', { name: 'Переключить на ончейн режим' }).click();
  await expect(amountInput).toHaveValue('1');
  await buyDrawer.getByRole('button', { name: 'Переключить на ручной режим' }).click();
  await expect(manualForm.getByLabel('Количество BASED')).toHaveValue('2');

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/trading/operations');
  await expect(page.getByRole('button', { name: 'Обмен on-chain' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Новая операция' }).click();
  const operationDrawer = page.getByRole('dialog');
  await expect(operationDrawer.getByRole('heading', { name: 'Новая операция' })).toBeVisible();
  for (const tab of ['Обмен', 'Пополнение', 'Вывод', 'Корректировка']) {
    await expect(operationDrawer.getByRole('button', { name: tab })).toBeVisible();
  }
  await expect(operationDrawer.getByRole('button', { name: 'Доход' })).toHaveCount(0);
  await operationDrawer.getByLabel('Закрыть').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const secondGroup = await page.request.post('/api/v1/watchlist/groups', {
    headers: { 'x-csrf-token': csrf },
    data: { name: 'Наблюдение' },
  });
  expect(secondGroup.status()).toBe(201);
  const secondGroupId = ((await secondGroup.json()) as { id: string }).id;
  await page.request.post('/api/v1/watchlist', {
    headers: { 'x-csrf-token': csrf },
    data: { assetId: linkAssetId, groupId: secondGroupId },
  });

  await page.goto('/trading/tokens');
  await expect(page.getByTestId('token-block-BASED')).toBeVisible();
  await expect(page.getByTestId('token-block-LINK')).toHaveCount(0);

  await page.goto('/trading');
  await expect(page.getByText('Операции в обработке')).toHaveCount(0);
  await expect(page.getByPlaceholder('0x…')).toHaveCount(0);
});
