import { expect, test } from '@playwright/test';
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

test('bot create modal has no backtest action and the detail drawer keeps telemetry', async ({
  page,
}) => {
  const email = `playwright-bot-${Date.now()}@example.com`;
  const shotsDir = process.env.ROBOT_SHOTS_DIR;
  if (shotsDir) mkdirSync(shotsDir, { recursive: true });
  const shot = async (name: string) => {
    if (!shotsDir) return;
    await page.waitForTimeout(260);
    await page.screenshot({ path: join(shotsDir, name), fullPage: false });
  };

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

  const csrf =
    (await page.context().cookies()).find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  const assets = (
    (await (await page.request.get('/api/v1/assets')).json()) as {
      assets: Array<{ id: string; symbol: string; chainCode: string }>;
    }
  ).assets;
  const based = assets.find((asset) => asset.symbol === 'BASED' && asset.chainCode === 'bsc');
  const xny = assets.find((asset) => asset.symbol === 'XNY' && asset.chainCode === 'bsc');
  expect(based).toBeDefined();
  expect(xny).toBeDefined();
  await page.request.post('/api/v1/watchlist', {
    headers: { 'x-csrf-token': csrf },
    data: { assetId: based?.id },
  });
  await page.request.post('/api/v1/watchlist', {
    headers: { 'x-csrf-token': csrf },
    data: { assetId: xny?.id },
  });

  await page.goto('/trading');
  await page.getByRole('tab', { name: 'Роботы', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Статистика роботов' })).toHaveCount(0);
  await expect(page.getByTestId('robots-tab-all')).toHaveAttribute('aria-selected', 'true');
  for (const label of ['Все роботы', 'Работают', 'Остановлены', 'Черновики']) {
    await expect(page.getByRole('tab', { name: new RegExp(`^${label}`) })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Добавить робота' }).first().click();

  const botDialog = page.getByRole('dialog').filter({ hasText: 'Новый робот' });
  await expect(botDialog).toBeVisible();
  await botDialog.getByLabel('Название').fill('E2E робот');
  const basedCreateToken = botDialog.getByRole('button', { name: /BASED/ }).first();
  await basedCreateToken.click();
  await expect(basedCreateToken).toHaveAttribute('aria-pressed', 'true');

  await expect(botDialog.getByRole('button', { name: 'Тестировать' })).toHaveCount(0);
  await expect(botDialog.getByRole('heading', { name: 'Основное' })).toBeVisible();
  await expect(botDialog.getByRole('heading', { name: 'Риск и исполнение' })).toBeVisible();
  await expect(botDialog.getByLabel('Поиск токена')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await shot('robot-create.png');

  await botDialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const created = await page.request.post('/api/v1/trading-bots/bots', {
    headers: { 'x-csrf-token': csrf },
    data: {
      name: 'Telemetry bot',
      strategyKey: 'momentum_breakout',
      tokenAssetIds: [based?.id],
      budgetUsd: '1000',
      maxPositions: 5,
      positionSizePct: 20,
      feeBps: 25,
      slippageBps: 10,
      maxDailyLossPct: 10,
      cooldownMinutes: 15,
    },
  });
  expect(created.status()).toBe(201);

  await page.reload();
  await page.getByRole('tab', { name: 'Роботы', exact: true }).click();

  await expect(page.getByRole('button', { name: 'Настройки робота Telemetry bot' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Дублировать робота Telemetry bot' }),
  ).toBeVisible();

  await page.getByTestId('robots-tab-running').click();
  await expect(page.getByTestId('robots-tab-running')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Ничего не найдено.')).toBeVisible();
  await page.getByTestId('robots-tab-all').click();
  await expect(page.getByTestId('robots-tab-all')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Открыть робота Telemetry bot' })).toBeVisible();

  await page.getByRole('button', { name: 'Открыть робота Telemetry bot' }).click();
  const detailDialog = page.getByRole('dialog', { name: 'Telemetry bot', exact: true });
  await expect(detailDialog).toBeVisible();
  await expect(detailDialog.getByRole('button', { name: 'Тестировать' })).toHaveCount(0);
  await expect(detailDialog.getByRole('switch', { name: 'Запустить робота' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expect(detailDialog.getByRole('tab', { name: 'Обзор' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(detailDialog.getByText('PL за сегодня', { exact: true })).toBeVisible();
  await expect(detailDialog.getByText('Свободные стейблы', { exact: true })).toBeVisible();
  await expect(detailDialog.getByText('Капитал робота', { exact: true })).toBeVisible();
  await expect(detailDialog.getByRole('button', { name: 'Настройки' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(detailDialog.getByRole('button', { name: 'Параметры стратегии' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await detailDialog.getByRole('switch', { name: 'Запустить робота' }).click();
  await expect(detailDialog.getByRole('switch', { name: 'Остановить робота' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await detailDialog.getByRole('switch', { name: 'Остановить робота' }).click();
  await expect(detailDialog.getByRole('switch', { name: 'Запустить робота' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await shot('robot-detail-overview.png');
  const statsToggle = detailDialog.getByRole('button', { name: /^Статистика/ });
  await expect(statsToggle).toHaveAttribute('aria-expanded', 'false');
  await statsToggle.click();
  await expect(statsToggle).toHaveAttribute('aria-expanded', 'true');
  await statsToggle.click();
  await expect(detailDialog.getByText('Сигналы стратегии по токенам')).toHaveCount(0);

  await detailDialog.getByRole('tab', { name: /^Ордера/ }).click();
  await expect(detailDialog.getByRole('tab', { name: /^Ордера/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(detailDialog.getByRole('heading', { name: 'Ордера' })).toBeVisible();
  await expect(detailDialog.getByRole('tab', { name: 'Открытые' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await detailDialog.getByRole('tab', { name: 'Закрытые' }).click();
  await expect(detailDialog.getByRole('tab', { name: 'Закрытые' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(detailDialog.getByText('Закрытых ордеров нет.')).toBeVisible();
  await shot('robot-detail-orders.png');

  await detailDialog.getByRole('tab', { name: /^Журнал/ }).click();
  await expect(detailDialog.getByRole('heading', { name: 'Журнал бота' })).toBeVisible();
  await detailDialog.getByRole('tab', { name: 'Обзор' }).click();

  await detailDialog.getByRole('button', { name: 'Изменить' }).click();
  const editDialog = page.getByRole('dialog').filter({ hasText: 'Настройки робота' });
  await expect(editDialog).toBeVisible();
  await expect(detailDialog).toBeVisible();
  await expect(editDialog.getByRole('heading', { name: 'Основное' })).toBeVisible();
  await expect(editDialog.getByRole('heading', { name: /^Стратегия/ })).toBeVisible();
  await expect(editDialog.getByRole('heading', { name: 'Риск и исполнение' })).toBeVisible();
  await expect(editDialog.getByLabel('Поиск токена')).toBeVisible();
  await expect(editDialog.locator('input[aria-label="Бюджет, USD"]')).toBeDisabled();
  await shot('robot-edit.png');
  await editDialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(editDialog).toHaveCount(0);
  await expect(detailDialog).toBeVisible();

  const telemetryDownload = page.waitForEvent('download');
  await detailDialog.getByRole('button', { name: 'Телеметрия' }).click();
  expect((await telemetryDownload).suggestedFilename()).toContain('nexter-telemetry');
  await expect(page.getByRole('dialog')).toHaveCount(1);

  await detailDialog.getByRole('button', { name: 'Дублировать' }).click();
  const duplicateDialog = page.getByRole('dialog').filter({ hasText: 'Новый робот' });
  await expect(duplicateDialog).toBeVisible();
  await expect(duplicateDialog.getByLabel('Название')).toHaveValue('Telemetry bot (копия)');
  await expect(duplicateDialog.getByText('Выбрано: BASED')).toBeVisible();
  await shot('robot-duplicate.png');
  const basedToken = duplicateDialog.getByRole('button', { name: /BASED/ }).first();
  await expect(basedToken).toHaveAttribute('aria-pressed', 'true');
  await duplicateDialog.getByLabel('Название').fill('Telemetry bot 2');
  await basedToken.click();
  await expect(basedToken).toHaveAttribute('aria-pressed', 'false');
  const xnyToken = duplicateDialog.getByRole('button', { name: /XNY/ }).first();
  await expect(xnyToken).toHaveAttribute('aria-pressed', 'false');
  await xnyToken.click();
  await expect(xnyToken).toHaveAttribute('aria-pressed', 'true');
  await duplicateDialog.getByRole('button', { name: 'Создать' }).click();
  const newBotDetail = page.getByRole('dialog', { name: 'Telemetry bot 2', exact: true });
  await expect(newBotDetail).toBeVisible({ timeout: 20_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const panel = document.querySelector('.drawer-panel');
        return panel ? panel.scrollWidth - panel.clientWidth : 0;
      }),
    )
    .toBeLessThanOrEqual(0);
  await shot('robot-detail-mobile.png');
  await newBotDetail.getByRole('button', { name: 'Изменить' }).click();
  const mobileEdit = page.getByRole('dialog').filter({ hasText: 'Настройки робота' });
  await expect(mobileEdit).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const panels = document.querySelectorAll('.drawer-panel');
        const panel = panels[panels.length - 1];
        return panel ? panel.scrollWidth - panel.clientWidth : 0;
      }),
    )
    .toBeLessThanOrEqual(0);
  await shot('robot-edit-mobile.png');
  await mobileEdit.getByRole('button', { name: 'Отмена' }).click();
  await expect(mobileEdit).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await newBotDetail.getByLabel('Закрыть').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Открыть робота Telemetry bot 2' })).toBeVisible();

  // Verify the approved Variant A sheets under UI 2.0 as well.
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Включить UI 2.0', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-ui', 'v2');
  await page.goto('/trading');
  await page.getByRole('tab', { name: 'Роботы', exact: true }).click();
  await page.getByRole('button', { name: 'Открыть робота Telemetry bot', exact: true }).click();
  const ui2Detail = page.getByRole('dialog', { name: 'Telemetry bot', exact: true });
  await expect(ui2Detail).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-ui-scope', 'trading-finance');
  await expect(ui2Detail.getByRole('tab', { name: 'Обзор' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await shot('robot-detail-ui2.png');
  await ui2Detail.locator('[data-drawer-body]').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await shot('robot-detail-ui2-bottom.png');
  await ui2Detail.locator('[data-drawer-body]').evaluate((element) => {
    element.scrollTop = 0;
  });
  await ui2Detail.getByRole('button', { name: 'Изменить' }).click();
  const ui2Edit = page.getByRole('dialog').filter({ hasText: 'Настройки робота' });
  await expect(ui2Edit).toBeVisible();
  await shot('robot-edit-ui2.png');
  await ui2Edit.locator('[data-drawer-body]').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await shot('robot-edit-ui2-risk.png');
  await ui2Edit.getByRole('button', { name: 'Отмена' }).click();
  await expect(ui2Edit).toHaveCount(0);
  await ui2Detail.getByLabel('Закрыть').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
