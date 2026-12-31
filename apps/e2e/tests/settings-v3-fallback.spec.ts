import { expect, test } from '@playwright/test';
import { Client } from 'pg';
import {
  createGroup,
  csrfToken,
  enterV3,
  expandAll,
  helpWrapMetrics,
  openV3,
  resetTables,
  setupOwner,
  testPassword,
} from './settings-v3-helpers';

test.skip(
  process.env.NEXTER_TEST_DB !== '1',
  'Set NEXTER_TEST_DB=1 and use a dedicated test database; this suite truncates auth tables.',
);

test.beforeEach(async () => {
  await resetTables();
});

test('Signal remains intact and keeps its legacy Settings routes', async ({ page }) => {
  test.setTimeout(120_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const html = page.locator('html');
  await page.goto('/settings/interface');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(page.locator('.sl-v3-page')).toHaveCount(0);
  await expect(page.locator('#main h1.display-title')).toHaveText('Настройки');
  await expect(page.locator('.fa-set-nav a')).toHaveCount(21);

  await page.goto('/settings/general');
  await expect(page.getByText('Включать газ в стоимость покупки')).toBeVisible();
  await expect(page.locator('.fa-main-action-bar .fa-btn.primary')).toBeVisible();
  await page.goto('/settings/notes');
  await expect(page).toHaveURL(/\/settings\/tasks$/);
  await expect(page.getByRole('heading', { name: 'Задачи и заметки' })).toBeVisible();
  await page.goto('/settings/market');
  await expect(page).toHaveURL(/\/settings\/market$/);
  await expect(page.getByRole('heading', { name: 'Рынок и графики' })).toBeVisible();
  await page.goto('/settings/audit');
  await expect(page.getByRole('heading', { name: 'Аудит' })).toBeVisible();

  await page.goto('/settings/interface?nexter-design=signal-lab');
  await expect(html).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.locator('.sl-v3-page')).toBeVisible();
  await page.goto('/settings/interface?nexter-design=signal');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(page.locator('.sl-v3-page')).toHaveCount(0);
  await expect(page.locator('#main h1.display-title')).toHaveText('Настройки');
});

test('Signal Lab: design switch, legacy redirects, notes and read-only fallback URLs', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const html = page.locator('html');
  await page.goto('/settings/interface');
  await expect(html).toHaveAttribute('data-design', 'signal');

  await page
    .getByRole('group', { name: 'Дизайн' })
    .getByRole('button', { name: 'Дизайн Signal Lab', exact: true })
    .click();
  await expect(html).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.locator('.sl-v3-page')).toBeVisible();
  await expect(page.locator('.fa-set-nav')).toHaveCount(0);
  await expect(html).toHaveAttribute('data-page-scope', 'settings-workspace');
  await expandAll(page);

  await page.getByRole('button', { name: 'Дизайн Signal', exact: true }).click();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(page.locator('.sl-v3-page')).toHaveCount(0);
  await expect(page.locator('#main h1.display-title')).toHaveText('Настройки');
  await page.reload();
  await expect(html).toHaveAttribute('data-design', 'signal');

  await page
    .getByRole('group', { name: 'Дизайн' })
    .getByRole('button', { name: 'Дизайн Signal Lab', exact: true })
    .click();
  await expect(html).toHaveAttribute('data-design', 'signal-lab');
  await page.reload();
  await expect(html).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.locator('.sl-v3-page')).toBeVisible();
  await expect(page.locator('.sl-v3-command h1')).toHaveText('Интерфейс');

  const redirects: Array<[string, RegExp, string]> = [
    ['/settings/market', /\/settings\/trading\?group=market$/, 'market'],
    ['/settings/tokens', /\/settings\/trading\?group=tokens$/, 'tokens'],
    ['/settings/bots', /\/settings\/trading\?group=robot$/, 'robot'],
    ['/settings/viber', /\/settings\/notifications\?group=viber$/, 'viber'],
    ['/settings/export', /\/settings\/data\?group=export$/, 'export'],
  ];
  for (const [from, url, group] of redirects) {
    await page.goto(from);
    await expect(page).toHaveURL(url);
    await expect(page.locator('.sl-v3-page')).toBeVisible();
    await expect(
      page.locator(`.sl-v3-band[data-group-id="${group}"] .sl-v3-band-head`),
    ).toHaveAttribute('aria-expanded', 'true');
  }

  await page.goto('/settings/notes');
  await expect(page).toHaveURL(/\/settings\/notes$/);
  await expect(page.locator('.sl-v3-command h1')).toHaveText('Заметки');
  await expect(page.locator('.sl-v3-band[data-group-id="notes-store"]')).toHaveCount(1);
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/settings\/interface$/);
  await expect(page.locator('.sl-v3-command h1')).toHaveText('Интерфейс');

  for (const path of [
    '/settings/accounts',
    '/settings/accounting',
    '/settings/strategies',
    '/settings/audit',
    '/settings/system',
    '/settings/data-quality',
    '/settings/diagnostics',
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator('.sl-v3-page')).toHaveCount(0);
    await expect(page.locator('#main .fa-page')).toBeVisible();
    await expect(page.locator('#main')).not.toContainText('Страница не найдена');
  }

  await page.goto('/settings/interface?nexter-design=signal');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await page.goto('/settings/market');
  await expect(page).toHaveURL(/\/settings\/market$/);
  await expect(page.getByRole('heading', { name: 'Рынок и графики' })).toBeVisible();
  await page.goto('/settings/tokens');
  await expect(page).toHaveURL(/\/settings\/tokens$/);
  await expect(page.getByRole('heading', { name: 'Токены' })).toBeVisible();
  await page.goto('/settings/viber');
  await expect(page).toHaveURL(/\/settings\/viber$/);
  await expect(page.getByRole('heading', { name: 'ViberBot' })).toBeVisible();
});

