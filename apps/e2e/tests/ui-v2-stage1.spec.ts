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
  await expect(page.locator('.sig-settings-panel, .sig-settings-nav')).toHaveCount(0);
  await expect(page.locator('.fa-page .view-head h1.display-title')).toHaveText('Настройки');
  await page.waitForTimeout(200);
  await shot('settings-interface-light.png');

  // Literal mock Settings shell: title, 220px side nav, panel and theme tiles.
  expect(
    await styleOf(signalButton, ['border-radius', 'background-color', 'border-color', 'font-size']),
  ).toMatchObject({
    'border-radius': '11px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(31, 79, 255)',
    'font-size': '13.5px',
  });
  await expect(page.locator('.fa-theme-row .fa-theme-tile')).toHaveCount(3);
  const settingsPage = await page.evaluate(() => {
    const read = (element: Element | null, keys: string[]) => {
      if (!element) return null;
      const style = getComputedStyle(element);
      return Object.fromEntries(keys.map((key) => [key, style.getPropertyValue(key).trim()]));
    };
    return {
      h1: read(document.querySelector('#main h1.display-title'), [
        'font-size',
        'font-weight',
        'font-family',
        'color',
      ]),
      layout: read(document.querySelector('#main .fa-settings-layout'), [
        'display',
        'grid-template-columns',
        'gap',
      ]),
      nav: read(document.querySelector('#main .fa-set-nav'), [
        'background-color',
        'border-color',
        'border-radius',
      ]),
      panel: read(document.querySelector('#main .fa-set-panel'), [
        'background-color',
        'border-color',
        'border-radius',
        'padding',
      ]),
      panelTitle: read(document.querySelector('#main .fa-set-panel > h2'), [
        'font-size',
        'font-weight',
        'font-family',
      ]),
    };
  });
  expect(settingsPage.h1).toMatchObject({
    'font-size': '29px',
    'font-weight': '300',
    color: 'rgb(14, 22, 38)',
  });
  expect(settingsPage.h1?.['font-family']).toContain('Inter Tight');
  expect(settingsPage.layout).toMatchObject({ display: 'grid', gap: '22px' });
  expect(settingsPage.layout?.['grid-template-columns']).toMatch(/^220px /);
  expect(settingsPage.nav).toMatchObject({
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
    'border-radius': '16px',
  });
  expect(settingsPage.panel).toMatchObject({
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
    'border-radius': '14px',
    padding: '18px 20px',
  });
  expect(settingsPage.panelTitle).toMatchObject({ 'font-size': '20px', 'font-weight': '400' });

  await page.goto('/settings/general');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect(page.getByRole('heading', { name: 'Общие', exact: true })).toBeVisible();
  const input = await styleOf(page.locator('.fa-input:not(:disabled)').first(), [
    'border-radius',
    'border-color',
    'background-color',
    'color',
    'font-size',
  ]);
  expect(input).toMatchObject({
    'border-radius': '10px',
    'background-color': 'rgb(241, 246, 255)',
    color: 'rgb(14, 22, 38)',
    'font-size': '13px',
  });
  const switcher = page.getByRole('switch', { name: 'Включать газ в стоимость покупки' });
  expect(
    await styleOf(switcher, ['width', 'height', 'border-radius', 'background-color']),
  ).toMatchObject({
    width: '38px',
    height: '22px',
    'border-radius': '12px',
  });

  // Workspace: mock tabs, calendar, controls and drawers.
  await page.goto('/workspace/tasks');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect(page.getByRole('status', { name: 'Загрузка страницы' })).toHaveCount(0);
  await expect(page.locator('#main .fa-page.ws-page.ws-page-tasks')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Workspace', exact: true })).toBeVisible();
  await expect(page.locator('#main .fa-tabs.ws-tabs')).toBeVisible();
  const activeTasksTab = page.locator('#main .fa-tabs.ws-tabs [role="tab"][aria-selected="true"]');
  await expect(activeTasksTab).toContainText('Задачи');
  await expect(activeTasksTab).toHaveCSS('border-bottom-color', 'rgb(31, 79, 255)');
  await expect(page.locator('#main .ws-cal-card')).toBeVisible();
  await shot('workspace-tasks-light.png');
  const tasksPage = await page.evaluate(() => {
    const read = (element: Element | null, keys: string[]) => {
      if (!element) return null;
      const style = getComputedStyle(element);
      return Object.fromEntries(keys.map((key) => [key, style.getPropertyValue(key).trim()]));
    };
    return {
      h1: read(document.querySelector('#main h1.display-title'), ['font-size', 'font-weight']),
      calendar: read(document.querySelector('#main .ws-cal-card'), [
        'border-radius',
        'background-color',
        'border-color',
        'box-shadow',
      ]),
      activeTab: read(
        document.querySelector('#main .fa-tabs.ws-tabs [role="tab"][aria-selected="true"]'),
        ['border-bottom-width', 'border-bottom-color', 'color'],
      ),
      search: read(document.querySelector('#main .ws-search'), [
        'height',
        'border-radius',
        'background-color',
      ]),
      viewActive: read(document.querySelector('#main .ws-seg-btn.active'), [
        'background-color',
        'color',
        'border-radius',
      ]),
    };
  });
  expect(tasksPage.h1).toEqual({ 'font-size': '29px', 'font-weight': '300' });
  expect(tasksPage.calendar).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 235, 242)',
  });
  expect(tasksPage.calendar?.['box-shadow']).not.toBe('none');
  expect(tasksPage.activeTab?.['border-bottom-width']).toBe('2px');
  expect(tasksPage.activeTab?.['border-bottom-color']).toBe('rgb(31, 79, 255)');
  expect(tasksPage.search?.['height']).toBe('34px');
  expect(tasksPage.viewActive?.['background-color']).toBe('rgb(255, 255, 255)');

  const createTaskButton = page.getByRole('button', { name: 'Новая задача' }).first();
  await createTaskButton.click();
  const taskDrawer = page.locator('.ws-task-drawer');
  await expect(taskDrawer).toBeVisible();
  await shot('workspace-task-drawer.png');
  expect(
    await styleOf(taskDrawer, ['border-radius', 'background-color', 'border-left-color']),
  ).toMatchObject({
    'background-color': 'rgb(255, 255, 255)',
    'border-left-color': 'rgb(231, 235, 242)',
  });
  const taskTitle = taskDrawer.locator('input[aria-label="Название задачи"]');
  await expect(taskTitle).toBeVisible();
  await expect(taskTitle).toHaveAttribute('placeholder', 'Название задачи');
  await taskTitle.fill('Signal task');
  await page.keyboard.press('Escape');
  await expect(taskDrawer).toHaveCount(0);
  await page.getByRole('button', { name: 'Список' }).click();
  await expect(page.locator('#main .fa-page')).toContainText('Signal task');

  await page.goto('/workspace/notes');
  await expect(page.locator('#main .fa-page.ws-page-notes')).toBeVisible();
  await page.getByRole('button', { name: 'Новая заметка' }).first().click();
  const noteDrawer = page.locator('.ws-note-canvas');
  await expect(noteDrawer).toBeVisible();
  await noteDrawer.locator('input[aria-label="Заголовок заметки"]').fill('Signal note');
  await page.keyboard.press('Escape');
  await expect(noteDrawer).toHaveCount(0);
  const noteCard = page.locator('#main .ws-note-card').first();
  await expect(noteCard).toBeVisible();
  await expect(noteCard).toContainText('Signal note');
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
  await expect(page.locator('#main .ws-file-groups')).toBeVisible();
  const activeGroup = page.locator('#main .ws-file-groups .ws-group-pill.active').first();
  await expect(activeGroup).toHaveAttribute('aria-pressed', 'true');
  const activeGroupStyle = await styleOf(activeGroup, [
    'height',
    'border-radius',
    'background-color',
    'color',
  ]);
  expect(activeGroupStyle['height']).toBe('32px');
  expect(activeGroupStyle['border-radius']).toBe('99px');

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
      panel: read(document.querySelector('#main .fa-set-panel'), [
        'background-color',
        'border-color',
        'border-radius',
      ]),
      nav: read(document.querySelector('#main .fa-set-nav'), ['background-color', 'border-color']),
      h1: read(document.querySelector('#main h1.display-title'), ['color']),
      h2: read(document.querySelector('#main .fa-set-panel > h2'), ['color']),
      selectedTile: read(document.querySelector('#main .fa-theme-tile[aria-pressed="true"]'), [
        'background-color',
        'color',
      ]),
    };
  });
  expect(darkStyles.panel).toMatchObject({
    'background-color': 'rgb(21, 29, 43)',
    'border-color': 'rgb(38, 50, 72)',
    'border-radius': '14px',
  });
  expect(darkStyles.nav).toMatchObject({
    'background-color': 'rgb(21, 29, 43)',
    'border-color': 'rgb(38, 50, 72)',
  });
  expect(darkStyles.h1).toEqual({ color: 'rgb(236, 242, 255)' });
  expect(darkStyles.h2).toEqual({ color: 'rgb(236, 242, 255)' });
  expect(darkStyles.selectedTile?.['background-color']).toBe('rgb(21, 29, 43)');

  // Studio remains a separate path with its own legacy mode and opt-in UI 2.0 layer.
  await studioButton.click();
  await expect(html).toHaveAttribute('data-design', 'studio');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).not.toHaveAttribute('data-ui', 'v2');
  await expect(html).not.toHaveAttribute('data-ui-scope');
  await page.waitForTimeout(250);
  await expect(page.locator('#main .fa-settings-layout')).toHaveCount(0);
  await expect(page.locator('#main .ui-card').first()).toBeVisible();

  await page.getByRole('button', { name: 'Включить UI 2.0', exact: true }).click();
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');
  await expect(html).toHaveAttribute('data-design', 'studio');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.waitForTimeout(250);

  const studioSettings = await page.evaluate(() => {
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
    };
  });
  expect(studioSettings.card).toMatchObject({
    'border-radius': '16px',
    'background-color': 'rgb(255, 255, 255)',
    'border-color': 'rgb(231, 230, 239)',
  });
  expect(studioSettings.title).toEqual({ 'font-size': '24px', 'font-weight': '600' });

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

  // Returning from Studio restores Signal Light and its mock UI.
  await page.goto('/settings/interface');
  await signalButton.click();
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(html).toHaveAttribute('data-ui', 'v2');
  await expect(html).toHaveAttribute('data-ui-scope', 'settings-workspace');

  await page.goto('/workspace/notes');
  await expect(page.locator('#main .studio-workspace')).toHaveCount(0);
  await expect(page.locator('aside.signal-rail')).toBeVisible();
  await expect(page.locator('#main .fa-page.ws-page-notes')).toBeVisible();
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
