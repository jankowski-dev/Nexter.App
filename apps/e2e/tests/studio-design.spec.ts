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

test('Signal and studio appearances toggle, persist, keep dark visuals and return to Signal White', async ({
  page,
}) => {
  const email = `playwright-studio-${Date.now()}@example.com`;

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

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');

  const html = page.locator('html');
  const signalButton = page.getByRole('button', { name: 'Signal', exact: true });
  const signalDarkButton = page.getByRole('button', { name: 'Signal Dark', exact: true });
  const studioButton = page.getByRole('button', { name: 'Студия', exact: true });

  // Default appearance: Signal White on UI 2.0 with the Signal shell.
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect(signalButton).toHaveAttribute('aria-pressed', 'true');

  const signalRail = page.locator('aside.signal-rail');
  await expect(signalRail).toBeVisible();
  await expect(signalRail.locator('.signal-rail-morph canvas')).toHaveCount(1);
  await expect(signalRail.getByRole('button', { name: 'Выйти' })).toHaveCount(1);
  for (const label of ['Dashboard', 'Trading', 'Finance', 'Workspace', 'Settings']) {
    await expect(signalRail.getByRole('link', { name: label })).toBeVisible();
  }
  const signalFinanceLink = signalRail.getByRole('link', { name: 'Finance' });
  await signalFinanceLink.hover();
  await expect(signalFinanceLink.getByRole('tooltip')).toBeVisible();
  await expect(signalFinanceLink.getByRole('tooltip')).toHaveText('Finance');
  const signalLogoLink = signalRail.getByRole('link', { name: 'Nexter System' });
  await signalLogoLink.hover();
  await expect(signalLogoLink.getByRole('tooltip')).toHaveText('Nexter System');
  const signalLogout = signalRail.getByRole('button', { name: 'Выйти' });
  await signalLogout.hover();
  await expect(signalLogout.getByRole('tooltip')).toHaveText('Выйти');
  await expect(page.locator('header.signal-topbar')).toBeVisible();
  await expect(page.locator('header.signal-topbar .signal-demo-pill')).toHaveCount(0);
  await expect(page.locator('header.signal-topbar')).not.toContainText('Демо');
  await expect(page.locator('header.signal-topbar .signal-clock')).toBeVisible();

  // Signal appearance preferences persist, apply to the document and reset cleanly.
  await expect(page.getByText('Текущая тема: Светлая · плотность: Комфортная')).toBeVisible();
  await page.getByRole('button', { name: 'Плотная', exact: true }).click();
  await expect(html).toHaveAttribute('data-density', 'dense');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-signal-density')))
    .toBe('dense');
  await page.getByRole('button', { name: 'Акцент шалфей' }).click();
  await expect(html).toHaveAttribute('data-accent', 'sage');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--cobalt')))
    .toBe('#2f7a57');
  await page.getByRole('switch', { name: 'Тикер в шапке' }).click();
  await expect(html).toHaveAttribute('data-ticker', 'off');
  await expect(page.locator('header.signal-topbar .signal-ticker')).toHaveCount(0);
  await page.getByRole('switch', { name: 'Уменьшить анимации' }).click();
  await expect(html).toHaveAttribute('data-motion', 'reduce');
  await page.getByRole('button', { name: 'Сбросить оформление' }).click();
  await expect(html).toHaveAttribute('data-density', 'comfortable');
  await expect(html).toHaveAttribute('data-accent', 'cobalt');
  await expect(html).toHaveAttribute('data-ticker', 'on');
  await expect(html).toHaveAttribute('data-motion', 'normal');
  await expect(page.getByText('Текущая тема: Светлая · плотность: Комфортная')).toBeVisible();

  // Studio appearance keeps its own shell and the opt-in UI 2.0 layer.
  await studioButton.click();
  await expect(html).toHaveAttribute('data-design', 'studio');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).not.toHaveAttribute('data-ui', 'v2');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('nexter-theme'))).toBe('studio');
  await expect(signalRail).toHaveCount(0);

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

  // Back to Signal White: Studio chrome disappears, Signal shell and UI 2.0 return.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await signalButton.click();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('nexter-theme'))).toBe('signal');

  await page.goto('/workspace/notes');
  await expect(page.locator('.studio-workspace')).toHaveCount(0);
  await expect(page.locator('aside.signal-rail')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Заметки', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // Signal Dark keeps the Signal shell, persists across reloads and switches tokens.
  await page.goto('/settings/interface');
  await signalDarkButton.click();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-theme')))
    .toBe('signal-dark');
  await page.reload();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveAttribute('data-ui', 'v2');

  const darkVisuals = await page.evaluate(() => {
    const main = document.querySelector('.signal-main') as HTMLElement | null;
    const panel = document.querySelector('#main .fa-set-panel') as HTMLElement | null;
    const title = document.querySelector('#main .fa-set-panel h2') as HTMLElement | null;
    const mainStyle = main ? getComputedStyle(main) : null;
    const panelStyle = panel ? getComputedStyle(panel) : null;
    const titleStyle = title ? getComputedStyle(title) : null;
    return {
      mainBackground: mainStyle?.backgroundColor ?? '',
      panelBackground: panelStyle?.backgroundColor ?? '',
      panelBorder: panelStyle?.borderColor ?? '',
      titleColor: titleStyle?.color ?? '',
      bgToken: getComputedStyle(document.documentElement).getPropertyValue('--nx-bg').trim(),
    };
  });
  expect(darkVisuals.bgToken).toBe('#0e1420');
  expect(darkVisuals.mainBackground).toBe('rgb(14, 20, 32)');
  expect(darkVisuals.panelBackground).toBe('rgb(21, 29, 43)');
  expect(darkVisuals.panelBorder).toBe('rgb(38, 50, 72)');
  expect(darkVisuals.titleColor).toBe('rgb(236, 242, 255)');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/workspace/notes');
  await expect(page.getByRole('navigation', { name: 'Мобильная навигация' })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await signalButton.click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await page.goto('/workspace/notes');
  await expect(page.locator('.studio-workspace')).toHaveCount(0);
  await expect(page.locator('aside.signal-rail')).toBeVisible();
});
