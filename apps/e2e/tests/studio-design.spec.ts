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

test('studio and financial appearances toggle and roll back to light', async ({ page }) => {
  const email = `playwright-studio-${Date.now()}@example.com`;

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

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Студия', exact: true }).click();

  await expect(page.locator('html')).toHaveAttribute('data-design', 'studio');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  const stage = await page.locator('.studio-stage').evaluate((element) => {
    const frame = element.querySelector('.studio-frame');
    return {
      padding: getComputedStyle(element).padding,
      radius: frame ? getComputedStyle(frame).borderRadius : '',
      height: frame ? Math.round(frame.getBoundingClientRect().height) : 0,
    };
  });
  expect(stage.padding).toBe('0px');
  expect(stage.radius).toBe('0px');
  expect(stage.height).toBe(page.viewportSize()?.height);

  const sidebar = page.locator('aside').first();
  await expect(sidebar.locator('.studio-logo canvas')).toHaveCount(1);
  await expect(sidebar.getByRole('button', { name: 'Выйти' })).toHaveCount(1);
  await expect(sidebar.getByText('Владелец')).toHaveCount(0);

  const financeLink = sidebar.getByRole('link', { name: 'Finance' });
  await financeLink.hover();
  await expect(financeLink.getByRole('tooltip')).toBeVisible();
  await expect(financeLink.getByRole('tooltip')).toHaveText('Finance');

  const logoLink = sidebar.getByRole('link', { name: 'Nexter System' });
  await logoLink.hover();
  await expect(logoLink.getByRole('tooltip')).toBeVisible();
  await expect(logoLink.getByRole('tooltip')).toHaveText('Nexter System');

  const logoutButton = sidebar.getByRole('button', { name: 'Выйти' });
  await logoutButton.hover();
  await expect(logoutButton.getByRole('tooltip')).toBeVisible();
  await expect(logoutButton.getByRole('tooltip')).toHaveText('Выйти');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'studio');

  await page.goto('/workspace/tasks');
  const activeTab = page.getByRole('tab', { name: 'Задачи', exact: true });
  await expect(activeTab).toHaveAttribute('aria-selected', 'true');
  const tabUnderline = await activeTab.evaluate(
    (element) => getComputedStyle(element).borderBottomColor,
  );
  const primaryButton = page.getByRole('button', { name: 'Новая задача' }).first();
  const primaryBackground = await primaryButton.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  expect(tabUnderline).toBe(primaryBackground);

  await page.goto('/finance/categories');
  await expect(page).toHaveURL(/\/finance\/accounts\?section=categories$/);
  const hint = page.getByRole('img', { name: /^Подсказка: Категории для операций/ }).first();
  await hint.hover();
  const tooltip = hint.locator('..').getByRole('tooltip');
  await expect(tooltip).toBeVisible();
  const tooltipStyle = await tooltip.evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, color: style.color };
  });
  expect(
    tooltipStyle.background === 'rgb(9, 9, 11)' ||
      tooltipStyle.background.startsWith('oklch(0.141'),
  ).toBe(true);
  expect(
    tooltipStyle.color === 'rgb(255, 255, 255)' || tooltipStyle.color.startsWith('oklch(1 '),
  ).toBe(true);
  const [hintBox, tooltipBox] = await Promise.all([hint.boundingBox(), tooltip.boundingBox()]);
  expect(hintBox).not.toBeNull();
  expect(tooltipBox).not.toBeNull();
  if (hintBox && tooltipBox) {
    expect(tooltipBox.x).toBeGreaterThanOrEqual(hintBox.x + hintBox.width);
  }

  await page.goto('/workspace/notes');
  await expect(page.locator('.studio-workspace')).toHaveCount(1);
  await expect(page.getByRole('status', { name: 'Загрузка страницы' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Заметки', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/workspace/notes');
  await expect(page.locator('.studio-workspace')).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: 'Мобильная навигация' })).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Светлая', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).not.toHaveAttribute('data-design', 'studio');

  await page.goto('/workspace/notes');
  await expect(page.locator('.studio-workspace')).toHaveCount(0);

  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Финансовый', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'financial');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'financial');

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/workspace/notes');
  await expect(page.locator('.financial-workspace')).toHaveCount(1);
  await expect(page.locator('.financial-rail')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Workspace' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Заметки', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/workspace/notes');
  await expect(page.locator('.financial-workspace')).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: 'Мобильная навигация' })).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await page.getByRole('button', { name: 'Светлая', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).not.toHaveAttribute('data-design', 'financial');

  await page.goto('/workspace/notes');
  await expect(page.locator('.financial-workspace')).toHaveCount(0);
});
