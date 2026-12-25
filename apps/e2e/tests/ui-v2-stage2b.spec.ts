import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { generateSync } from 'otplib';
import { Client } from 'pg';

const setupToken = process.env.SETUP_TOKEN ?? '';
const password = 'correct horse battery staple';
const usdc = '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d';
const based = '0x1d28d989f9e3ccb8b15d0cec601734514f958e4d';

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
  const email = `playwright-ui-v2-stage2b-${Date.now()}@example.com`;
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
}

async function styleOf(locator: Locator, keys: string[]): Promise<Record<string, string>> {
  return locator.evaluate((element, styleKeys) => {
    const style = getComputedStyle(element);
    return Object.fromEntries(styleKeys.map((key) => [key, style.getPropertyValue(key).trim()]));
  }, keys);
}

async function waitLoaded(page: Page): Promise<void> {
  await expect(page.getByRole('status', { name: 'Загрузка страницы' })).toHaveCount(0);
}

async function probeTotp(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const overlay = document.createElement('div');
    overlay.className = 'om-totp-overlay';
    const panel = document.createElement('div');
    panel.className =
      'om-totp-modal dialog-panel-enter w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl';
    const hint = document.createElement('p');
    hint.className = 'mt-1 text-sm text-zinc-500';
    const input = document.createElement('input');
    input.className =
      'ui-input mt-3 h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition-all font-mono tracking-[0.3em]';
    const error = document.createElement('p');
    error.className = 'mt-2 text-sm text-red-700';
    const primary = document.createElement('button');
    primary.dataset.variant = 'primary';
    primary.className =
      'ui-button inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-medium text-emerald-800 shadow-sm';
    const ghost = document.createElement('button');
    ghost.dataset.variant = 'ghost';
    ghost.className =
      'ui-button inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium';
    panel.append(hint, input, error, primary, ghost);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    const panelStyle = getComputedStyle(panel);
    const inputStyle = getComputedStyle(input);
    const errorStyle = getComputedStyle(error);
    const primaryStyle = getComputedStyle(primary);
    const ghostStyle = getComputedStyle(ghost);
    const result = {
      radius: panelStyle.borderRadius,
      background: panelStyle.backgroundColor,
      border: panelStyle.borderColor,
      inputHeight: inputStyle.height,
      inputRadius: inputStyle.borderRadius,
      inputBorder: inputStyle.borderColor,
      inputBackground: inputStyle.backgroundColor,
      errorColor: errorStyle.color,
      primaryHeight: primaryStyle.height,
      primaryRadius: primaryStyle.borderRadius,
      primaryBackground: primaryStyle.backgroundColor,
      primaryColor: primaryStyle.color,
      primaryFontSize: primaryStyle.fontSize,
      ghostHeight: ghostStyle.height,
      ghostColor: ghostStyle.color,
    };
    overlay.remove();
    return result;
  });
}

