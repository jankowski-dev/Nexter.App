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

test('configures buy and robot token groups and reflects the robot group in the bot dialog', async ({
  page,
}) => {
  const email = `playwright-token-settings-${Date.now()}@example.com`;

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
  const headers = { 'x-csrf-token': csrf };

  const robotsResponse = await page.request.post('/api/v1/watchlist/groups', {
    headers,
    data: { name: 'Роботы' },
  });
  expect(robotsResponse.ok()).toBeTruthy();
  const robots = (await robotsResponse.json()) as { id: string };

  const watchResponse = await page.request.post('/api/v1/watchlist/groups', {
    headers,
    data: { name: 'Наблюдение' },
  });
  expect(watchResponse.ok()).toBeTruthy();
  const watch = (await watchResponse.json()) as { id: string };

  // Configure buy and robot groups from the dedicated tokens settings page.
  await page.goto('/settings/tokens');
  await page.getByLabel('Группа для покупки').selectOption(robots.id);
  await page.getByLabel('Группа для роботов').selectOption(watch.id);
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.getByText('Сохранено')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Группа для покупки').locator('option:checked')).toHaveText(
    'Роботы',
  );
  await expect(page.getByLabel('Группа для роботов').locator('option:checked')).toHaveText(
    'Наблюдение',
  );

  // The bots settings page reads the same robot group and can change it.
  await page.goto('/settings/bots');
  await expect(page.getByLabel('Группа для роботов').locator('option:checked')).toHaveText(
    'Наблюдение',
  );

  const robotGroupCard = page
    .getByRole('heading', { name: 'Группа токенов для роботов' })
    .locator('xpath=..');
  await robotGroupCard.getByLabel('Группа для роботов').selectOption(robots.id);
  await robotGroupCard.getByRole('button', { name: 'Сохранить группу токенов' }).click();
  await expect(robotGroupCard.getByText('Сохранено')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Группа для роботов').locator('option:checked')).toHaveText(
    'Роботы',
  );

  // The bot dialog picks up the configured robot group name.
  await page.goto('/trading');
  await page.getByRole('tab', { name: 'Роботы', exact: true }).click();
  await page.getByRole('button', { name: 'Добавить робота' }).first().click();

  const botDialog = page.getByRole('dialog').filter({ hasText: 'Новый робот' });
  await expect(botDialog).toBeVisible();
  await expect(botDialog).toContainText('Токены из группы «Роботы»');
  await botDialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
