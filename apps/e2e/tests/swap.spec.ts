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
  await page.getByRole('button', { name: 'Открыть форму' }).click();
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
  await page.request.post(`/api/v1/prices/${basedAssetId}`, {
    headers: { 'x-csrf-token': csrf },
    data: { priceUsd: '0.5' },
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
  await expect(buyDrawer.getByTestId('trade-source-select')).toContainText('USDC');
  const usdInput = buyDrawer.getByTestId('trade-usd-input');
  const tokenInput = buyDrawer.getByTestId('trade-token-input');
  await expect(usdInput).toHaveAttribute('placeholder', '999');
  await expect(tokenInput).toHaveAttribute('placeholder', '999');
  await expect(buyDrawer.getByTestId('trade-data-panel')).toContainText('Предварительная сделка');

  await usdInput.fill('1');
  await expect(tokenInput).toHaveValue('2');
  const dataPanel = buyDrawer.getByTestId('trade-data-panel');
  await expect(dataPanel).toContainText('Получите BASED');
  await expect(dataPanel).toContainText('Минимум');
  await expect(dataPanel).toContainText('Газ');
  await expect(dataPanel).toContainText('Price impact');
  await expect(dataPanel).toContainText('Проскальзывание');
  await expect(dataPanel).toContainText('Курс покупки');
  await expect(dataPanel).toContainText('Токены');
  await expect(dataPanel).toContainText('Инвестиции');
  await expect(buyDrawer.getByTitle('Разница к рынку')).toBeVisible();

  await tokenInput.fill('4');
  await expect(usdInput).toHaveValue('2');
  await usdInput.fill('1');
  await expect(tokenInput).toHaveValue('2');

  await buyDrawer.getByTestId('trade-source-select').click();
  await expect(buyDrawer.getByRole('listbox', { name: 'Счёт USD' })).toBeVisible();
  await expect(buyDrawer.getByRole('option', { name: /USDC/ })).toBeVisible();
  await page.keyboard.press('Escape');

  const automationSwitch = buyDrawer.getByRole('switch', { name: 'Включить Автоматика' });
  await expect(automationSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(buyDrawer.getByTestId('trade-automation-block')).toHaveCount(0);
  await automationSwitch.click();
  await expect(automationSwitch).toHaveAttribute('aria-checked', 'true');
  const automationBlock = buyDrawer.getByTestId('trade-automation-block');
  await expect(automationBlock).toBeVisible();
  await automationBlock.getByTestId('trade-take-profit-input').fill('10');
  await automationBlock.getByTestId('trade-stop-loss-input').fill('5');
  await expect(dataPanel).toContainText('Тейки и стоп');
  await expect(dataPanel).toContainText('+10% / −5%');

  const delayedSwitch = buyDrawer.getByRole('switch', { name: 'Включить Отложенная' });
  await expect(delayedSwitch).toHaveAttribute('aria-checked', 'false');
  await delayedSwitch.click();
  await expect(delayedSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(usdInput).toBeEnabled();
  await expect(tokenInput).toBeEnabled();
  await expect(tokenInput).toHaveClass(/text-sky-700/);
  await expect(tokenInput.locator('..')).toHaveClass(/bg-sky-50/);
  await automationBlock.getByTestId('trade-take-profit-input').fill('2000');
  await expect(automationBlock).toContainText('допустимый диапазон 1–1000%');
  await expect(
    buyDrawer.getByRole('button', { name: 'Создать отложенную покупку' }),
  ).toBeDisabled();
  await automationBlock.getByTestId('trade-take-profit-input').fill('10');
  const shiftControls = buyDrawer.getByTestId('trade-shift-controls');
  await expect(shiftControls).toBeVisible();
  await expect(shiftControls).toContainText('−5%');
  await expect(dataPanel).toContainText('Отложенная сделка');
  await expect(dataPanel).toContainText('Курс покупки');
  await expect(dataPanel).toContainText('0,475');
  await expect(dataPanel).toContainText('Сдвиг');
  await expect(dataPanel).toContainText('Инвестиции');
  await expect(dataPanel).not.toContainText('Минимум');
  await shiftControls.getByRole('button', { name: '50%' }).click();
  await expect(dataPanel).toContainText('−50%');
  await expect(tokenInput).toHaveValue('4');
  await shiftControls.getByRole('button', { name: 'Уменьшить сдвиг на 1%' }).click();
  await expect(dataPanel).toContainText('−49%');
  await shiftControls.getByRole('button', { name: 'Увеличить сдвиг на 1%' }).click();
  await expect(dataPanel).toContainText('−50%');
  await tokenInput.fill('10');
  await expect(usdInput).toHaveValue('2.5');
  await usdInput.fill('1');
  await expect(tokenInput).toHaveValue('4');
  await expect(buyDrawer.getByRole('button', { name: 'Создать отложенную покупку' })).toBeEnabled();

  await delayedSwitch.click();
  await expect(delayedSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(usdInput).toBeEnabled();
  await expect(tokenInput).not.toHaveClass(/text-sky-700/);
  await expect(dataPanel).toContainText('Предварительная сделка');
  await expect(tokenInput).toHaveValue('2');
  await expect(buyDrawer.getByRole('button', { name: 'Подключить кошелёк' })).toBeVisible();
  await expect(buyDrawer.getByText('Списать остаток')).toHaveCount(0);

  const manualForm = buyDrawer.locator('#manual-order-form');
  await buyDrawer.getByRole('button', { name: 'Переключить на ручной режим' }).click();
  await expect(
    buyDrawer.getByRole('button', { name: 'Переключить на ончейн режим' }),
  ).toBeVisible();
  await expect(manualForm).toBeVisible();
  await expect(manualForm.getByText('Кошелёк')).toBeVisible();
  await expect(manualForm.getByText('Дата')).toBeVisible();
  await expect(manualForm.getByText('Заметка')).toBeVisible();
  await expect(buyDrawer.getByRole('switch', { name: 'Включить Отложенная' })).toHaveCount(0);
  await expect(buyDrawer.getByRole('switch', { name: 'Включить Автоматика' })).toBeVisible();
  await tokenInput.fill('8');
  await expect(usdInput).toHaveValue('4');
  await buyDrawer.getByRole('button', { name: 'Переключить на ончейн режим' }).click();
  await expect(tokenInput).toHaveValue('8');
  await expect(usdInput).toHaveValue('4');
  await buyDrawer.getByRole('button', { name: 'Переключить на ручной режим' }).click();
  await expect(tokenInput).toHaveValue('8');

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
