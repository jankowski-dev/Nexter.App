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

  // Finance overview: eyebrow Finance + thin display title over three tinted airy cards.
  await page.goto('/finance');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('.finance-workspace.sf-page')).toBeVisible();
  expect(
    await styleOf(page.locator('.sf-page h1.sf-eyebrow-h'), ['font-size', 'font-weight', 'color']),
  ).toMatchObject({
    'font-size': '29px',
    'font-weight': '400',
    color: 'rgb(14, 22, 38)',
  });
  expect(
    await styleOf(page.locator('.sf-page .sf-title'), ['font-size', 'font-weight']),
  ).toMatchObject({ 'font-size': '32px', 'font-weight': '300' });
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
    ]),
  ).toMatchObject({
    'border-bottom-width': '2px',
    'border-bottom-color': 'rgb(31, 79, 255)',
    'border-radius': '0px',
    'background-color': 'rgba(0, 0, 0, 0)',
    color: 'rgb(14, 22, 38)',
  });
  const financeCards = await page.locator('.sf-top-grid > *').evaluateAll((elements) =>
    elements.map((element) => {
      const style = getComputedStyle(element);
      return {
        background: style.backgroundColor,
        radius: style.borderRadius,
      };
    }),
  );
  expect(financeCards).toHaveLength(3);
  expect(financeCards.map((card) => card.background)).toEqual([
    'rgb(255, 255, 255)',
    'rgb(241, 246, 255)',
    'rgb(244, 242, 255)',
  ]);
  expect(financeCards.every((card) => card.radius === '16px')).toBe(true);
  await expect(page.getByRole('button', { name: 'Новая операция' })).toBeVisible();
  await page.waitForTimeout(200);
  await shot('finance-overview-light.png');

  // Finance operation drawer keeps the compact rounded modal surface.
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
  ).toMatchObject({ 'border-radius': '18px' });
  await page.keyboard.press('Escape');
  await expect(operationDrawer).toHaveCount(0);

  // Finance journal: airy toolbar with 30px filter pills and a 34px soft search field.
  await page.goto('/finance/journal');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('.sf-page .sf-journal-toolbar')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Новая операция' })).toBeVisible();
  expect(
    await styleOf(
      page.locator('.sf-journal-toolbar .ui-filter-tab[aria-selected="true"]').first(),
      ['height', 'border-radius', 'background-color', 'color'],
    ),
  ).toMatchObject({
    height: '32px',
    'border-radius': '999px',
    'background-color': 'rgb(237, 242, 255)',
    color: 'rgb(20, 63, 214)',
  });
  expect(
    await styleOf(page.locator('.sf-journal-tools .sf-search'), [
      'height',
      'border-radius',
      'background-color',
    ]),
  ).toMatchObject({
    height: '34px',
    'border-radius': '10px',
    'background-color': 'rgb(241, 246, 255)',
  });
  await page.waitForTimeout(200);
  await shot('finance-journal-light.png');

  // Finance accounts and statistics.
  await page.goto('/finance/accounts');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('.sf-page')).toBeVisible();
  await expect(page.locator('.sf-account-add')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Новый счёт' })).toBeVisible();
  await page.waitForTimeout(200);
  await shot('finance-accounts-light.png');

  await page.goto('/finance/statistics');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  const financeKpi = page.locator('.sf-page .kpi-card').first();
  await expect(financeKpi).toBeVisible();
  expect(
    await styleOf(financeKpi, ['border-radius', 'background-color', 'border-color']),
  ).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  await page.waitForTimeout(200);
  await shot('finance-statistics-light.png');

  // Trading overview: eyebrow + display h1, tinted summary cards and airy tables.
  await page.goto('/trading');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await page.waitForTimeout(200);
  await shot('trading-overview-light.png');
  expect(
    await styleOf(page.locator('#main h1.st-title'), ['font-size', 'font-weight', 'color']),
  ).toMatchObject({
    'font-size': '32px',
    'font-weight': '300',
    color: 'rgb(14, 22, 38)',
  });
  await expect(page.locator('#main h1')).toHaveText('Обзор');
  const tradingSectionTabs = page.getByRole('tablist', { name: 'Разделы трейдинга' });
  await expect(tradingSectionTabs.getByRole('tab', { name: 'Обзор' })).toHaveCSS(
    'border-bottom-color',
    'rgb(31, 79, 255)',
  );
  const overviewCards = await page
    .locator('.st-ov-top > .toc-summary-card')
    .evaluateAll((elements) =>
      elements.map((element) => getComputedStyle(element).backgroundColor),
    );
  expect(overviewCards).toHaveLength(3);
  expect(overviewCards[0]).toBe('rgb(255, 255, 255)');
  expect(new Set(overviewCards).size).toBe(3);
  expect(await styleOf(page.locator('#main .toc-pos-head'), ['color'])).toMatchObject({
    color: 'rgb(95, 107, 126)',
  });

  // Trading tokens: blue pill purchase actions on a clean ruled table.
  await page.goto('/trading/tokens');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('#main h1')).toHaveText('Токены');
  expect(
    await styleOf(page.getByRole('button', { name: 'Новый актив' }).first(), [
      'height',
      'border-radius',
      'background-color',
    ]),
  ).toMatchObject({
    height: '36px',
    'border-radius': '14px',
    'background-color': 'rgb(31, 79, 255)',
  });
  await expect(page.getByRole('button', { name: 'Новая группа' }).first()).toBeVisible();
  await page.waitForTimeout(200);
  await shot('trading-tokens-light.png');

  // Trading orders / journal / statistics / robots / sandbox / dashboard keep the Signal frame.
  await page.goto('/trading/orders');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('#main h1')).toHaveText('Ордера');
  await expect(page.getByRole('tablist', { name: 'Фильтр ордеров' })).toBeVisible();
  await page.waitForTimeout(200);
  await shot('trading-orders-light.png');

  await page.goto('/trading/journal');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('#main h1')).toHaveText('Журнал');
  await expect(page.getByRole('button', { name: 'Новая операция' })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Фильтр журнала' })).toBeVisible();
  await page.waitForTimeout(200);
  await shot('trading-journal-light.png');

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
    'border-radius': '14px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  await page.waitForTimeout(200);
  await shot('trading-statistics-light.png');

  for (const path of ['/trading/robots', '/trading/sandbox', '/dashboard']) {
    await page.goto(path);
    await expect(html).toHaveAttribute('data-ui', 'v2');
    await expect(html).toHaveAttribute('data-design', 'signal');
    await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
    await waitLoaded(page);
    await expect(page.locator('#main .ui-card').first()).toBeVisible();
  }

  // Mobile overflow stays inside the viewport on the densest pages.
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
  expect(legacyTokenButton.height).toBe('36px');
  expect(legacyTokenButton['background-color']).not.toBe('rgb(91, 76, 240)');

  // Signal Dark theme: navy surfaces and readable tinted cards.
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Signal Dark', exact: true }).click();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await page.goto('/finance');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await page.waitForTimeout(250);
  await shot('finance-overview-dark.png');
  expect(
    await styleOf(page.locator('.sf-page .sf-cap-card.capital-card'), [
      'background-color',
      'border-color',
      'color',
    ]),
  ).toMatchObject({
    'background-color': 'rgb(21, 29, 43)',
    'border-color': 'rgb(38, 50, 72)',
    color: 'rgb(236, 242, 255)',
  });
  expect(await styleOf(page.locator('.sf-page .sf-title'), ['color'])).toMatchObject({
    color: 'rgb(236, 242, 255)',
  });
  const darkSoftCards = await page
    .locator('.sf-page .sf-soft-card')
    .evaluateAll((elements) =>
      elements.map((element) => getComputedStyle(element).backgroundColor),
    );
  expect(darkSoftCards.slice(0, 2)).toEqual(['rgb(23, 39, 66)', 'rgb(32, 31, 61)']);

  await page.goto('/trading');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await page.waitForTimeout(250);
  await shot('trading-overview-dark.png');
  expect(
    await styleOf(page.locator('#main .st-cap-card'), ['background-color', 'border-color']),
  ).toMatchObject({
    'background-color': 'rgb(21, 29, 43)',
    'border-color': 'rgb(38, 50, 72)',
  });
  expect(await styleOf(page.locator('#main h1.st-title'), ['color'])).toMatchObject({
    color: 'rgb(236, 242, 255)',
  });
});
