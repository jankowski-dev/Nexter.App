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
  const usdtAssetId = assets.find(
    (asset) => asset.symbol === 'USDT' && asset.chainCode === 'bsc',
  )?.id;
  expect(basedAssetId).toBeDefined();
  expect(linkAssetId).toBeDefined();
  expect(usdtAssetId).toBeDefined();

  const accounts = (
    (await (await page.request.get('/api/v1/accounts')).json()) as {
      accounts: Array<{ id: string; name: string; type: string }>;
    }
  ).accounts;
  const walletAccount = accounts.find(
    (account) => account.name === 'Tangem BSC' && account.type === 'wallet',
  );
  expect(walletAccount).toBeDefined();

  const csrf =
    (await page.context().cookies()).find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  await page.request.post('/api/v1/transactions', {
    headers: { 'x-csrf-token': csrf },
    data: {
      type: 'deposit',
      accountId: walletAccount?.id,
      assetId: usdtAssetId,
      amount: '1000',
      usdValue: '1000',
    },
  });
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
  await expect(tradeHeader).toContainText('BSC');
  await expect(tradeHeader).toContainText('Создание ордера');
  await expect(tradeHeader.getByTestId('trade-header-network-badge')).toBeVisible();
  await expect(buyDrawer.getByRole('button', { name: 'Закрыть' })).toBeVisible();
  await expect(buyDrawer.getByRole('button', { name: 'Ручной учёт', exact: true })).toBeVisible();
  await expect(buyDrawer).toHaveClass(/size-xl/);
  const modalBody = buyDrawer.locator('.modal-body');
  expect(
    await modalBody.evaluate((element) => element.scrollHeight <= element.clientHeight + 1),
  ).toBe(true);
  await expect(buyDrawer.getByPlaceholder('0x…')).toHaveCount(0);
  await expect(buyDrawer.getByTestId('trade-source-select')).toContainText('USDC');
  const usdInput = buyDrawer.getByTestId('trade-usd-input');
  const tokenInput = buyDrawer.getByTestId('trade-token-input');
  await expect(usdInput).toHaveAttribute('placeholder', '0');
  await expect(tokenInput).toHaveAttribute('placeholder', '0');
  const dataPanel = buyDrawer.getByTestId('trade-data-panel');
  await expect(dataPanel).toContainText('Сводка ордера');

  await usdInput.fill('1');
  await expect(tokenInput).toHaveValue('2');
  await expect(buyDrawer.getByText('Получу, BASED')).toBeVisible();
  await expect(dataPanel).toContainText('Минимально получите');
  await expect(dataPanel).toContainText('Комиссия сети (gas)');
  await expect(dataPanel).toContainText('Влияние на цену');
  await expect(dataPanel).toContainText('Проскальзывание');
  await expect(dataPanel).toContainText('Курс');
  await expect(dataPanel).toContainText('Позиция после сделки');

  await tokenInput.fill('4');
  await expect(usdInput).toHaveValue('2');
  await usdInput.fill('1');
  await expect(tokenInput).toHaveValue('2');

  const sourceCards = buyDrawer.getByTestId('trade-source-select');
  await expect(sourceCards.locator('.m-pick-card.active')).toContainText('USDC');
  await expect(sourceCards.locator('.m-pick-card.active')).toHaveAttribute('aria-pressed', 'true');

  const automationSwitch = buyDrawer.getByRole('switch', { name: 'Включить Автоматика' });
  await expect(automationSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(buyDrawer.getByTestId('trade-automation-block')).toHaveCount(0);
  await automationSwitch.click();
  await expect(automationSwitch).toHaveAttribute('aria-checked', 'true');
  const automationBlock = buyDrawer.getByTestId('trade-automation-block');
  await expect(automationBlock).toBeVisible();
  await automationBlock.getByTestId('trade-take-profit-input').fill('10');
  await automationBlock.getByTestId('trade-stop-loss-input').fill('5');
  await expect(dataPanel).toContainText('Тейк-профит');
  await expect(dataPanel).toContainText('+10,0%');
  await expect(dataPanel).toContainText('Стоп-лосс');
  await expect(dataPanel).toContainText('−5,0%');

  const delayedSwitch = buyDrawer.getByRole('switch', { name: 'Включить Отложенная' });
  await expect(delayedSwitch).toHaveAttribute('aria-checked', 'false');
  await delayedSwitch.click();
  await expect(delayedSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(usdInput).toBeEnabled();
  await expect(tokenInput).toBeEnabled();
  await expect(tokenInput).toHaveClass(/text-sky-700/);
  await expect(buyDrawer.locator('.m-amount-card.is-delayed')).toHaveCount(1);
  await automationBlock.getByTestId('trade-take-profit-input').fill('2000');
  await expect(automationBlock).toContainText('допустимый диапазон 1–1000%');
  await expect(
    buyDrawer.getByRole('button', { name: 'Создать отложенную покупку' }),
  ).toBeDisabled();
  await automationBlock.getByTestId('trade-take-profit-input').fill('10');
  const shiftControls = buyDrawer.getByTestId('trade-shift-controls');
  await expect(shiftControls).toBeVisible();
  await expect(shiftControls).toContainText('−5%');
  await expect(dataPanel).toContainText('Позиция после исполнения');
  await expect(dataPanel).toContainText('Курс');
  await expect(dataPanel).toContainText('0,475');
  await expect(dataPanel).toContainText('сдвиг −5%');
  await expect(dataPanel).toContainText('Инвестировано');
  await expect(dataPanel).toContainText('К оплате при исполнении');
  await expect(dataPanel).not.toContainText('Минимально получите');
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
  await expect(buyDrawer.locator('.m-amount-card.is-delayed')).toHaveCount(0);
  await expect(dataPanel).toContainText('Позиция после сделки');
  await expect(dataPanel).toContainText('Минимально получите');
  await expect(tokenInput).toHaveValue('2');
  await expect(buyDrawer.getByRole('button', { name: 'Подключить кошелёк' })).toBeVisible();
  await expect(buyDrawer.getByText('Списать остаток')).toHaveCount(0);

  const manualForm = buyDrawer.locator('#manual-order-form');
  await buyDrawer.getByRole('button', { name: 'Ручной учёт', exact: true }).click();
  await expect(buyDrawer.getByRole('button', { name: 'Ончейн', exact: true })).toBeVisible();
  await expect(manualForm).toBeVisible();
  await expect(manualForm.getByText('Кошелёк')).toBeVisible();
  await expect(manualForm.getByText('Дата')).toBeVisible();
  await expect(manualForm.getByText('Заметка')).toBeVisible();
  await expect(buyDrawer.getByRole('switch', { name: 'Включить Отложенная' })).toHaveCount(0);
  await expect(buyDrawer.getByRole('switch', { name: 'Включить Автоматика' })).toBeVisible();
  await tokenInput.fill('8');
  await expect(usdInput).toHaveValue('4');
  await buyDrawer.getByRole('button', { name: 'Ончейн', exact: true }).click();
  await expect(tokenInput).toHaveValue('8');
  await expect(usdInput).toHaveValue('4');
  await buyDrawer.getByRole('button', { name: 'Ручной учёт', exact: true }).click();
  await expect(tokenInput).toHaveValue('8');
  await manualForm
    .locator('select')
    .nth(0)
    .selectOption(walletAccount?.id ?? '');
  await buyDrawer.getByRole('button', { name: 'Сохранить покупку' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate('document.body.style.overflow')).toBe('');

  // Re-open the ticket, switch to sell and exercise the real currency listbox.
  await basedBlock.getByRole('button', { name: 'Купить' }).click();
  const orderTicket = page.locator('.signal-order-modal');
  await expect(orderTicket.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
  const sellTab = orderTicket.getByRole('tab', { name: 'Продать' });
  await expect(sellTab).toBeEnabled({ timeout: 5_000 });
  await sellTab.click();
  await expect(orderTicket.getByRole('heading', { name: 'Закрытие ордера' })).toBeVisible();
  const sellCurrency = orderTicket.getByTestId('trade-source-select');
  await expect(sellCurrency).toHaveAttribute('aria-haspopup', 'listbox');
  await sellCurrency.click();
  const currencyList = orderTicket.getByRole('listbox', { name: 'Валюта получения' });
  await expect(currencyList).toBeVisible();
  await expect(orderTicket.getByRole('option', { name: /USDC/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(currencyList).toHaveCount(0);
  await expect(orderTicket).toBeVisible();
  await sellCurrency.click();
  await expect(currencyList).toBeVisible();
  await orderTicket.getByRole('option', { name: /USDC/ }).click();
  await expect(sellCurrency).toHaveAttribute('aria-expanded', 'false');
  await expect(sellCurrency).toContainText('USDC');
  await orderTicket.getByRole('button', { name: 'Закрыть' }).click();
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