test('Signal Lab Settings V3: notifications and AI forms save and validate', async ({ page }) => {
  test.setTimeout(180_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await enterV3(page);
  await openV3(page, '/settings/notifications');
  await expect(page.locator('.sl-v3-band')).toHaveCount(2);
  await expandAll(page);
  const inapp = page.locator('.sl-v3-band[data-group-id="inapp"]');
  const viber = page.locator('.sl-v3-band[data-group-id="viber"]');
  const botStopped = inapp.getByRole('switch', { name: 'Остановка робота' });
  await expect(botStopped).toHaveAttribute('aria-checked', 'true');
  await botStopped.click();
  await inapp.getByLabel('Интервал обновления списка').fill('45');
  await viber.getByRole('switch', { name: 'Изменение капитала' }).click();
  const frequency = viber.getByRole('group', { name: 'Частота доставки' });
  await frequency.getByRole('button', { name: 'Раз в день' }).click();
  const digest = viber.getByRole('combobox', { name: 'Время дайджеста' });
  await expect(digest).toBeEnabled();
  await digest.click();
  await page
    .getByRole('listbox', { name: 'Время дайджеста' })
    .getByRole('option', { name: '09:30' })
    .click();
  await page.route('**/api/v1/notifications/viber/test', async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ id: '33333333-3333-4333-8333-333333333333' }),
    });
  });
  await viber.getByRole('button', { name: 'Отправить тест' }).click();
  await expect(viber.locator('.sl-v3-status')).toContainText(
    'Тестовое сообщение поставлено в очередь',
  );
  await page.unroute('**/api/v1/notifications/viber/test');

  const save = page.getByRole('button', { name: 'Сохранить настройки' });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Сохранено');
  await page.reload();
  await expect(page.locator('.sl-v3-band')).toHaveCount(2);
  await expandAll(page);
  await expect(
    page.locator('.sl-v3-band[data-group-id="inapp"]').getByRole('switch', {
      name: 'Остановка робота',
    }),
  ).toHaveAttribute('aria-checked', 'false');
  await expect(
    page.locator('.sl-v3-band[data-group-id="inapp"]').getByLabel('Интервал обновления списка'),
  ).toHaveValue('45');
  await expect(
    page.locator('.sl-v3-band[data-group-id="viber"]').getByRole('switch', {
      name: 'Изменение капитала',
    }),
  ).toHaveAttribute('aria-checked', 'true');
  await expect(
    page.locator('.sl-v3-band[data-group-id="viber"]').getByRole('button', { name: 'Раз в день' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page
      .locator('.sl-v3-band[data-group-id="viber"]')
      .getByRole('combobox', { name: 'Время дайджеста' }),
  ).toContainText('09:30');

  await openV3(page, '/settings/ai');
  await expect(page.locator('.sl-v3-band')).toHaveCount(3);
  await expandAll(page);
  const enabled = page.getByRole('switch', { name: 'Включить ИИ-модуль' });
  if ((await enabled.getAttribute('aria-checked')) !== 'true') await enabled.click();
  const modelTrigger = page.getByRole('combobox', { name: 'Модель DeepSeek' });
  await modelTrigger.click();
  await page
    .getByRole('listbox', { name: 'Модель DeepSeek' })
    .getByRole('option', { name: 'DeepSeek V4 Pro — глубже' })
    .click();
  await page
    .getByRole('group', { name: 'Режим' })
    .getByRole('button', { name: 'Рассуждения' })
    .click();
  await page.getByLabel('API-ключ').fill('sk-test-e2e-only');
  const testButton = page.getByRole('button', { name: 'Проверить подключение' });
  await expect(testButton).toBeDisabled();
  const aiSave = page.getByRole('button', { name: 'Сохранить настройки' });
  await expect(aiSave).toBeEnabled();
  await aiSave.click();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Сохранено');
  await expect(page.getByLabel('API-ключ')).toHaveValue('');
  await expect(testButton).toBeEnabled();
  await page.route('**/api/v1/settings/ai/test', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        latencyMs: 12,
        model: 'deepseek-v4-pro',
        response: null,
        error: null,
      }),
    });
  });
  await testButton.click();
  await expect(page.locator('.sl-v3-band[data-group-id="ai-model"] .sl-v3-status')).toContainText(
    'Подключение работает · 12 мс · deepseek-v4-pro',
  );
  await page.unroute('**/api/v1/settings/ai/test');

  const audioInput = page.getByLabel('Максимальный размер аудио');
  await audioInput.fill('25');
  await expect(aiSave).toBeDisabled();
  await page.getByRole('button', { name: 'Применить лимит' }).click();
  await expect(page.locator('.sl-v3-band[data-group-id="ai-audio"] .sl-v3-status')).toContainText(
    'Лимит аудио должен быть целым числом от 1 до 20 МБ.',
  );
  await audioInput.fill('12');
  await page.getByRole('button', { name: 'Применить лимит' }).click();
  await expect(page.locator('.sl-v3-band[data-group-id="ai-audio"] .sl-v3-status')).toContainText(
    'Лимит аудио сохранён.',
  );
  await page.reload();
  await expect(page.locator('.sl-v3-band')).toHaveCount(3);
  await expandAll(page);
  await expect(page.getByLabel('Максимальный размер аудио')).toHaveValue('12');

  await expect(page.getByRole('button', { name: 'Удалить ключ' })).toBeVisible();
  await page.getByRole('button', { name: 'Удалить ключ' }).click();
  await expect(page.locator('.sl-v3-band[data-group-id="ai-model"] .sl-v3-status')).toContainText(
    'API-ключ удалён.',
  );
  await expect(page.getByRole('button', { name: 'Удалить ключ' })).toHaveCount(0);
});

