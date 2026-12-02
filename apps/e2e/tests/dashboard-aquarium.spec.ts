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

test('dashboard aquarium completes tasks and stays responsive', async ({ page }) => {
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

  // Two open tasks due today at 23:00 local. 23:00 stays "today" even if the
  // test runs late; the tasks may be overdue but still belong to today's set.
  const dueAt = new Date();
  dueAt.setHours(23, 0, 0, 0);
  const dueAtIso = dueAt.toISOString();
  for (const title of ['Dashboard task 1', 'Dashboard task 2']) {
    const response = await page.request.post('/api/v1/tasks', {
      headers: { 'x-csrf-token': csrf },
      data: { title, dueAt: dueAtIso, dueHasTime: true },
    });
    expect(response.status()).toBe(201);
  }

  await page.goto('/dashboard');

  const aquarium = page.getByRole('progressbar', { name: 'Выполнение задач на сегодня' });
  await expect(aquarium).toHaveAttribute('aria-valuenow', '0');
  await expect(aquarium.getByText('0%', { exact: true })).toBeVisible();
  await expect(aquarium.getByText('Выполнено 0 из 2')).toBeVisible();

  await page.getByRole('button', { name: 'Завершить задачу' }).first().click();
  await expect(aquarium).toHaveAttribute('aria-valuenow', '50');
  await expect(aquarium.getByText('50%', { exact: true })).toBeVisible();
  await expect(aquarium.getByText('Выполнено 1 из 2')).toBeVisible();

  await page.getByRole('button', { name: 'Завершить задачу' }).first().click();
  await expect(aquarium).toHaveAttribute('aria-valuenow', '100');
  await expect(aquarium.getByText('100%', { exact: true })).toBeVisible();
  await expect(aquarium.getByText('Выполнено 2 из 2')).toBeVisible();

  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Уведомления' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Задачи на сегодня' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Заметки' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Привычки' })).toBeVisible();
  await expect(main.getByText('Капитал', { exact: true })).toBeVisible();
  await expect(main.getByText('Финансы', { exact: true })).toBeVisible();

  await expect(main.getByRole('link', { name: 'Все уведомления' })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Все заметки' })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(
    page.getByRole('progressbar', { name: 'Выполнение задач на сегодня' }),
  ).toBeVisible();
  const noHorizontalOverflow = await page.evaluate<boolean>(
    'document.documentElement.scrollWidth <= window.innerWidth + 1',
  );
  expect(noHorizontalOverflow).toBe(true);
});
