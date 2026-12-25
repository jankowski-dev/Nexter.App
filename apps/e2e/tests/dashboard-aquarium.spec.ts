import { expect, test } from '@playwright/test';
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

test('dashboard finance, four-row blocks and expansion stay responsive', async ({ page }) => {
  const email = `playwright-dashboard-${Date.now()}@example.com`;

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

  const csrf =
    (await page.context().cookies()).find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  expect(csrf).not.toBe('');
  const headers = { 'x-csrf-token': csrf };
  const post = (url: string, data: Record<string, unknown>) =>
    page.request.post(url, { headers, data });

  const card = await post('/api/v1/finance/accounts', {
    name: 'Dashboard E2E card',
    kind: 'card',
    currency: 'BYN',
    openingBalance: '100',
    openingDate: '2026-01-01',
    fxRate: '1',
  });
  expect(card.status()).toBe(201);
  const cash = await post('/api/v1/finance/accounts', {
    name: 'Dashboard E2E cash',
    kind: 'cash',
    currency: 'BYN',
    openingBalance: '50',
    openingDate: '2026-01-01',
    fxRate: '1',
  });
  expect(cash.status()).toBe(201);
  const investment = await post('/api/v1/finance/accounts', {
    name: 'Dashboard E2E investment',
    kind: 'investment',
    currency: 'BYN',
    openingBalance: '900',
    openingDate: '2026-01-01',
    fxRate: '1',
  });
  expect(investment.status()).toBe(201);

  const dueAt = new Date();
  dueAt.setHours(23, 0, 0, 0);
  const dueAtIso = dueAt.toISOString();
  for (let index = 1; index <= 6; index += 1) {
    const response = await post('/api/v1/tasks', {
      title: `Dashboard task ${index}`,
      dueAt: dueAtIso,
      dueHasTime: true,
    });
    expect(response.status()).toBe(201);
  }
  for (let index = 1; index <= 6; index += 1) {
    const response = await post('/api/v1/habits', {
      name: `Dashboard habit ${index}`,
      startedOn: '2026-11-01',
    });
    expect(response.status()).toBe(201);
  }
  for (let index = 1; index <= 6; index += 1) {
    const response = await post('/api/v1/notes', {
      title: index === 1 ? 'Dashboard pinned note' : `Dashboard note ${index}`,
      body: `Body ${index}`,
      pinned: index === 1,
    });
    expect(response.status()).toBe(201);
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const user = await client.query<{ id: string }>('select id from users limit 1');
    const userId = user.rows[0]?.id;
    if (!userId) throw new Error('No owner found');
    await client.query(
      `insert into finance_fx_rates (user_id, currency, rate, source, rate_date, fetched_at)
       values ($1, 'USD', '3.00000000', 'manual', current_date, now()),
              ($1, 'EUR', '3.20000000', 'manual', current_date, now()),
              ($1, 'CNY', '0.42000000', 'manual', current_date, now())
       on conflict (user_id, currency) do update set rate = excluded.rate, source = excluded.source, fetched_at = now()`,
      [userId],
    );
    for (let index = 1; index <= 6; index += 1) {
      await client.query(
        `insert into notifications (user_id, type, title, body, payload, created_at)
         values ($1, 'bot_trade_closed', $2, 'P&L: +$1.00 · automatic', '{}'::jsonb, now() - ($3 || ' minutes')::interval)`,
        [userId, `Dashboard notification ${index}`, String(index * 10)],
      );
    }
  } finally {
    await client.end();
  }

  // Select two of the three accounts in Settings -> Finance (mock pill toggles).
  await page.goto('/settings/finance');
  await expect(page.getByText('Счета на дашборде')).toBeVisible();
  for (const name of ['Dashboard E2E card', 'Dashboard E2E cash']) {
    const pill = page.locator('.fa-pill').filter({ hasText: name });
    await expect(pill).toBeVisible();
    if ((await pill.getAttribute('aria-pressed')) !== 'true') await pill.click();
    await expect(pill).toHaveAttribute('aria-pressed', 'true');
  }
  const investmentPill = page.locator('.fa-pill').filter({ hasText: 'Dashboard E2E investment' });
  if ((await investmentPill.getAttribute('aria-pressed')) === 'true') await investmentPill.click();
  await page.getByRole('button', { name: 'Сохранить настройки' }).last().click();
  await expect(page.getByText('Сохранено').last()).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard');

  const main = page.getByRole('main');
  await expect(main.locator('.fa-page')).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Капитал', exact: true })).toBeVisible();
  await expect(main.getByText('Совокупный капитал')).toBeVisible();

  const tasksCard = main.locator('.fa-card').filter({ hasText: 'Задачи на сегодня' });
  await expect(tasksCard).toBeVisible();
  await expect(tasksCard.getByText('0 из 6 выполнено')).toBeVisible();
  await expect(main.locator('[data-task-id]')).toHaveCount(5);
  await expect(main.locator('[data-task-id]').first()).toBeVisible();

  const portfolioCard = main.locator('.fa-card').filter({ hasText: 'Портфель и финансы' });
  await expect(portfolioCard).toBeVisible();
  await expect(portfolioCard.getByText('150,00', { exact: false }).first()).toBeVisible();
  await expect(portfolioCard).not.toContainText('900,00');

  const financeCard = main
    .locator('.fa-card')
    .filter({ has: page.getByRole('heading', { name: 'Финансы', exact: true }) });
  await expect(financeCard.getByText('Доходы и расходы за 6 месяцев')).toBeVisible();

  const notificationsCard = main.locator('.fa-card').filter({ hasText: 'Уведомления' });
  await expect(notificationsCard.locator('[data-notification-row]')).toHaveCount(5);

  const notesCard = main
    .locator('.fa-card')
    .filter({ has: page.getByRole('heading', { name: 'Заметки', exact: true }) });
  await expect(notesCard.locator('[data-note-row]')).toHaveCount(4);
  const pinnedNoteRow = notesCard
    .locator('[data-note-row]')
    .filter({ hasText: 'Dashboard pinned note' });
  await expect(pinnedNoteRow).toBeVisible();
  await expect(pinnedNoteRow.locator('[data-note-icon]')).toBeVisible();

  // Completing three of six today's tasks updates the caption and backend state.
  for (let done = 1; done <= 3; done += 1) {
    await main.getByRole('button', { name: 'Выполнить задачу' }).first().click();
    await expect(tasksCard.getByText(`${done} из 6 выполнено`)).toBeVisible();
  }

  // Notes open the real note drawer from the dashboard card.
  await pinnedNoteRow.click();
  const noteDrawer = page.getByRole('dialog').filter({ hasText: 'Заметка' });
  await expect(noteDrawer).toBeVisible();
  await expect(noteDrawer.getByLabel('Заголовок заметки')).toHaveValue('Dashboard pinned note');
  await expect(noteDrawer.locator('.ws-note-read')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(noteDrawer).toHaveCount(0);

  await page.goto('/dashboard');
  await expect(main.getByRole('heading', { name: 'Капитал', exact: true })).toBeVisible();
  await expect(main.locator('[data-task-id]')).toHaveCount(5);
  await expect(main.locator('.fa-market-tile')).toHaveCount(0);
  const noHorizontalOverflowDesktop = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth',
  );
  expect(noHorizontalOverflowDesktop).toBe(true);
  await expect(page.getByRole('status', { name: 'Загрузка страницы' })).toBeHidden({
    timeout: 5_000,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(main.getByRole('heading', { name: 'Капитал', exact: true })).toBeVisible();
  await expect(main.locator('[data-task-id]')).toHaveCount(5);
  const noHorizontalOverflow = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth',
  );
  expect(noHorizontalOverflow).toBe(true);
});