test('Signal Lab Settings V3: finance and trading partial saves', async ({ page }) => {
  test.setTimeout(210_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await enterV3(page);
  const csrf = await csrfToken(page);
  const headers = { 'x-csrf-token': csrf };
  for (const currency of ['USD', 'EUR', 'CNY']) {
    const rate = currency === 'USD' ? '2.9210' : currency === 'EUR' ? '3.1960' : '0.4045';
    const response = await page.request.patch(`/api/v1/finance/rates/${currency}`, {
      headers,
      data: { rate },
    });
    expect(response.ok()).toBeTruthy();
  }
  const accountIds: string[] = [];
  for (const [index, name] of ['USD-счёт', 'BYN-счёт', 'Кошелёк BSC'].entries()) {
    const response = await page.request.post('/api/v1/finance/accounts', {
      headers,
      data: {
        name,
        kind: index === 2 ? 'investment' : 'card',
        currency: index === 0 ? 'USD' : 'BYN',
        openingBalance: '100',
        openingDate: '2026-05-27',
        fxRate: '1',
      },
    });
    expect(response.ok()).toBeTruthy();
    accountIds.push(((await response.json()) as { id: string }).id);
  }

  await openV3(page, '/settings/finance');
  await expect(page.locator('.sl-v3-band')).toHaveCount(2);
  await expandAll(page);
  const capitalBand = page.locator('.sl-v3-band[data-group-id="capital"]');
  await expect(capitalBand.locator('.sl-v3-field--account')).toHaveCount(3);
  await expect(capitalBand.locator('[role="switch"]')).toHaveCount(6);
  await expect(page.locator('#main table')).toHaveCount(0);
  await expect(page.locator('#main')).not.toContainText('НБРБ');
  await expect(page.getByRole('button', { name: 'Обновить из НБРБ' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Сохранить курсы' })).toHaveCount(0);
  const usdRate = page.getByLabel('Курс USD к BYN');
  await expect(usdRate).toHaveValue(/^2\.9210*$/);
  await expect(page.getByLabel('Курс EUR к BYN')).toHaveValue(/^3\.1960*$/);
  await expect(page.getByLabel('Курс CNY к BYN')).toHaveValue(/^0\.40450*$/);
  const capitalSwitch = page.getByRole('switch', { name: 'Учитывать счёт «USD-счёт» в капитале' });
  await capitalSwitch.click();
  await expect(capitalSwitch).toHaveAttribute('aria-checked', 'false');
  const dashboardSwitch = page.getByRole('switch', {
    name: 'Показывать счёт «BYN-счёт» на Dashboard',
  });
  const initialDashboard = await dashboardSwitch.getAttribute('aria-checked');
  const targetDashboard = initialDashboard === 'true' ? 'false' : 'true';
  await dashboardSwitch.click();
  await expect(dashboardSwitch).toHaveAttribute('aria-checked', targetDashboard);
  await usdRate.fill('2.9500');
  const save = page.getByRole('button', { name: 'Сохранить настройки' });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Сохранено');
  await page.reload();
  await expect(page.locator('.sl-v3-band')).toHaveCount(2);
  await expandAll(page);
  await expect(
    page.getByRole('switch', { name: 'Учитывать счёт «USD-счёт» в капитале' }),
  ).toHaveAttribute('aria-checked', 'false');
  await expect(
    page.getByRole('switch', { name: 'Показывать счёт «BYN-счёт» на Dashboard' }),
  ).toHaveAttribute('aria-checked', targetDashboard);
  await expect(page.getByLabel('Курс USD к BYN')).toHaveValue(/^2\.9500*$/);
  const accountsGet = (await (await page.request.get('/api/v1/finance/accounts')).json()) as {
    accounts: Array<{ id: string; includeInCapital: boolean }>;
  };
  expect(accountsGet.accounts.find((a) => a.id === accountIds[0])?.includeInCapital).toBe(false);
  const dashboardGet = (await (
    await page.request.get('/api/v1/finance/dashboard-accounts')
  ).json()) as { accountIds: string[] };
  if (targetDashboard === 'true') {
    expect(dashboardGet.accountIds).toContain(accountIds[1]);
  } else {
    expect(dashboardGet.accountIds).not.toContain(accountIds[1]);
  }

  const group = await createGroup(page, 'Группа T040');
  await openV3(page, '/settings/trading?group=swap');
  await expect(page.locator('.sl-v3-band')).toHaveCount(4);
  await expandAll(page);
  const swapSlippage = page.getByLabel('Slippage по умолчанию');
  await swapSlippage.fill('60');
  const buyTrigger = page.getByRole('combobox', { name: 'Группа для покупки' });
  await buyTrigger.click();
  await page
    .getByRole('listbox', { name: 'Группа для покупки' })
    .getByRole('option', { name: group.name })
    .click();
  let tokenPatchCount = 0;
  await page.route('**/api/v1/settings/tokens', async (route) => {
    if (route.request().method() === 'PATCH') {
      tokenPatchCount += 1;
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          error: { code: 'INTERNAL_ERROR', message: 'boom', requestId: 'req-t040-2' },
        }),
      });
      return;
    }
    await route.continue();
  });
  await save.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Внутренняя ошибка');
  expect(tokenPatchCount).toBe(1);
  await expect(page.getByRole('combobox', { name: 'Группа для покупки' })).toContainText(
    group.name,
  );
  await expect(page.getByRole('button', { name: 'Сохранить настройки' })).toBeEnabled();
  const settingsAfterPartial = (await (await page.request.get('/api/v1/settings')).json()) as {
    swapDefaultSlippageBps: number;
  };
  expect(settingsAfterPartial.swapDefaultSlippageBps).toBe(60);
  await page.unroute('**/api/v1/settings/tokens');
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Сохранено');
  await page.reload();
  await expect(page.locator('.sl-v3-band')).toHaveCount(4);
  await expandAll(page);
  await expect(page.getByLabel('Slippage по умолчанию')).toHaveValue('60');
  await expect(page.getByRole('combobox', { name: 'Группа для покупки' })).toContainText(
    group.name,
  );
});

