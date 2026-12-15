import { expect, test, type Locator } from '@playwright/test';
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

  // Select two of the three accounts in Settings -> Finance.
  await page.goto('/settings/finance');
  await expect(page.getByRole('heading', { name: 'Дашборд' })).toBeVisible();
  await page.getByRole('checkbox', { name: /Dashboard E2E card/ }).check();
  await page.getByRole('checkbox', { name: /Dashboard E2E cash/ }).check();
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.getByText('Сохранено')).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard');

  const main = page.getByRole('main');
  const aquariumCard = main
    .getByRole('heading', { name: 'Задачи', exact: true })
    .locator('xpath=../../..');
  const aquarium = aquariumCard.getByRole('progressbar', {
    name: 'Выполнение задач на сегодня',
  });
  await expect(aquarium).toHaveAttribute('aria-valuenow', '0');
  await expect(aquariumCard.getByText('Выполнено 0 из 6')).toBeVisible();

  const financeCard = main
    .getByRole('heading', { name: 'Финансы', exact: true })
    .locator('xpath=../../..');
  await expect(financeCard.getByText('150,00', { exact: false })).toBeVisible();
  await expect(financeCard).not.toContainText('900,00');

  const capitalCard = main
    .getByRole('heading', { name: 'Капитал', exact: true })
    .locator('xpath=../../..');
  await expect(capitalCard).not.toContainText('—');

  await expect(main.locator('[data-icon]')).toHaveCount(5);
  await expect(main.getByText('Открыть')).toHaveCount(0);
  await expect(main.locator('[data-note-row]')).toHaveCount(5);

  const tasksCard = main
    .getByRole('heading', { name: 'Задачи на сегодня' })
    .locator('xpath=../../..');
  const habitsCard = main
    .getByRole('heading', { name: 'Привычки', exact: true })
    .locator('xpath=../../..');

  await expect(main.locator('[data-task-id]')).toHaveCount(5, { timeout: 15_000 });
  await expect(tasksCard.getByRole('button', { name: 'Развернуть' })).toBeVisible();
  await expect(main.locator('[data-habit-id]')).toHaveCount(5, { timeout: 15_000 });
  await expect(habitsCard.getByRole('button', { name: 'Развернуть' })).toBeVisible();

  const notificationsCard = main
    .getByRole('heading', { name: 'Уведомления', exact: true })
    .locator('xpath=../../..');
  const notesCard = main
    .getByRole('heading', { name: 'Заметки', exact: true })
    .locator('xpath=../../..');
  const rowsFit = async (card: Locator, rows: Locator) => {
    const cardBox = await card.boundingBox();
    const lastBox = await rows.last().boundingBox();
    expect(cardBox).not.toBeNull();
    expect(lastBox).not.toBeNull();
    expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(cardBox!.y + cardBox!.height - 1);
  };
  await rowsFit(notificationsCard, notificationsCard.locator('[data-notification-row]'));
  await rowsFit(notesCard, notesCard.locator('[data-note-row]'));
  await rowsFit(tasksCard, main.locator('[data-task-id]'));
  await rowsFit(habitsCard, main.locator('[data-habit-id]'));

  const pinnedNoteRow = notesCard
    .locator('[data-note-row]')
    .filter({ hasText: 'Dashboard pinned note' });
  await expect(pinnedNoteRow.locator('[data-note-icon]')).toBeVisible();
  await pinnedNoteRow.getByRole('button', { name: 'Открепить заметку' }).click();
  await expect(pinnedNoteRow.getByRole('button', { name: 'Закрепить заметку' })).toBeVisible();
  await pinnedNoteRow.getByRole('button', { name: 'Закрепить заметку' }).click();
  await expect(pinnedNoteRow.getByRole('button', { name: 'Открепить заметку' })).toBeVisible();

  await tasksCard.getByRole('button', { name: 'Развернуть' }).click();
  await expect(main.locator('[data-task-id]')).toHaveCount(6);
  await tasksCard.getByRole('button', { name: 'Свернуть' }).click();
  await expect(main.locator('[data-task-id]')).toHaveCount(5, { timeout: 15_000 });

  await habitsCard.getByRole('button', { name: 'Развернуть' }).click();
  await expect(main.locator('[data-habit-id]')).toHaveCount(6, { timeout: 15_000 });
  await habitsCard.getByRole('button', { name: 'Свернуть' }).click();
  await expect(main.locator('[data-habit-id]')).toHaveCount(5, { timeout: 15_000 });

  await tasksCard.getByRole('button', { name: 'Развернуть' }).click();
  for (let done = 1; done <= 3; done += 1) {
    await page.getByRole('button', { name: 'Завершить задачу' }).first().click();
    await expect(aquariumCard.getByText(`Выполнено ${done} из 6`)).toBeVisible();
  }
  await expect(aquarium).toHaveAttribute('aria-valuenow', '50');
  for (let done = 4; done <= 6; done += 1) {
    await page.getByRole('button', { name: 'Завершить задачу' }).first().click();
    await expect(aquariumCard.getByText(`Выполнено ${done} из 6`)).toBeVisible();
  }
  await expect(aquarium).toHaveAttribute('aria-valuenow', '100');

  await main.getByRole('button', { name: /Dashboard pinned note/ }).click();
  const noteDrawer = page.getByRole('dialog').filter({ hasText: 'Заметка' });
  await expect(noteDrawer).toBeVisible();
  await expect(noteDrawer.getByLabel('Заголовок заметки')).toHaveValue('Dashboard pinned note');
  await expect(noteDrawer.getByLabel('Текст заметки')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(noteDrawer).toHaveCount(0);

  await page.goto('/dashboard');
  await expect(
    page.getByRole('progressbar', { name: 'Выполнение задач на сегодня' }),
  ).toBeVisible();
  await expect(page.locator('[data-habit-id]')).toHaveCount(5, { timeout: 15_000 });
  const noDesktopScroll = await page.evaluate<boolean>(
    'document.documentElement.scrollHeight <= window.innerHeight + 1',
  );
  expect(noDesktopScroll).toBe(true);
  const fillsMain = await page.evaluate<boolean>(
    `(() => {
      const main = document.querySelector('main');
      const root = main && main.querySelector('.page-enter > div');
      if (!main || !root) return false;
      const mainRect = main.getBoundingClientRect();
      const rootRect = root.getBoundingClientRect();
      return Math.abs(rootRect.bottom - (mainRect.bottom - 24)) <= 2;
    })()`,
  );
  expect(fillsMain).toBe(true);
  await expect(page.getByRole('status', { name: 'Загрузка страницы' })).toBeHidden({
    timeout: 5_000,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(
    page.getByRole('progressbar', { name: 'Выполнение задач на сегодня' }),
  ).toBeVisible();
  const noHorizontalOverflow = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth',
  );
  expect(noHorizontalOverflow).toBe(true);
});
