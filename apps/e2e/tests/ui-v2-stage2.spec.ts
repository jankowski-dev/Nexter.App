import { expect, test, type Locator, type Page } from '@playwright/test';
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
  } finally {
    await client.end();
  }
});

async function setupOwner(page: Page): Promise<void> {
  const email = `playwright-ui-v2-stage2-${Date.now()}@example.com`;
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

test('Signal styles Trading and Finance, keeps dark and Studio rollback paths', async ({
  page,
}) => {
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  const shotsDir = process.env.UI2_SHOTS_DIR;
  if (shotsDir) mkdirSync(shotsDir, { recursive: true });
  const shot = async (name: string) => {
    if (shotsDir) await page.screenshot({ path: join(shotsDir, name), fullPage: true });
  };

  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-ui', 'v2');

  // Finance overview
  await page.goto('/finance');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await expect(page.locator('.finance-workspace .card').first()).toBeVisible();
  await waitLoaded(page);
  await page.waitForTimeout(200);
  await shot('finance-overview-light.png');
  expect(await styleOf(page.locator('#main h1'), ['font-size', 'font-weight'])).toMatchObject({
    'font-size': '29px',
    'font-weight': '400',
  });
  const financeTabs = page.getByRole('tablist', { name: 'Разделы финансов' });
  const financeOverviewTab = financeTabs.getByRole('tab', { name: 'Обзор' });
  await expect(financeOverviewTab).toHaveCSS('border-bottom-color', 'rgb(31, 79, 255)');
  expect(
    await styleOf(financeTabs, ['border-bottom-width', 'border-bottom-color', 'background-color']),
  ).toMatchObject({
    'border-bottom-width': '1px',
    'border-bottom-color': 'rgb(231, 235, 242)',
    'background-color': 'rgba(0, 0, 0, 0)',
  });
  expect(
    await styleOf(financeOverviewTab, [
      'border-bottom-width',
      'border-bottom-color',
      'border-radius',
      'background-color',
      'color',
      'font-weight',
    ]),
  ).toMatchObject({
    'border-bottom-width': '2px',
    'border-bottom-color': 'rgb(31, 79, 255)',
    'border-radius': '0px',
    'background-color': 'rgba(0, 0, 0, 0)',
    color: 'rgb(14, 22, 38)',
    'font-weight': '500',
  });
  expect(
    await styleOf(page.locator('.finance-workspace .card').first(), [
      'border-radius',
      'background-color',
      'border-color',
      'box-shadow',
    ]),
  ).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  await expect(page.getByRole('button', { name: 'Новая операция' })).toHaveCount(0);
  expect(
    await styleOf(page.locator('.finance-workspace .btn.soft-green').first(), [
      'height',
      'border-radius',
      'border-color',
      'color',
      'background-color',
      'font-size',
    ]),
  ).toMatchObject({
    height: '32px',
    'border-radius': '10px',
    'border-color': 'rgb(191, 232, 216)',
    color: 'rgb(11, 115, 89)',
    'background-color': 'rgb(238, 250, 244)',
    'font-size': '12px',
  });

  // Finance operation drawer uses the approved Variant A modal surface
  await page.locator('.capital-card .quick-row').getByRole('button', { name: 'Расход' }).click();
  const operationDrawer = page.locator('.drawer-panel.fin-modal');
  await expect(operationDrawer).toBeVisible();
  expect(
    await styleOf(operationDrawer, ['border-radius', 'background-color', 'border-color']),
  ).toMatchObject({
    'border-radius': '24px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  expect(
    await styleOf(operationDrawer.locator('.fin-amount-hero'), ['border-radius']),
  ).toMatchObject({
    'border-radius': '18px',
  });
  expect(
    await styleOf(operationDrawer.locator('.fin-field .ui-input').first(), [
      'height',
      'border-radius',
      'font-size',
    ]),
  ).toMatchObject({ height: '44px', 'border-radius': '14px', 'font-size': '14px' });
  await page.keyboard.press('Escape');
  await expect(operationDrawer).toHaveCount(0);

  // Finance journal
  await page.goto('/finance/journal');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await page.waitForTimeout(200);
  await shot('finance-journal-light.png');
  expect(
    await styleOf(page.locator('.ui-input').first(), [
      'height',
      'border-radius',
      'border-color',
      'font-size',
    ]),
  ).toMatchObject({
    height: '36px',
    'border-radius': '14px',
    'border-color': 'rgba(0, 0, 0, 0)',
    'font-size': '13px',
  });
  const financeJournalTabs = page.getByRole('tablist', {
    name: 'Тип операций журнала',
  });
  const activeFinancePeriod = await styleOf(financeJournalTabs.getByRole('tab').first(), [
    'height',
    'border-radius',
    'background-color',
    'color',
  ]);
  expect(activeFinancePeriod).toMatchObject({
    height: '32px',
    'border-radius': '999px',
    'background-color': 'rgb(237, 242, 255)',
    color: 'rgb(20, 63, 214)',
  });

  // Finance accounts and statistics
  await page.goto('/finance/accounts');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await page.waitForTimeout(200);
  await shot('finance-accounts-light.png');
  const addAccountCard = page.locator('.finance-workspace .account-add-card').first();
  await expect(addAccountCard).toBeVisible();
  expect(
    await styleOf(addAccountCard, ['border-radius', 'border-color', 'background-color']),
  ).toMatchObject({
    'border-radius': '16px',
    'border-color': 'rgb(214, 220, 231)',
    'background-color': 'rgb(248, 250, 252)',
  });

  await page.goto('/finance/statistics');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  const financeKpi = page.locator('.finance-workspace .kpi-card').first();
  await expect(financeKpi).toBeVisible();
  expect(
    await styleOf(financeKpi, ['border-radius', 'background-color', 'border-color']),
  ).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  const kpiAccent = await financeKpi.evaluate((element) => {
    const after = getComputedStyle(element, '::after');
    return { display: after.display, opacity: after.opacity };
  });
  expect(kpiAccent.display === 'none' || kpiAccent.opacity === '0').toBe(true);
  await page.waitForTimeout(200);
  await shot('finance-statistics-light.png');

  // Trading overview
  await page.goto('/trading');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await page.waitForTimeout(200);
  await shot('trading-overview-light.png');
  expect(await styleOf(page.locator('#main h1'), ['font-size', 'font-weight'])).toMatchObject({
    'font-size': '29px',
    'font-weight': '400',
  });
  const tradingSectionTabs = page.getByRole('tablist', { name: 'Разделы трейдинга' });
  expect(
    await styleOf(tradingSectionTabs.getByRole('tab', { name: 'Обзор' }), [
      'border-bottom-width',
      'border-bottom-color',
      'border-radius',
      'background-color',
      'color',
    ]),
  ).toMatchObject({
    'border-bottom-width': '2px',
    'border-bottom-color': 'rgb(31, 79, 255)',
    'border-radius': '0px',
    'background-color': 'rgba(0, 0, 0, 0)',
    color: 'rgb(14, 22, 38)',
  });
  expect(
    await styleOf(page.locator('#main .ui-card').first(), [
      'border-radius',
      'background-color',
      'border-color',
      'box-shadow',
    ]),
  ).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  const panelHeader = page.locator('#main .ui2-panel-header > div').first();
  await expect(panelHeader).toBeVisible();
  expect(await styleOf(panelHeader, ['font-size', 'font-weight', 'color'])).toMatchObject({
    'font-size': '16px',
    'font-weight': '600',
    color: 'rgb(14, 22, 38)',
  });
  expect(
    await styleOf(page.locator('#main .toc-stat-strip').first(), ['border-radius']),
  ).toMatchObject({ 'border-radius': '14px' });
  expect(
    await styleOf(page.locator('#main [data-metric-block]').first(), ['background-color']),
  ).toMatchObject({ 'background-color': 'rgb(248, 250, 252)' });

  // Trading tokens
  await page.goto('/trading/tokens');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await page.waitForTimeout(200);
  await shot('trading-tokens-light.png');
  expect(await styleOf(page.locator('#main h1'), ['font-size', 'font-weight'])).toMatchObject({
    'font-size': '29px',
    'font-weight': '400',
  });
  expect(
    await styleOf(page.getByRole('button', { name: 'Новый актив' }).first(), [
      'height',
      'border-radius',
      'background-color',
      'font-size',
    ]),
  ).toMatchObject({
    height: '36px',
    'border-radius': '14px',
    'background-color': 'rgb(31, 79, 255)',
    'font-size': '13px',
  });
  expect(
    await styleOf(page.getByRole('button', { name: 'Новая группа' }).first(), [
      'height',
      'border-radius',
      'background-color',
      'border-color',
    ]),
  ).toMatchObject({
    height: '36px',
    'border-radius': '14px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  expect(
    await styleOf(page.locator('.ui-input').first(), [
      'height',
      'border-radius',
      'border-color',
      'font-size',
    ]),
  ).toMatchObject({
    height: '36px',
    'border-radius': '14px',
    'border-color': 'rgba(0, 0, 0, 0)',
    'font-size': '13px',
  });
  const tokenGroups = page.getByRole('tablist', { name: 'Группы токенов' });
  expect(
    await styleOf(tokenGroups.locator('[role="tab"][aria-selected="true"]').first(), [
      'height',
      'border-radius',
      'background-color',
      'color',
    ]),
  ).toMatchObject({
    height: '32px',
    'border-radius': '999px',
    'background-color': 'rgb(237, 242, 255)',
    color: 'rgb(20, 63, 214)',
  });

  // Trading orders
  await page.goto('/trading/orders');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  const orderTabs = page.getByRole('tablist', { name: 'Фильтр ордеров' });
  expect(
    await styleOf(orderTabs.getByRole('tab').first(), [
      'height',
      'border-radius',
      'background-color',
      'color',
    ]),
  ).toMatchObject({
    height: '32px',
    'border-radius': '999px',
    'background-color': 'rgb(237, 242, 255)',
    color: 'rgb(20, 63, 214)',
  });
  expect(
    await styleOf(page.locator('#main .ui2-menu-trigger').first(), [
      'height',
      'border-radius',
      'border-color',
    ]),
  ).toMatchObject({
    height: '36px',
    'border-radius': '14px',
    'border-color': 'rgb(214, 220, 231)',
  });
  await page.waitForTimeout(200);
  await shot('trading-orders-light.png');

  // Trading journal
  await page.goto('/trading/journal');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await page.waitForTimeout(200);
  await shot('trading-journal-light.png');
  expect(
    await styleOf(page.getByRole('button', { name: 'Новая операция' }).first(), [
      'height',
      'border-radius',
      'background-color',
    ]),
  ).toMatchObject({
    height: '36px',
    'border-radius': '14px',
    'background-color': 'rgb(31, 79, 255)',
  });
  expect(
    await styleOf(page.getByRole('tablist', { name: 'Фильтр журнала' }).getByRole('tab').first(), [
      'height',
      'border-radius',
      'background-color',
      'color',
    ]),
  ).toMatchObject({
    height: '32px',
    'border-radius': '999px',
    'background-color': 'rgb(237, 242, 255)',
    color: 'rgb(20, 63, 214)',
  });
  expect(
    await styleOf(page.locator('.ui-input').first(), ['height', 'border-radius', 'font-size']),
  ).toMatchObject({ height: '36px', 'border-radius': '14px', 'font-size': '13px' });

  // Trading statistics
  await page.goto('/trading/statistics');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  const statsPage = page.locator('.cs-page').first();
  await expect(statsPage).toBeVisible();
  expect(await styleOf(statsPage, ['color'])).toMatchObject({ color: 'rgb(14, 22, 38)' });
  const statsKpi = page.locator('.cs-kpi').first();
  await expect(statsKpi).toBeVisible();
  expect(
    await styleOf(statsKpi, ['border-radius', 'background-color', 'border-color']),
  ).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  await page.waitForTimeout(200);
  await shot('trading-statistics-light.png');

  // Remaining Trading pages and Dashboard are part of the unified UI 2.0 scope.
  for (const path of ['/trading/robots', '/trading/sandbox', '/dashboard']) {
    await page.goto(path);
    await expect(html).toHaveAttribute('data-ui', 'v2');
    await expect(html).toHaveAttribute('data-design', 'signal');
    await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
    await waitLoaded(page);
    await expect(page.locator('#main .ui-card').first()).toBeVisible();
  }

  // Mobile overflow
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/finance/journal');
  await waitLoaded(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.goto('/trading/tokens');
  await waitLoaded(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  // Studio legacy rollback keeps the non-UI-2.0 controls.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Студия', exact: true }).click();
  await expect(html).toHaveAttribute('data-design', 'studio');
  await expect(html).not.toHaveAttribute('data-ui', 'v2');
  await expect(html).not.toHaveAttribute('data-ui-scope');
  await page.goto('/trading/tokens');
  await expect(html).not.toHaveAttribute('data-ui-scope');
  await waitLoaded(page);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(200);
  const legacyTokenButton = await styleOf(
    page.getByRole('button', { name: 'Новый актив' }).first(),
    ['height', 'background-color'],
  );
  // Studio legacy uses its compact toolbar control (the empty-state button stays 40px).
  expect(legacyTokenButton.height).toBe('36px');
  expect(legacyTokenButton['background-color']).not.toBe('rgb(91, 76, 240)');

  // Signal Dark theme
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Signal Dark', exact: true }).click();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await page.goto('/finance');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await expect(page.locator('.finance-workspace .card').first()).toBeVisible();
  await waitLoaded(page);
  await page.waitForTimeout(250);
  await shot('finance-overview-dark.png');
  expect(
    await styleOf(page.locator('.finance-workspace .card').first(), [
      'background-color',
      'border-color',
      'color',
    ]),
  ).toMatchObject({
    'background-color': 'rgb(21, 29, 43)',
    'border-color': 'rgb(38, 50, 72)',
    color: 'rgb(236, 242, 255)',
  });
  expect(
    await styleOf(page.locator('.finance-workspace .flow-metric.green b').first(), ['color']),
  ).toMatchObject({
    color: 'rgb(98, 211, 174)',
  });

  await page.goto('/trading');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await page.waitForTimeout(250);
  await shot('trading-overview-dark.png');
  expect(
    await styleOf(page.locator('#main .ui-card').first(), ['background-color', 'border-color']),
  ).toMatchObject({
    'background-color': 'rgb(21, 29, 43)',
    'border-color': 'rgb(38, 50, 72)',
  });
  expect(await styleOf(page.locator('#main h1'), ['color'])).toMatchObject({
    color: 'rgb(236, 242, 255)',
  });
});
