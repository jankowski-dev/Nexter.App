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
  const email = `playwright-ui-v2-stage1-${Date.now()}@example.com`;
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
}

async function styleOf(locator: Locator, keys: string[]): Promise<Record<string, string>> {
  return locator.evaluate((element, styleKeys) => {
    const style = getComputedStyle(element);
    return Object.fromEntries(styleKeys.map((key) => [key, style.getPropertyValue(key).trim()]));
  }, keys);
}

test('Signal and UI 2.0 style Settings and Workspace, keep Signal Dark and Studio paths', async ({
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
  const signalButton = page.getByRole('button', { name: 'Signal', exact: true });
  const signalDarkButton = page.getByRole('button', { name: 'Signal Dark', exact: true });
  const studioButton = page.getByRole('button', { name: 'Студия', exact: true });

  await page.goto('/settings/interface');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect(signalButton).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(200);
  await shot('settings-interface-light.png');

  const themeTile = await styleOf(signalButton, [
    'height',
    'width',
    'border-radius',
    'background-color',
    'color',
    'font-size',
    'font-weight',
    'border-color',
  ]);
  expect(themeTile).toMatchObject({
    height: '92px',
    width: '158px',
    'border-radius': '14px',
    'background-color': 'rgb(255, 255, 255)',
    color: 'rgb(14, 22, 38)',
    'font-size': '12px',
    'font-weight': '500',
    'border-color': 'rgb(31, 79, 255)',
  });

  const settingsPage = await page.evaluate(() => {
    const read = (element: Element | null, keys: string[]) => {
      if (!element) return null;
      const style = getComputedStyle(element);
      return Object.fromEntries(keys.map((key) => [key, style.getPropertyValue(key).trim()]));
    };
    return {
      h1: read(document.querySelector('#main h1'), [
        'font-size',
        'font-weight',
        'color',
        'font-family',
      ]),
      panel: read(document.querySelector('#main .sig-settings-panel'), [
        'border-radius',
        'background-color',
        'border-color',
        'box-shadow',
      ]),
      card: read(document.querySelector('#main .sig-settings-panel .ui-card'), [
        'border-radius',
        'background-color',
        'border-top-width',
        'border-top-color',
        'box-shadow',
      ]),
      cardTitle: read(document.querySelector('#main .sig-settings-panel .ui-card h2'), [
        'font-size',
        'font-weight',
        'color',
      ]),
    };
  });
  expect(settingsPage.h1).toMatchObject({
    'font-size': '29px',
    'font-weight': '400',
    color: 'rgb(14, 22, 38)',
  });
  expect(settingsPage.h1?.['font-family']).toContain('Inter Tight');
  expect(settingsPage.panel).toMatchObject({
    'border-radius': '18px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  expect(settingsPage.panel?.['box-shadow']).not.toBe('none');
  expect(settingsPage.card).toMatchObject({
    'border-radius': '0px',
    'background-color': 'rgba(0, 0, 0, 0)',
    'border-top-width': '1px',
    'border-top-color': 'rgb(231, 235, 242)',
    'box-shadow': 'none',
  });
  expect(settingsPage.cardTitle).toEqual({
    'font-size': '12.5px',
    'font-weight': '500',
    color: 'rgb(14, 22, 38)',
  });

  await page.goto('/settings/general');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  const input = await styleOf(page.locator('.ui-input:not(:disabled)').first(), [
    'height',
    'border-radius',
    'border-color',
    'background-color',
    'color',
    'font-size',
  ]);
  expect(input).toMatchObject({
    height: '36px',
    'border-radius': '14px',
    'border-color': 'rgba(0, 0, 0, 0)',
    'background-color': 'rgb(241, 246, 255)',
    color: 'rgb(14, 22, 38)',
    'font-size': '13px',
  });
  const switcher = page.getByRole('switch', { name: 'Включать газ в стоимость покупки' });
  expect(
    await styleOf(switcher, ['width', 'height', 'background-color', 'border-color']),
  ).toMatchObject({
    width: '40px',
    height: '24px',
    'background-color': 'rgb(31, 79, 255)',
    'border-color': 'rgb(31, 79, 255)',
  });

  await page.goto('/workspace/tasks');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect(page.getByRole('status', { name: 'Загрузка страницы' })).toHaveCount(0);
  const activeTasksTab = page.locator('#main .ui-tabs [role="tab"][aria-selected="true"]');
  await expect(activeTasksTab).toBeVisible();
  // The underline animates in; wait for the settled Signal primary colour before sampling.
  await expect(activeTasksTab).toHaveCSS('border-bottom-color', 'rgb(31, 79, 255)');
  await shot('workspace-tasks-light.png');
  const tasksPage = await page.evaluate(() => {
    const read = (element: Element | null, keys: string[]) => {
      if (!element) return null;
      const style = getComputedStyle(element);
      return Object.fromEntries(keys.map((key) => [key, style.getPropertyValue(key).trim()]));
    };
    return {
      h1: read(document.querySelector('#main h1'), ['font-size', 'font-weight']),
      calendar: read(document.querySelector('#main .ws-cal-card'), [
        'border-radius',
        'background-color',
        'border-color',
        'box-shadow',
      ]),
      tabs: read(document.querySelector('#main .ui-tabs'), [
        'border-bottom-width',
        'border-bottom-color',
        'background-color',
      ]),
      activeTab: read(document.querySelector('#main .ui-tabs [role="tab"][aria-selected="true"]'), [
        'border-bottom-width',
        'border-bottom-color',
        'border-radius',
        'background-color',
        'color',
        'font-weight',
      ]),
      search: read(document.querySelector('#main .ws-search'), [
        'height',
        'border-radius',
        'background-color',
      ]),
    };
  });
  expect(tasksPage.h1).toEqual({ 'font-size': '29px', 'font-weight': '400' });
  expect(tasksPage.calendar).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  expect(tasksPage.calendar?.['box-shadow']).not.toBe('none');
  expect(tasksPage.tabs).toMatchObject({
    'border-bottom-width': '1px',
    'border-bottom-color': 'rgb(231, 235, 242)',
    'background-color': 'rgba(0, 0, 0, 0)',
  });
  expect(tasksPage.activeTab).toMatchObject({
    'border-bottom-width': '2px',
    'border-bottom-color': 'rgb(31, 79, 255)',
    'border-radius': '0px',
    'background-color': 'rgba(0, 0, 0, 0)',
    color: 'rgb(14, 22, 38)',
    'font-weight': '500',
  });
  expect(tasksPage.search).toMatchObject({
    height: '34px',
    'border-radius': '10px',
    'background-color': 'rgb(241, 246, 255)',
  });

  const createTaskButton = page.getByRole('button', { name: 'Новая задача' }).first();
  expect(
    await styleOf(createTaskButton, ['height', 'border-radius', 'background-color']),
  ).toMatchObject({
    height: '36px',
    'border-radius': '14px',
    'background-color': 'rgb(31, 79, 255)',
  });

  const filterTabs = page.getByRole('tablist', { name: 'Фильтр задач' });
  const activeFilter = await styleOf(filterTabs.getByRole('tab', { name: /Открытые/ }), [
    'height',
    'border-radius',
    'background-color',
    'color',
    'border-color',
    'font-size',
  ]);
  expect(activeFilter).toMatchObject({
    height: '32px',
    'border-radius': '999px',
    'background-color': 'rgb(237, 242, 255)',
    color: 'rgb(20, 63, 214)',
    'border-color': 'rgb(201, 216, 255)',
    'font-size': '13px',
  });
  expect(
    await styleOf(filterTabs.getByRole('tab', { name: /Выполненные/ }), [
      'background-color',
      'color',
    ]),
  ).toMatchObject({
    'background-color': 'rgb(255, 255, 255)',
    color: 'rgb(52, 64, 84)',
  });

  await createTaskButton.click();
  const drawer = page.locator('.drawer-panel');
  await expect(drawer).toBeVisible();
  await shot('workspace-task-drawer.png');
  expect(
    await styleOf(drawer, ['border-radius', 'background-color', 'border-color', 'box-shadow']),
  ).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  const drawerStyle = await styleOf(drawer, ['box-shadow']);
  expect(drawerStyle['box-shadow']).not.toBe('none');
  expect(
    await styleOf(drawer.locator('.ui-input.ui2-borderless-input').first(), [
      'border-radius',
      'border-color',
      'border-top-width',
      'background-color',
      'font-size',
    ]),
  ).toMatchObject({
    'border-radius': '0px',
    'border-color': 'rgba(0, 0, 0, 0)',
    'border-top-width': '0px',
    'background-color': 'rgba(0, 0, 0, 0)',
    'font-size': '24px',
  });
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);

  await page.goto('/workspace/notes');
  await page.getByRole('button', { name: 'Новая заметка' }).click();
  const noteDrawer = page.locator('.drawer-panel');
  await expect(noteDrawer).toBeVisible();
  await noteDrawer.locator('input[aria-label="Заголовок заметки"]').fill('Signal note');
  await page.keyboard.press('Escape');
  await expect(noteDrawer).toHaveCount(0);
  const noteCard = page.locator('#main .ws-note-card').first();
  await expect(noteCard).toBeVisible();
  await expect(page.getByRole('status', { name: 'Загрузка страницы' })).toHaveCount(0);
  await shot('workspace-notes-light.png');
  expect(
    await styleOf(noteCard, ['border-radius', 'border-color', 'background-color']),
  ).toMatchObject({
    'border-radius': '16px',
    'border-color': 'rgb(231, 235, 242)',
    'background-color': 'rgb(255, 255, 255)',
  });

  await page.goto('/workspace/files');
  const activeGroup = page.locator('.files-groups button[aria-pressed="true"]').first();
  expect(
    await styleOf(activeGroup, ['height', 'border-radius', 'background-color', 'color']),
  ).toMatchObject({
    height: '32px',
    'border-radius': '999px',
    'background-color': 'rgb(237, 242, 255)',
    color: 'rgb(31, 79, 255)',
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/settings/interface');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.goto('/workspace/tasks');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard');
  await expect(html).toHaveAttribute('data-ui-scope', 'trading-finance');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-design', 'signal');

  // Signal Dark keeps the same Signal tokens in their dark palette.
  await page.goto('/settings/interface');
  await signalDarkButton.click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-theme')))
    .toBe('signal-dark');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await page.waitForTimeout(250);
  await shot('settings-interface-dark.png');
  const darkStyles = await page.evaluate(() => {
    const read = (element: Element | null, keys: string[]) => {
      if (!element) return null;
      const style = getComputedStyle(element);
      return Object.fromEntries(keys.map((key) => [key, style.getPropertyValue(key).trim()]));
    };
    return {
      panel: read(document.querySelector('#main .sig-settings-panel'), [
        'background-color',
        'border-color',
        'border-radius',
      ]),
      card: read(document.querySelector('#main .sig-settings-panel .ui-card'), [
        'background-color',
        'border-top-color',
        'border-top-width',
        'color',
      ]),
      h1: read(document.querySelector('#main h1'), ['color']),
      h2: read(document.querySelector('#main .sig-settings-panel .ui-card h2'), ['color']),
      selectedTile: read(document.querySelector('#main .sig-theme-tile[aria-pressed="true"]'), [
        'background-color',
        'border-color',
        'color',
      ]),
    };
  });
  expect(darkStyles.panel).toMatchObject({
    'background-color': 'rgb(21, 29, 43)',
    'border-color': 'rgb(38, 50, 72)',
    'border-radius': '18px',
  });
  expect(darkStyles.card).toMatchObject({
    'background-color': 'rgba(0, 0, 0, 0)',
    'border-top-color': 'rgb(38, 50, 72)',
    'border-top-width': '1px',
    color: 'rgb(236, 242, 255)',
  });
  expect(darkStyles.h1).toEqual({ color: 'rgb(236, 242, 255)' });
  expect(darkStyles.h2).toEqual({ color: 'rgb(236, 242, 255)' });
  expect(darkStyles.selectedTile).toMatchObject({
    'background-color': 'rgb(21, 29, 43)',
    'border-color': 'rgb(79, 115, 255)',
    color: 'rgb(236, 242, 255)',
  });

  // Studio remains a separate path with its own legacy mode and opt-in UI 2.0 layer.
  await studioButton.click();
  await expect(html).toHaveAttribute('data-design', 'studio');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).not.toHaveAttribute('data-ui', 'v2');
  await expect(html).not.toHaveAttribute('data-ui-scope');
  await page.waitForTimeout(250);
  const studioLegacyButton = await styleOf(studioButton, [
    'height',
    'border-radius',
    'background-color',
  ]);
  expect(studioLegacyButton.height).toBe('40px');
  expect(studioLegacyButton['background-color']).not.toBe('rgb(91, 76, 240)');

  await page.getByRole('button', { name: 'Включить UI 2.0', exact: true }).click();
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect(html).toHaveAttribute('data-design', 'studio');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.waitForTimeout(250);

  const readThemeBase = async () => {
    const result = await page.evaluate(() => {
      const read = (element: Element | null, keys: string[]) => {
        if (!element) return null;
        const style = getComputedStyle(element);
        return Object.fromEntries(keys.map((key) => [key, style.getPropertyValue(key).trim()]));
      };
      return {
        card: read(document.querySelector('#main .ui-card'), [
          'border-radius',
          'background-color',
          'border-color',
        ]),
        title: read(document.querySelector('#main h1'), ['font-size', 'font-weight']),
        primary: read(document.querySelector('#main .ui-button[data-variant="primary"]'), [
          'background-color',
          'border-color',
        ]),
      };
    });
    return result;
  };

  const studioSettings = await readThemeBase();
  expect(studioSettings.card).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 230, 239)',
  });
  expect(studioSettings.title).toEqual({ 'font-size': '24px', 'font-weight': '600' });
  expect(studioSettings.primary?.['background-color']).toBe('rgb(91, 76, 240)');

  await page.goto('/workspace/tasks');
  await expect(page.locator('#main .studio-workspace')).toBeVisible();
  const studioWorkspace = await page.evaluate(() => {
    const h1 = getComputedStyle(document.querySelector('#main .studio-workspace h1') as Element);
    const calendar = getComputedStyle(document.querySelector('#main .ui-calendar') as Element);
    const main = getComputedStyle(document.querySelector('#main') as Element);
    return {
      h1: { fontSize: h1.fontSize, fontWeight: h1.fontWeight },
      calendarRadius: calendar.borderRadius,
      calendarShadow: calendar.boxShadow,
      mainBackground: main.backgroundColor,
    };
  });
  expect(studioWorkspace.h1).toEqual({ fontSize: '24px', fontWeight: '600' });
  expect(studioWorkspace.calendarRadius).toBe('16px');
  expect(studioWorkspace.calendarShadow).not.toBe('none');
  expect(studioWorkspace.mainBackground).toBe('rgb(245, 246, 250)');

  // Returning from Studio restores Signal White and its UI 2.0 tokens.
  await page.goto('/settings/interface');
  await signalButton.click();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');

  await page.goto('/workspace/notes');
  await expect(page.locator('#main .studio-workspace')).toHaveCount(0);
  await expect(page.locator('aside.signal-rail')).toBeVisible();
  const signalNoteCard = await styleOf(page.locator('#main .ws-note-card').first(), [
    'border-radius',
    'background-color',
    'border-color',
  ]);
  expect(signalNoteCard).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
});