test('Signal Lab Settings V3: data export and access actions', async ({ page }) => {
  test.setTimeout(240_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await enterV3(page);
  await openV3(page, '/settings/data');
  await expect(page.locator('.sl-v3-band')).toHaveCount(2);
  await expandAll(page);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать Транзакции в CSV' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('transactions');
  expect(download.suggestedFilename()).toContain('.csv');
  await expect(page.locator('.sl-v3-band[data-group-id="export"] .sl-v3-status')).toContainText(
    'Экспорт transactions.csv скачан.',
  );
  await page.getByRole('button', { name: 'Открыть импорт из Notion' }).click();
  await expect(page).toHaveURL(/\/import$/);

  await openV3(page, '/settings/security');
  await expect(page.locator('.sl-v3-band')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Сохранить настройки' })).toHaveCount(0);
  await expandAll(page);
  await expect(page.locator('#main')).not.toContainText('Журнал аудита');
  await expect(page.locator('#main')).not.toContainText('Двухфакторная');
  await expect(page.getByRole('button', { name: 'Показать форму' })).toHaveCount(0);
  const newPassword = 'new correct horse battery staple';
  await page.getByLabel('Текущий пароль').fill(testPassword);
  await page.getByLabel('Новый пароль (минимум 12 символов)').fill(newPassword);
  await page.getByRole('button', { name: 'Изменить пароль' }).click();
  await expect(
    page.locator('.sl-v3-band[data-group-id="password"] .sl-v3-status').first(),
  ).toContainText('Пароль изменён. Текущая сессия обновлена, остальные устройства отозваны.');
  await page.getByLabel('Пароль для новых кодов').fill(newPassword);
  await page.getByRole('button', { name: 'Сгенерировать новые коды' }).click();
  await expect(page.locator('.sl-v3-code-grid code').first()).toBeVisible();
  await expect(page.locator('.sl-v3-recovery-caption')).toContainText(
    'Новые коды восстановления · сохраните их, старые больше не действуют',
  );

  const autolock = page.getByRole('combobox', { name: 'Таймаут автоблокировки' });
  await expect(autolock).toBeDisabled();
  await page.getByRole('button', { name: 'Установить код' }).click();
  await page.getByLabel('Новый код блокировки').fill('123456');
  await page.getByLabel('Повторите код блокировки').fill('123456');
  await page.getByRole('button', { name: 'Сохранить и заблокировать' }).click();
  await expect(page.locator('.sl-auth--lock')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'С возвращением' })).toBeVisible();
  await expect(page.getByText('Nexter · заблокировано')).toBeVisible();
  await page.getByLabel('Код блокировки').fill('123456');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Удалить код' })).toBeVisible();
  await expect(autolock).toBeEnabled();
  await autolock.click();
  await page
    .getByRole('listbox', { name: 'Таймаут автоблокировки' })
    .getByRole('option', { name: '15 минут' })
    .click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-idle-lock-minutes')))
    .toBe('15');
  await page.getByRole('button', { name: 'Удалить код' }).click();
  const confirmDialog = page.getByRole('dialog', { name: 'Удалить код блокировки?' });
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole('button', { name: 'Удалить код' }).click();
  await expect(confirmDialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Установить код' })).toBeVisible();
  await expect(autolock).toBeDisabled();

  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query(
      `insert into sessions (user_id, token_hash, csrf_token_hash, two_factor_verified, ip, user_agent, expires_at, last_seen_at)
       select id, $1, $2, true, '10.0.0.9', 'E2E second device', now() + interval '1 day', now() from users limit 1`,
      [`t040-test-token-${Date.now()}`, `t040-test-csrf-${Date.now()}`],
    );
  } finally {
    await db.end();
  }
  await page.reload();
  await expect(page.locator('.sl-v3-band')).toHaveCount(3);
  await expandAll(page);
  const sessionsBand = page.locator('.sl-v3-band[data-group-id="sessions"]');
  await expect(sessionsBand.locator('.sl-v3-session')).toHaveCount(2);
  await expect(sessionsBand.getByText('Текущая', { exact: true })).toBeVisible();
  const revoke = sessionsBand.getByRole('button', { name: 'Отозвать' });
  await expect(revoke).toHaveCount(1);
  await revoke.click();
  await expect(sessionsBand.locator('.sl-v3-session')).toHaveCount(1);
  await expect(sessionsBand.getByText('E2E second device')).toHaveCount(0);
});