async function mockSwap(page: Page): Promise<void> {
  await page.route('**/api/v1/swap/config', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        enabled: true,
        killSwitch: false,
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
}

async function ensureSignal(page: Page, theme: 'Signal' | 'Signal Dark' = 'Signal'): Promise<void> {
  const html = page.locator('html');
  if (theme === 'Signal Dark') {
    await page.goto('/settings/interface');
    await page.getByRole('button', { name: 'Signal Dark', exact: true }).click();
  }
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', theme === 'Signal Dark' ? 'dark' : 'light');
  await expect(html).toHaveAttribute('data-ui', 'v2');
}

async function openBuyDrawer(
  page: Page,
  screenshot?: (name: string) => Promise<void>,
  shotName = 'buy-drawer.png',
): Promise<void> {
  await page.goto('/trading/tokens');
  await waitLoaded(page);
  const basedBlock = page.getByTestId('token-block-BASED');
  await expect(basedBlock).toBeVisible();
  await basedBlock.getByRole('button', { name: 'Купить' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('heading', { name: 'Создание ордера' })).toBeVisible();
  await page.waitForTimeout(150);
  if (screenshot) await screenshot(shotName);
}

test('UI 2.0 stage 2B styles trade drawers and journal modal, dark and rollback', async ({
  page,
}) => {
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockSwap(page);

  const assets = (
    (await (await page.request.get('/api/v1/assets')).json()) as {
      assets: Array<{ id: string; symbol: string; chainCode: string }>;
    }
  ).assets;
  const basedAssetId = assets.find(
    (asset) => asset.symbol === 'BASED' && asset.chainCode === 'bsc',
  )?.id;
  expect(basedAssetId).toBeDefined();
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

  await ensureSignal(page);

  const shotsDir = process.env.UI2_SHOTS_DIR;
  if (shotsDir) mkdirSync(shotsDir, { recursive: true });
  const shot = async (name: string) => {
    if (shotsDir) await page.screenshot({ path: join(shotsDir, name), fullPage: true });
  };

  await openBuyDrawer(page, shot);
  const modal = page.locator('.om-modal');
  expect(
    await styleOf(modal, [
      'border-radius',
      'background-color',
      'border-color',
      'font-family',
      'box-shadow',
    ]),
  ).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  expect((await styleOf(modal, ['font-family']))['font-family']).toContain('Inter');
  expect((await styleOf(modal, ['font-family']))['font-family']).not.toContain('Exo');
  expect((await styleOf(modal, ['box-shadow']))['box-shadow']).not.toBe('none');

  const title = modal.locator('.om-modal-title');
  expect(await styleOf(title, ['font-size', 'font-weight', 'color', 'font-family'])).toMatchObject({
    'font-size': '18px',
    'font-weight': '600',
    color: 'rgb(14, 22, 38)',
  });
  expect((await styleOf(title, ['font-family']))['font-family']).toContain('Inter');
  expect((await styleOf(title, ['font-family']))['font-family']).not.toContain('Exo');

  expect(
    await styleOf(modal.locator('.om-header'), ['border-bottom-width', 'border-bottom-color']),
  ).toMatchObject({
    'border-bottom-width': '1px',
    'border-bottom-color': 'rgb(231, 235, 242)',
  });
  expect(
    await styleOf(modal.locator('.om-footer'), ['border-top-width', 'border-top-color']),
  ).toMatchObject({
    'border-top-width': '1px',
    'border-top-color': 'rgb(231, 235, 242)',
  });

  const primary = modal.locator('.om-btn-primary');
  expect(
    await styleOf(primary, [
      'height',
      'border-radius',
      'background-color',
      'background-image',
      'color',
      'font-size',
      'font-weight',
    ]),
  ).toMatchObject({
    height: '40px',
    'border-radius': '14px',
    'background-color': 'rgb(31, 79, 255)',
    'background-image': 'none',
    color: 'rgb(255, 255, 255)',
    'font-size': '13px',
    'font-weight': '500',
  });
  expect(
    await styleOf(modal.locator('.om-btn-ghost'), [
      'height',
      'border-radius',
      'font-size',
      'color',
    ]),
  ).toMatchObject({
    height: '40px',
    'border-radius': '14px',
    'font-size': '13px',
    color: 'rgb(52, 64, 84)',
  });

  const payCard = modal.locator('.om-amount-card.om-pay-card').first();
  expect(
    await styleOf(payCard, ['border-radius', 'background-color', 'border-color']),
  ).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  const receiveCard = modal.locator('.om-amount-card.om-receive-card').first();
  expect(
    await styleOf(receiveCard, ['border-radius', 'background-color', 'border-color']),
  ).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(237, 242, 255)',
    'border-color': 'rgb(201, 216, 255)',
  });
  expect(
    await styleOf(modal.locator('.om-receive-row .om-amount-input').first(), [
      'font-size',
      'color',
      'font-family',
    ]),
  ).toMatchObject({
    'font-size': '36px',
    color: 'rgb(20, 63, 214)',
  });
  expect(
    await styleOf(modal.locator('.om-details'), [
      'border-radius',
      'background-color',
      'border-color',
    ]),
  ).toMatchObject({
    'border-radius': '14px',
    'background-color': 'rgb(248, 250, 252)',
    'border-color': 'rgb(231, 235, 242)',
  });

  // Footer info notice and sell tone mapping
  expect(
    await styleOf(modal.locator('.om-notice--info'), [
      'border-radius',
      'background-color',
      'border-color',
      'color',
    ]),
  ).toMatchObject({
    'border-radius': '14px',
    'background-color': 'rgb(237, 242, 255)',
    'border-color': 'rgb(201, 216, 255)',
    color: 'rgb(20, 63, 214)',
  });
  const sellTone = await modal.evaluate((element) => {
    const primary = element.querySelector('.om-btn-primary') as HTMLElement;
    primary.style.transition = 'none';
    element.classList.add('om-modal--sell');
    const tone = getComputedStyle(primary);
    const result = {
      background: tone.backgroundColor,
      border: tone.borderTopColor,
    };
    element.classList.remove('om-modal--sell');
    primary.style.transition = '';
    return result;
  });
  expect(sellTone).toMatchObject({
    background: 'rgb(185, 51, 75)',
    border: 'rgb(185, 51, 75)',
  });

  // Currency dropdown
  await modal.getByTestId('trade-source-select').click();
  const currencyMenu = modal.locator('.om-currency-menu');
  await expect(currencyMenu).toBeVisible();
  expect(
    await styleOf(currencyMenu, ['border-radius', 'background-color', 'border-color']),
  ).toMatchObject({
    'border-radius': '14px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  expect(
    await styleOf(currencyMenu.locator('.om-currency-option.is-active'), [
      'border-radius',
      'background-color',
      'color',
    ]),
  ).toMatchObject({
    'border-radius': '10px',
    'background-color': 'rgb(237, 242, 255)',
    color: 'rgb(20, 63, 214)',
  });
  await page.keyboard.press('Escape');

  // Automation TP/SL panels
  await modal.getByRole('switch', { name: 'Включить Автоматика' }).click();
  const automation = modal.getByTestId('trade-automation-block');
  await expect(automation).toBeVisible();
  expect(
    await styleOf(automation, ['border-radius', 'background-color', 'border-color']),
  ).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(248, 250, 252)',
    'border-color': 'rgb(231, 235, 242)',
  });
  expect(
    await styleOf(automation.locator('.om-mini-field--tp'), [
      'border-radius',
      'background-color',
      'border-color',
    ]),
  ).toMatchObject({
    'border-radius': '14px',
    'background-color': 'rgb(238, 250, 244)',
    'border-color': 'rgb(191, 232, 216)',
  });
  expect(
    await styleOf(automation.locator('.om-mini-field--sl'), [
      'border-radius',
      'background-color',
      'border-color',
    ]),
  ).toMatchObject({
    'border-radius': '14px',
    'background-color': 'rgb(255, 241, 243)',
    'border-color': 'rgb(246, 204, 212)',
  });
  await modal.getByRole('switch', { name: 'Включить Отложенная' }).click();
  const shift = modal.getByTestId('trade-shift-controls');
  await expect(shift).toBeVisible();
  expect(
    await styleOf(shift.locator('.om-shift-value'), ['background-color', 'color']),
  ).toMatchObject({
    'background-color': 'rgb(237, 242, 255)',
    color: 'rgb(20, 63, 214)',
  });
  expect(
    await styleOf(modal.locator('.om-amount-field--highlight .om-amount-input').first(), ['color']),
  ).toMatchObject({ color: 'rgb(20, 63, 214)' });
  if (shotsDir) await shot('buy-drawer-automation.png');
  await modal.getByRole('switch', { name: 'Включить Отложенная' }).click();
  await modal.getByRole('switch', { name: 'Включить Автоматика' }).click();

  const drawerBody = page.getByRole('dialog').locator('[data-drawer-body]');
  expect(
    await drawerBody.evaluate((element) => element.scrollHeight <= element.clientHeight + 1),
  ).toBe(true);

  // Manual order form controls
  await modal.getByRole('button', { name: 'Переключить на ручной режим' }).click();
  const manualForm = modal.locator('#manual-order-form');
  await expect(manualForm).toBeVisible();
  expect(
    await styleOf(manualForm.locator('.om-manual-note'), [
      'height',
      'border-radius',
      'border-color',
      'font-size',
    ]),
  ).toMatchObject({
    height: '36px',
    'border-radius': '14px',
    'border-color': 'rgb(214, 220, 231)',
    'font-size': '13px',
  });
  await shot('buy-drawer-manual.png');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Journal manual operation dialog shares the same UI 2.0 surface
  await page.goto('/trading/journal');
  await waitLoaded(page);
  await page.getByRole('button', { name: 'Новая операция' }).click();
  const journalModal = page.locator('.om-modal');
  await expect(journalModal.getByRole('heading', { name: 'Новая операция' })).toBeVisible();
  await page.waitForTimeout(150);
  await shot('journal-operation-modal.png');
  expect(
    await styleOf(journalModal, ['border-radius', 'background-color', 'border-color']),
  ).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  const seg = journalModal.locator('.om-seg').first();
  expect(
    await styleOf(seg, ['border-radius', 'background-color', 'border-color', 'padding']),
  ).toMatchObject({
    'border-radius': '10px',
    'background-color': 'rgb(238, 241, 246)',
    'border-color': 'rgb(231, 235, 242)',
    padding: '3px',
  });
  expect(
    await styleOf(seg.locator('button.active'), [
      'height',
      'border-radius',
      'background-color',
      'color',
      'font-weight',
    ]),
  ).toMatchObject({
    height: '32px',
    'border-radius': '10px',
    'background-color': 'rgb(255, 255, 255)',
    color: 'rgb(20, 63, 214)',
    'font-weight': '600',
  });
  expect(
    await styleOf(journalModal.locator('.om-wallet-card'), [
      'border-radius',
      'background-color',
      'border-color',
    ]),
  ).toMatchObject({
    'border-radius': '14px',
    'background-color': 'rgb(248, 250, 252)',
    'border-color': 'rgb(231, 235, 242)',
  });
  expect(
    await styleOf(journalModal.locator('.om-date-pill button'), [
      'border-top-width',
      'border-radius',
      'background-color',
      'box-shadow',
      'padding',
    ]),
  ).toMatchObject({
    'border-top-width': '0px',
    'border-radius': '0px',
    'background-color': 'rgba(0, 0, 0, 0)',
    'box-shadow': 'none',
    padding: '0px',
  });
  // Non-exchange journal mode and validation error notice
  await journalModal.getByRole('button', { name: 'Пополнение' }).click();
  await expect(journalModal).toHaveClass(/om-modal--deposit/);
  await journalModal.getByRole('button', { name: 'Сохранить' }).click();
  const errorNotice = journalModal.locator('.om-notice--error');
  await expect(errorNotice).toBeVisible();
  expect(
    await styleOf(errorNotice, ['border-radius', 'background-color', 'border-color', 'color']),
  ).toMatchObject({
    'border-radius': '14px',
    'background-color': 'rgb(255, 241, 243)',
    'border-color': 'rgb(246, 204, 212)',
    color: 'rgb(159, 42, 64)',
  });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // TOTP step-up surface tokens (portal marker used by trade execution)
  const totp = await probeTotp(page);
  expect(totp).toMatchObject({
    radius: '16px',
    background: 'rgb(255, 255, 255)',
    border: 'rgb(231, 235, 242)',
    inputHeight: '36px',
    inputRadius: '14px',
    inputBorder: 'rgb(214, 220, 231)',
    inputBackground: 'rgb(255, 255, 255)',
    errorColor: 'rgb(159, 42, 64)',
    primaryHeight: '36px',
    primaryRadius: '14px',
    primaryBackground: 'rgb(31, 79, 255)',
    primaryColor: 'rgb(255, 255, 255)',
    primaryFontSize: '13px',
    ghostHeight: '36px',
    ghostColor: 'rgb(52, 64, 84)',
  });

  // Mobile layout stays within the viewport
  await page.setViewportSize({ width: 390, height: 844 });
  await openBuyDrawer(page, shot, 'buy-drawer-mobile.png');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  expect(
    await page
      .locator('.om-modal')
      .evaluate((element) => element.scrollWidth - element.clientWidth),
  ).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });

  // Dark theme
  await ensureSignal(page, 'Signal Dark');
  await openBuyDrawer(page, shot, 'buy-drawer-dark.png');
  const darkModal = page.locator('.om-modal');
  expect(await styleOf(darkModal, ['background-color', 'border-color', 'color'])).toMatchObject({
    'background-color': 'rgb(21, 29, 43)',
    'border-color': 'rgb(38, 50, 72)',
    color: 'rgb(236, 242, 255)',
  });
  expect(await styleOf(darkModal.locator('.om-modal-title'), ['color'])).toMatchObject({
    color: 'rgb(236, 242, 255)',
  });
  expect(
    await styleOf(darkModal.locator('.om-btn-primary'), ['background-color', 'color']),
  ).toMatchObject({
    'background-color': 'rgb(79, 115, 255)',
    color: 'rgb(255, 255, 255)',
  });
  expect(
    await styleOf(darkModal.locator('.om-details'), ['background-color', 'border-color', 'color']),
  ).toMatchObject({
    'background-color': 'rgb(27, 37, 54)',
    'border-color': 'rgb(38, 50, 72)',
  });
  const totpDark = await probeTotp(page);
  expect(totpDark).toMatchObject({
    radius: '16px',
    background: 'rgb(21, 29, 43)',
    border: 'rgb(38, 50, 72)',
    inputHeight: '36px',
    inputBorder: 'rgb(54, 71, 97)',
    inputBackground: 'rgb(21, 29, 43)',
    errorColor: 'rgb(255, 159, 176)',
    primaryHeight: '36px',
    primaryBackground: 'rgb(79, 115, 255)',
    primaryColor: 'rgb(255, 255, 255)',
    ghostHeight: '36px',
    ghostColor: 'rgb(197, 208, 226)',
  });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Studio legacy restores the original modal styling
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Студия', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'studio');
  await expect(page.locator('html')).not.toHaveAttribute('data-ui', 'v2');
  await expect(page.locator('html')).not.toHaveAttribute('data-ui-scope');
  await openBuyDrawer(page);
  const legacyModal = page.locator('.om-modal');
  const legacyStyle = await styleOf(legacyModal, [
    'border-radius',
    'font-family',
    'background-image',
  ]);
  expect(legacyStyle['border-radius']).toBe('28px');
  expect(legacyStyle['font-family']).toContain('Exo');
  expect(legacyStyle['background-image']).not.toBe('none');
  expect(
    (await styleOf(legacyModal.locator('.om-btn-primary'), ['background-image']))[
      'background-image'
    ],
  ).toContain('linear-gradient');
});
