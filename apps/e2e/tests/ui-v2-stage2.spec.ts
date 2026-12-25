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

  // Finance overview: literal mock header, tabs and three tinted cards.
  await page.goto('/finance');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('.fa-page.fa-finance-overview')).toBeVisible();
  await expect(page.locator('.legacy-finance-workspace, .sf-page')).toHaveCount(0);
  await expect(page.locator('#main h1.display-title')).toHaveText('Обзор');
  await expect(page.locator('#main .view-head .eyebrow').first()).toHaveText('Finance');
  expect(
    await styleOf(page.locator('#main h1.display-title'), ['font-size', 'font-weight', 'color']),
  ).toMatchObject({
    'font-size': '29px',
    'font-weight': '400',
    color: 'rgb(14, 22, 38)',
  });
  const financeTabs = page.getByRole('tablist', { name: 'Разделы финансов' });
  await expect(financeTabs).toBeVisible();
  const financeOverviewTab = financeTabs.getByRole('tab', { name: 'Обзор' });
  await expect(financeOverviewTab).toHaveClass(/fa-tab/);
  await expect(financeOverviewTab).toHaveAttribute('aria-selected', 'true');
  await expect(financeOverviewTab).toHaveCSS('border-bottom-color', 'rgb(31, 79, 255)');
  expect(
    await styleOf(financeTabs, ['border-bottom-width', 'border-bottom-color', 'background-color']),
  ).toMatchObject({
    'border-bottom-width': '1px',
    'border-bottom-color': 'rgb(231, 235, 242)',
    'background-color': 'rgba(0, 0, 0, 0)',
  });
  const financeCards = await page.locator('.fin-overview-top > *').evaluateAll((elements) =>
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
  await expect(page.locator('.fin-cap-card.capital-card')).toContainText('Чистый капитал');
  await expect(page.locator('.soft-card.ice.fin-flow-card')).toContainText('Доходы');
  await expect(page.locator('.soft-card.lavender.fin-rates-card')).toContainText('Курсы');
  await expect(page.getByRole('button', { name: 'Новая операция' })).toBeVisible();
  await page.waitForTimeout(200);
  await shot('finance-overview-light.png');

  // Finance operation modal uses the literal mock modal surface.
  await page.getByRole('button', { name: 'Новая операция' }).click();
  const operationModal = page.locator('.overlay .modal.fin-modal.fin-operation-modal');
  await expect(operationModal).toBeVisible();
  await expect(operationModal).toHaveAttribute('role', 'dialog');
  await expect(operationModal).toHaveAttribute('aria-label', 'Новая операция');
  expect(
    await styleOf(operationModal, ['border-radius', 'background-color', 'border-left-color']),
  ).toMatchObject({
    'border-radius': '18px',
    'background-color': 'rgb(255, 255, 255)',
    'border-left-color': 'rgb(231, 235, 242)',
  });
  await expect(operationModal.locator('.m-body-grid')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(operationModal).toHaveCount(0);

  // Finance journal: mock toolbar, filter pills, search and ruled list.
  await page.goto('/finance/journal');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('#main h1.display-title')).toHaveText('Журнал операций');
  await expect(page.locator('.fa-page .fa-toolbar')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Новая операция' })).toBeVisible();
  const journalTabs = page.getByRole('tablist', { name: 'Тип операций журнала' });
  await expect(journalTabs).toBeVisible();
  const activeJournalTab = journalTabs.locator('.fa-pill.active');
  await expect(activeJournalTab).toHaveAttribute('role', 'tab');
  await expect(activeJournalTab).toHaveAttribute('aria-selected', 'true');
  expect(
    await styleOf(activeJournalTab, ['height', 'border-radius', 'background-color', 'color']),
  ).toMatchObject({
    height: '28px',
    'border-radius': '16px',
    'background-color': 'rgb(237, 242, 255)',
    color: 'rgb(14, 22, 38)',
  });
  expect(
    await styleOf(page.locator('.fa-toolbar .fa-search-input'), [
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

  // Finance accounts and statistics use the mock card grids and KPI tiles.
  await page.goto('/finance/accounts');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('.fa-page')).toBeVisible();
  await expect(page.locator('#main h1.display-title')).toHaveText('Счета');
  await expect(page.getByRole('button', { name: 'Новый счёт' })).toBeVisible();
  await expect(page.locator('.fa-page .fa-empty').first()).toBeVisible();
  await page.waitForTimeout(200);
  await shot('finance-accounts-light.png');

  await page.goto('/finance/statistics');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('#main h1.display-title')).toHaveText('Статистика');
  const financeKpi = page.locator('.fa-page .fa-kpi.kpi-card').first();
  await expect(financeKpi).toBeVisible();
  expect(
    await styleOf(financeKpi, ['border-radius', 'background-color', 'border-left-color']),
  ).toMatchObject({
    'border-radius': '13px',
    'background-color': 'rgb(255, 255, 255)',
    'border-left-color': 'rgb(231, 235, 242)',
  });
  await expect(page.locator('.fa-card').first()).toBeVisible();
  await page.waitForTimeout(200);
  await shot('finance-statistics-light.png');

  // Trading overview: mock header, tabs, summary cards and position panel.
  await page.goto('/trading');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await page.waitForTimeout(200);
  await shot('trading-overview-light.png');
  await expect(page.locator('#main h1.display-title')).toHaveText('Обзор');
  expect(
    await styleOf(page.locator('#main h1.display-title'), ['font-size', 'font-weight', 'color']),
  ).toMatchObject({
    'font-size': '29px',
    'font-weight': '400',
    color: 'rgb(14, 22, 38)',
  });
  const tradingActiveTab = page.locator('#main .fa-tabs .fa-tab.active');
  await expect(tradingActiveTab).toHaveText(/Обзор/);
  await expect(tradingActiveTab).toHaveAttribute('aria-current', 'page');
  await expect(tradingActiveTab).toHaveCSS('border-bottom-color', 'rgb(31, 79, 255)');
  const overviewCards = await page
    .locator('.fin-overview-top.trade-overview-top > *')
    .evaluateAll((elements) =>
      elements.map((element) => getComputedStyle(element).backgroundColor),
    );
  expect(overviewCards).toEqual(['rgb(255, 255, 255)', 'rgb(241, 246, 255)', 'rgb(244, 242, 255)']);
  expect(await styleOf(page.locator('#main .fa-pos-row.head'), ['color'])).toMatchObject({
    color: 'rgb(82, 94, 112)',
  });
  await expect(page.locator('#main .fa-pos-panel')).toBeVisible();

  // Trading tokens: compact primary button and ruled mock table.
  await page.goto('/trading/tokens');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('#main h1.display-title')).toHaveText('Токены');
  expect(
    await styleOf(page.getByRole('button', { name: 'Новый актив' }).first(), [
      'height',
      'border-radius',
      'background-color',
    ]),
  ).toMatchObject({
    height: '28px',
    'border-radius': '8px',
    'background-color': 'rgb(31, 79, 255)',
  });
  await expect(page.getByRole('button', { name: 'Новая группа' }).first()).toBeVisible();
  await expect(page.locator('.fa-token-row.head')).toBeVisible();
  await expect(page.locator('.fa-card .fa-token-row').first()).toBeVisible();
  await page.waitForTimeout(200);
  await shot('trading-tokens-light.png');

  // Trading orders / journal / statistics / robots / sandbox / dashboard keep the mock frame.
  await page.goto('/trading/orders');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('#main h1.display-title')).toHaveText('Ордера');
  await expect(page.locator('#main .fa-toolbar .fa-pill-row .fa-pill').first()).toBeVisible();
  await expect(page.locator('#main .fa-toolbar .fa-search-input')).toBeVisible();
  await page.waitForTimeout(200);
  await shot('trading-orders-light.png');

  await page.goto('/trading/journal');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  await expect(page.locator('#main h1.display-title')).toHaveText('Журнал');
  await expect(page.getByRole('button', { name: 'Новая операция' })).toBeVisible();
  await expect(page.locator('#main .fa-summary-strip .fa-kpi').first()).toBeVisible();
  await expect(page.locator('#main .fa-toolbar .fa-pill-row .fa-pill').first()).toBeVisible();
  await page.waitForTimeout(200);
  await shot('trading-journal-light.png');

  await page.goto('/trading/statistics');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await waitLoaded(page);
  const statsPage = page.getByTestId('crypto-statistics');
  await expect(statsPage.locator('.fa-page')).toBeVisible();
  await expect(statsPage.locator('#main h1.display-title, h1.display-title').first()).toHaveText(
    'Статистика',
  );
  const statsKpi = statsPage.locator('.fa-kpi').first();
  await expect(statsKpi).toBeVisible();
  expect(
    await styleOf(statsKpi, ['border-radius', 'background-color', 'border-left-color']),
  ).toMatchObject({
    'border-radius': '13px',
    'background-color': 'rgb(255, 255, 255)',
    'border-left-color': 'rgb(231, 235, 242)',
  });
  await page.waitForTimeout(200);
  await shot('trading-statistics-light.png');

  for (const path of ['/trading/robots', '/trading/sandbox', '/dashboard']) {
    await page.goto(path);
    await expect(html).toHaveAttribute('data-ui', 'v2');
    await expect(html).toHaveAttribute('data-design', 'signal');
    await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
    await waitLoaded(page);
    await expect(page.locator('#main .fa-page').first()).toBeVisible();
  }

  // Mobile overflow stays inside the viewport on the densest pages.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/finance/journal', '/trading/tokens', '/trading']) {
    await page.goto(path);
    await waitLoaded(page);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  }

  // Studio legacy rollback keeps the non-Signal controls.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Студия', exact: true }).click();
  await expect(html).toHaveAttribute('data-design', 'studio');
  await expect(html).not.toHaveAttribute('data-ui', 'v2');
  await expect(html).not.toHaveAttribute('data-ui-scope');
  await page.goto('/trading/tokens');
  await expect(html).not.toHaveAttribute('data-ui-scope');
  await waitLoaded(page);
  await expect(page.locator('.fa-token-row')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Новый актив' }).first()).toBeVisible();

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
    await styleOf(page.locator('.fa-page .fin-cap-card.capital-card'), [
      'background-color',
      'border-left-color',
      'color',
    ]),
  ).toMatchObject({
    'background-color': 'rgb(21, 29, 43)',
    'border-left-color': 'rgb(38, 50, 72)',
    color: 'rgb(236, 242, 255)',
  });
  expect(await styleOf(page.locator('#main h1.display-title'), ['color'])).toMatchObject({
    color: 'rgb(236, 242, 255)',
  });
  const darkSoftCards = await page
    .locator('.fin-overview-top .soft-card')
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
    await styleOf(page.locator('#main .trade-cap-card'), ['background-color', 'border-left-color']),
  ).toMatchObject({
    'background-color': 'rgb(21, 29, 43)',
    'border-left-color': 'rgb(38, 50, 72)',
  });
  expect(await styleOf(page.locator('#main h1.display-title'), ['color'])).toMatchObject({
    color: 'rgb(236, 242, 255)',
  });
  const darkTradeCards = await page
    .locator('.trade-overview-top .soft-card')
    .evaluateAll((elements) =>
      elements.map((element) => getComputedStyle(element).backgroundColor),
    );
  expect(darkTradeCards).toEqual(['rgb(23, 39, 66)', 'rgb(32, 31, 61)']);
});
