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

test('dashboard aquarium, notes and limits stay responsive', async ({ page }) => {
  const email = `playwright-aquarium-${Date.now()}@example.com`;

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

  const csrf =
    (await page.context().cookies()).find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  expect(csrf).not.toBe('');
  const headers = { 'x-csrf-token': csrf };

  // Six open tasks due today at 23:00 local. 23:00 stays "today" even if the
  // test runs late; the tasks may be overdue but still belong to today's set.
  const dueAt = new Date();
  dueAt.setHours(23, 0, 0, 0);
  const dueAtIso = dueAt.toISOString();
  for (let index = 1; index <= 6; index += 1) {
    const response = await page.request.post('/api/v1/tasks', {
      headers,
      data: { title: `Dashboard task ${index}`, dueAt: dueAtIso, dueHasTime: true },
    });
    expect(response.status()).toBe(201);
  }

  const noteResponse = await page.request.post('/api/v1/notes', {
    headers,
    data: { title: 'Dashboard note', body: 'Note body for the dashboard test' },
  });
  expect(noteResponse.status()).toBe(201);

  await page.goto('/dashboard');

  const main = page.getByRole('main');
  await expect(page.getByText('Задачи, крипта, деньги и заметки на сегодня.')).toHaveCount(0);

  const aquariumCard = main
    .getByRole('heading', { name: 'Задачи', exact: true })
    .locator('xpath=../../..');
  const aquarium = aquariumCard.getByRole('progressbar', {
    name: 'Выполнение задач на сегодня',
  });
  await expect(aquarium).toHaveAttribute('aria-valuenow', '0');
  await expect(aquariumCard.getByText('0%', { exact: true })).toBeVisible();
  await expect(aquariumCard.getByText('Выполнено 0 из 6')).toBeVisible();
  await expect(main.locator('[data-task-id]')).toHaveCount(5);

  for (let done = 1; done <= 3; done += 1) {
    await page.getByRole('button', { name: 'Завершить задачу' }).first().click();
    await expect(aquariumCard.getByText(`Выполнено ${done} из 6`)).toBeVisible();
  }
  await expect(aquarium).toHaveAttribute('aria-valuenow', '50');
  await expect(aquariumCard.getByText('50%', { exact: true })).toBeVisible();

  for (let done = 4; done <= 6; done += 1) {
    await page.getByRole('button', { name: 'Завершить задачу' }).first().click();
    await expect(aquariumCard.getByText(`Выполнено ${done} из 6`)).toBeVisible();
  }
  await expect(aquarium).toHaveAttribute('aria-valuenow', '100');
  await expect(aquariumCard.getByText('100%', { exact: true })).toBeVisible();

  await expect(main.getByRole('heading', { name: 'Уведомления' })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Очистить' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Задачи на сегодня' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Заметки' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Привычки' })).toBeVisible();
  await expect(main.getByText('Капитал', { exact: true })).toBeVisible();
  await expect(main.getByText('Финансы', { exact: true })).toBeVisible();

  const tasksCard = main
    .getByRole('heading', { name: 'Задачи на сегодня' })
    .locator('xpath=../../..');
  await expect(tasksCard.getByRole('link', { name: 'Все задачи' })).toBeVisible();

  await expect(main.getByRole('link', { name: 'Все уведомления' })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Все заметки' })).toBeVisible();

  await main.getByRole('button', { name: /Dashboard note/ }).click();
  const noteDrawer = page.getByRole('dialog').filter({ hasText: 'Изменить заметку' });
  await expect(noteDrawer).toBeVisible();
  await expect(page.getByLabel('Заголовок заметки')).toHaveValue('Dashboard note');
  await page.getByLabel('Закрыть').click();
  await expect(noteDrawer).toHaveCount(0);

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