test('Signal Lab Settings V3: AI key help wrap, normalized drafts and legacy read-only blocker', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await setupOwner(page);
  await enterV3(page, '/settings/interface');
  const aiHelp = '.sl-v3-field[data-field-id="ai-key"] .sl-v3-field-help';
  for (const withKey of [false, true]) {
    if (withKey) {
      const response = await page.request.put('/api/v1/settings/ai', {
        headers: { 'x-csrf-token': await csrfToken(page) },
        data: { apiKey: 'sk-help-check' },
      });
      expect(response.ok()).toBeTruthy();
    }
    for (const width of [1440, 1920]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 1080 });
      for (const dark of [false, true]) {
        await page.evaluate(
          (value) => localStorage.setItem('nexter-theme', value),
          dark ? 'signal-dark' : 'signal',
        );
        await openV3(page, '/settings/ai');
        await expect(page.locator('.sl-v3-band')).toHaveCount(3);
        await expandAll(page);
        const metrics = await helpWrapMetrics(page, aiHelp);
        if (width === 1440) {
          expect(metrics.lines).toBe(2);
          expect(metrics.tail).toBe('Новый ключ заменит старый.');
        }
        expect(metrics.lines === 1 || metrics.tailWords >= 3).toBe(true);
      }
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => localStorage.setItem('nexter-theme', 'signal'));
  await openV3(page, '/settings/general');
  await expect(page.locator('.sl-v3-band')).toHaveCount(2);
  await expandAll(page);
  const tz = page.getByLabel('Часовой пояс (IANA)');
  const originalTz = await tz.inputValue();
  await tz.fill('Europe/Warsaw');
  await expect(page.getByRole('button', { name: 'Сохранить настройки' })).toBeEnabled();
  await tz.fill(originalTz);
  await expect(page.getByRole('button', { name: 'Сохранить настройки' })).toBeDisabled();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Нет изменений');
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await openV3(page, '/settings/ai');
  await expect(page.locator('.sl-v3-band')).toHaveCount(3);
  await expandAll(page);
  const audio = page.getByLabel('Максимальный размер аудио');
  const serverAudio = await audio.inputValue();
  await audio.fill('12');
  await expect(page.getByRole('button', { name: 'Применить лимит' })).toBeEnabled();
  await audio.fill(serverAudio);
  await expect(page.getByRole('button', { name: 'Применить лимит' })).toBeDisabled();
  await page.getByLabel('API-ключ').fill('   ');
  await expect(page.getByRole('button', { name: 'Сохранить настройки' })).toBeDisabled();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Нет изменений');
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await openV3(page, '/settings/general');
  await expect(page.locator('.sl-v3-band')).toHaveCount(2);
  await expandAll(page);
  await page.getByLabel('Часовой пояс (IANA)').fill('Europe/Warsaw');
  await page.evaluate(() => {
    const current = window.history.state ?? {};
    const state = {
      ...current,
      __TSR_index: (current.__TSR_index ?? 0) + 1,
      key: 't040-audit',
      __TSR_key: 't040-audit',
    };
    History.prototype.pushState.call(window.history, state, '', '/settings/audit');
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
  });
  const dialog = page.getByRole('dialog', { name: 'Уйти без сохранения?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Остаться' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/settings\/general$/);
  await expect(page.getByLabel('Часовой пояс (IANA)')).toHaveValue('Europe/Warsaw');
});
