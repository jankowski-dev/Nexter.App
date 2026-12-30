import { expect, test } from '@playwright/test';
import {
  createGroup,
  enterV3,
  expandAll,
  openV3,
  resetTables,
  setupOwner,
} from './settings-v3-helpers';

test.skip(
  process.env.NEXTER_TEST_DB !== '1',
  'Set NEXTER_TEST_DB=1 and use a dedicated test database; this suite truncates auth tables.',
);

test.beforeEach(async () => {
  await resetTables();
});

test('Signal Lab Settings V3: command header, ten tabs, collapsed accordions and URL state', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await enterV3(page, '/settings/interface');
  await expect(page.locator('html')).toHaveAttribute('data-page-scope', 'settings-workspace');

  const title = page.locator('.sl-v3-command h1');
  await expect(title).toHaveText('Интерфейс');
  expect(await title.evaluate((el) => getComputedStyle(el).fontSize)).toBe('22px');
  expect(await title.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(255, 255, 255)');
  await expect(page.getByRole('heading', { name: 'Настройки', exact: true })).toHaveCount(0);
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await page.keyboard.press('Control+K');
  await expect(page.getByRole('searchbox')).toHaveCount(0);

  const nav = page.getByRole('navigation', { name: 'Разделы настроек' });
  const tabs = nav.getByRole('link');
  await expect(tabs).toHaveCount(10);
  expect(
    await nav.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length),
  ).toBe(5);
  const tops = await tabs.evaluateAll((els) =>
    els.map((el) => Math.round(el.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBe(2);

  const activeTab = nav.locator('[aria-current="page"]');
  await expect(activeTab).toHaveText(/Интерфейс/);
  const activeStyles = await activeTab.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      bg: style.backgroundColor,
      border: style.borderColor,
      color: style.color,
      shadow: style.boxShadow,
    };
  });
  expect(activeStyles).toEqual({
    bg: 'rgba(255, 255, 255, 0.05)',
    border: 'rgba(255, 255, 255, 0.08)',
    color: 'rgb(255, 255, 255)',
    shadow: 'none',
  });
  const inactiveTab = nav.getByRole('link', { name: /Задачи/ });
  await inactiveTab.hover();
  await expect
    .poll(() => inactiveTab.evaluate((el) => getComputedStyle(el).backgroundColor))
    .toBe('rgba(255, 255, 255, 0.03)');
  await activeTab.hover();
  await expect
    .poll(() => activeTab.evaluate((el) => getComputedStyle(el).backgroundColor))
    .toBe('rgba(255, 255, 255, 0.05)');

  const toggleAll = page.getByRole('button', { name: 'Развернуть все' });
  await expect(toggleAll).toBeVisible();
  const saveButton = page.getByRole('button', { name: 'Сохранить настройки' });
  await expect(saveButton).toBeVisible();
  await expect(saveButton).toBeDisabled();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Нет изменений');

  const bands = page.locator('.sl-v3-band');
  await expect(bands).toHaveCount(5);
  await expect(page.locator('.sl-v3-band-head[aria-expanded="false"]')).toHaveCount(5);
  await expect(page.locator('.sl-v3-band.is-collapsed')).toHaveCount(5);
  await expect(page.locator('.sl-v3-band-body[aria-hidden="true"]')).toHaveCount(5);
  const headShape = await page
    .locator('.sl-v3-band-head')
    .first()
    .evaluate((el) => Array.from(el.children).map((child) => child.className));
  expect(headShape).toEqual(['sl-v3-band-ico', 'sl-v3-band-copy', 'sl-v3-chev']);
  await expect(page.locator('.sl-v3-band-head .sl-v3-badge')).toHaveCount(0);

  await toggleAll.click();
  await expect(page.getByRole('button', { name: 'Свернуть все' })).toBeVisible();
  await expect(page.locator('.sl-v3-band-head[aria-expanded="true"]')).toHaveCount(5);
  await page.waitForTimeout(450);
  const headBox = await page.locator('.sl-v3-band-head').first().boundingBox();
  expect(Math.round(headBox?.height ?? 0)).toBe(55);
  const paddings = await page
    .locator('.sl-v3-band')
    .first()
    .evaluate((el) => {
      const head = el.querySelector('.sl-v3-band-head') as HTMLElement;
      const content = el.querySelector('.sl-v3-band-content') as HTMLElement;
      const hs = getComputedStyle(head);
      const cs = getComputedStyle(content);
      return {
        head: [hs.paddingTop, hs.paddingRight, hs.paddingBottom, hs.paddingLeft],
        content: [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft],
      };
    });
  expect(paddings.head).toEqual(['10px', '18px', '10px', '18px']);
  expect(paddings.content).toEqual(['10px', '18px', '10px', '18px']);
  const boxMetrics = await page
    .locator('.sl-v3-band')
    .first()
    .evaluate((el) => {
      const content = el.querySelector('.sl-v3-band-content') as HTMLElement;
      const head = el.querySelector('.sl-v3-band-head') as HTMLElement;
      const contentBox = content.getBoundingClientRect();
      const contentStyle = getComputedStyle(content);
      const chev = el.querySelector('.sl-v3-chev') as HTMLElement;
      return {
        contentLeft: Math.round(contentBox.left + parseFloat(contentStyle.paddingLeft)),
        headLeft: Math.round(head.getBoundingClientRect().left),
        contentRight: Math.round(contentBox.right - parseFloat(contentStyle.paddingRight)),
        chevRight: Math.round(chev.getBoundingClientRect().right),
      };
    });
  expect(boxMetrics.contentLeft).toBe(boxMetrics.headLeft + 18);
  expect(boxMetrics.contentRight).toBe(boxMetrics.chevRight);

  await page.getByRole('button', { name: 'Свернуть все' }).click();
  await expect(page.locator('.sl-v3-band-head[aria-expanded="false"]')).toHaveCount(5);
  await page.getByRole('button', { name: 'Развернуть все' }).click();
  await nav.getByRole('link', { name: /Трейдинг/ }).click();
  await expect(page).toHaveURL(/\/settings\/trading$/);
  await expect(page.locator('.sl-v3-command h1')).toHaveText('Трейдинг');
  await expect(page.locator('.sl-v3-band')).toHaveCount(4);
  await expect(page.locator('.sl-v3-band-head[aria-expanded="false"]')).toHaveCount(4);

  await nav.getByRole('link', { name: /Данные/ }).click();
  await expect(page).toHaveURL(/\/settings\/data$/);
  await expect(page.locator('.sl-v3-command h1')).toHaveText('Данные');
  await expect(page.getByRole('button', { name: 'Сохранить настройки' })).toHaveCount(0);
  await nav.getByRole('link', { name: /Доступ/ }).click();
  await expect(page).toHaveURL(/\/settings\/security$/);
  await expect(page.locator('.sl-v3-command h1')).toHaveText('Доступ');
  await expect(page.getByRole('button', { name: 'Сохранить настройки' })).toHaveCount(0);

  await nav.getByRole('link', { name: /Общие/ }).click();
  await expect(page).toHaveURL(/\/settings\/general$/);
  await expect(page.locator('.sl-v3-command h1')).toHaveText('Общие');
  await page.reload();
  await expect(page).toHaveURL(/\/settings\/general$/);
  await expect(page.locator('.sl-v3-command h1')).toHaveText('Общие');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal-lab');
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/settings\/interface$/);

  await page.goto('/settings/trading?group=market');
  await expect(page.locator('.sl-v3-band')).toHaveCount(4);
  await expect(
    page.locator('.sl-v3-band[data-group-id="market"] .sl-v3-band-head'),
  ).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.sl-v3-band[data-group-id="swap"] .sl-v3-band-head')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await page.reload();
  await expect(
    page.locator('.sl-v3-band[data-group-id="market"] .sl-v3-band-head'),
  ).toHaveAttribute('aria-expanded', 'true');
  await page.goto('/settings/trading?group=unknown');
  await expect(page.locator('.sl-v3-band')).toHaveCount(4);
  await expect(page.locator('.sl-v3-band-head[aria-expanded="true"]')).toHaveCount(0);

  for (const path of ['/settings/trading', '/settings/notifications', '/settings/ai']) {
    await page.goto(path);
    await expect(page.locator('.sl-v3-band').first()).toBeVisible();
    expect(await page.locator('#main select').count()).toBe(0);
    expect(await page.locator('#main input[type="time"]').count()).toBe(0);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/interface');
  await expect(page.locator('.sl-v3-command h1')).toHaveText('Интерфейс');
  expect(
    await page.locator('.sl-v3-command h1').evaluate((el) => getComputedStyle(el).fontSize),
  ).toBe('20px');
  const desktop = await page.evaluate(() => {
    const main = document.querySelector('#main') as HTMLElement;
    const band = document.querySelector('.sl-v3-band') as HTMLElement;
    const mainStyle = getComputedStyle(main);
    return {
      noOverflow:
        document.documentElement.scrollWidth <= window.innerWidth &&
        main.scrollWidth <= main.clientWidth,
      bgImage: mainStyle.backgroundImage,
      bandBg: getComputedStyle(band).backgroundColor,
    };
  });
  expect(desktop.noOverflow).toBe(true);
  expect(desktop.bgImage).toContain('radial-gradient');
  expect(desktop.bandBg).toBe('rgb(255, 255, 255)');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/settings/interface');
  await expect(page.locator('.sl-v3-page')).toBeVisible();
  const mobile = await page.evaluate(() => {
    const main = document.querySelector('#main') as HTMLElement;
    return {
      doc: document.documentElement.scrollWidth <= window.innerWidth,
      main: main.scrollWidth <= main.clientWidth,
    };
  });
  expect(mobile).toEqual({ doc: true, main: true });
});

test('Signal Lab Settings V3: custom Select and TimePicker keyboard, ARIA and portal behavior', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await enterV3(page);
  const groupA = await createGroup(page, 'Роботы T040');
  await createGroup(page, 'Наблюдение T040');
  const groupsResponse = await page.request.get('/api/v1/watchlist/groups');
  const apiGroups = (
    (await groupsResponse.json()) as { groups: Array<{ id: string; name: string }> }
  ).groups;

  await openV3(page, '/settings/notifications?group=viber');
  await expect(page.locator('.sl-v3-band[data-group-id="viber"] .sl-v3-band-head')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(page.locator('.sl-v3-band[data-group-id="inapp"] .sl-v3-band-head')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  const frequency = page.getByRole('group', { name: 'Частота доставки' });
  await frequency.getByRole('button', { name: 'Раз в день' }).click();
  const digest = page.getByRole('combobox', { name: 'Время дайджеста' });
  await expect(digest).toBeEnabled();
  await digest.click();
  const timeList = page.getByRole('listbox', { name: 'Время дайджеста' });
  await expect(timeList).toBeVisible();
  const timeOptions = timeList.getByRole('option');
  await expect(timeOptions).toHaveCount(48);
  await expect(timeOptions.first()).toHaveText('00:00');
  await expect(timeOptions.last()).toHaveText('23:30');
  await expect(timeList.locator('[role="option"][aria-selected="true"]')).toHaveCount(1);
  const timeBox = await timeList.boundingBox();
  expect(timeBox).not.toBeNull();
  expect(timeBox!.x).toBeGreaterThanOrEqual(0);
  expect(timeBox!.y).toBeGreaterThanOrEqual(0);
  expect(timeBox!.x + timeBox!.width).toBeLessThanOrEqual(1441);
  expect(timeBox!.y + timeBox!.height).toBeLessThanOrEqual(901);
  await page.keyboard.press('Escape');
  await expect(timeList).toHaveCount(0);
  await expect(digest).toBeFocused();
  await digest.focus();
  await page.keyboard.press('Enter');
  await expect(timeList).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(timeList).toHaveCount(0);
  await expect(digest).toBeFocused();
  await expect(digest).toContainText('20:30');
  await digest.click();
  await expect(timeList).toBeVisible();
  await page.locator('.sl-v3-command h1').click();
  await expect(timeList).toHaveCount(0);

  await page.evaluate(() => localStorage.setItem('nexter-theme', 'signal-dark'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal-lab');
  await frequency.getByRole('button', { name: 'Раз в день' }).click();
  await expect(digest).toBeEnabled();
  await digest.click();
  await expect(timeList).toBeVisible();
  expect(await timeList.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
    'rgb(17, 27, 43)',
  );
  await page.keyboard.press('Escape');

  await openV3(page, '/settings/trading?group=tokens');
  await expect(
    page.locator('.sl-v3-band[data-group-id="tokens"] .sl-v3-band-head'),
  ).toHaveAttribute('aria-expanded', 'true');
  const buyTrigger = page.getByRole('combobox', { name: 'Группа для покупки' });
  await buyTrigger.click();
  const buyList = page.getByRole('listbox', { name: 'Группа для покупки' });
  await expect(buyList).toBeVisible();
  const buyOptions = buyList.getByRole('option');
  await expect(buyOptions).toHaveCount(1 + apiGroups.length);
  await expect(buyOptions.first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(buyList).toHaveCount(0);
  await expect(buyTrigger).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(buyList).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(buyList).toHaveCount(0);
  await expect(buyTrigger).toContainText(apiGroups[0]!.name);
  await buyTrigger.click();
  await expect(buyList).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(buyList).toHaveCount(0);
  await buyTrigger.click();
  await expect(buyList).toBeVisible();
  await buyList.getByRole('option', { name: groupA.name }).click();
  await expect(buyTrigger).toContainText(groupA.name);
  await page.locator('.sl-v3-command h1').click();
  await expect(buyList).toHaveCount(0);

  const save = page.getByRole('button', { name: 'Сохранить настройки' });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Сохранено');
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Группа для покупки' })).toContainText(
    groupA.name,
  );
});

test('Signal Lab Settings V3: save states, drafts, error recovery and leave blocker', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await enterV3(page);
  await openV3(page, '/settings/general');
  await expect(page.locator('.sl-v3-band')).toHaveCount(2);
  await expandAll(page);
  const save = page.getByRole('button', { name: 'Сохранить настройки' });
  await expect(save).toBeDisabled();
  const timezone = page.getByLabel('Часовой пояс (IANA)');
  await timezone.fill('Europe/Moscow');
  await expect(save).toBeEnabled();

  const before = await save.boundingBox();
  await save.hover();
  await page.waitForTimeout(220);
  const hoverBox = await save.boundingBox();
  await save.focus();
  const focusBox = await save.boundingBox();
  await page.mouse.move(
    (before?.x ?? 0) + (before?.width ?? 0) / 2,
    (before?.y ?? 0) + (before?.height ?? 0) / 2,
  );
  await page.mouse.down();
  const activeBox = await save.boundingBox();
  const activeStyle = await save.evaluate((el) => ({
    transform: getComputedStyle(el).transform,
    scale: getComputedStyle(el).scale,
  }));
  await page.mouse.move(0, 0);
  await page.mouse.up();
  for (const box of [hoverBox, focusBox, activeBox]) {
    expect(Math.abs((box?.x ?? 0) - (before?.x ?? 0))).toBeLessThanOrEqual(0.5);
    expect(Math.abs((box?.y ?? 0) - (before?.y ?? 0))).toBeLessThanOrEqual(0.5);
    expect(Math.abs((box?.width ?? 0) - (before?.width ?? 0))).toBeLessThanOrEqual(0.5);
    expect(Math.abs((box?.height ?? 0) - (before?.height ?? 0))).toBeLessThanOrEqual(0.5);
  }
  expect(activeStyle).toEqual({ transform: 'none', scale: 'none' });

  const nav = page.getByRole('navigation', { name: 'Разделы настроек' });
  await nav.getByRole('link', { name: /Задачи/ }).click();
  await expect(page).toHaveURL(/\/settings\/tasks$/);
  await expect(page.locator('.sl-v3-band')).toHaveCount(1);
  await expandAll(page);
  const reminder = page.getByLabel('Напоминание заранее');
  await reminder.fill('15');
  const taskTime = page.getByRole('combobox', { name: 'Время задачи по умолчанию' });
  await taskTime.click();
  await page
    .getByRole('listbox', { name: 'Время задачи по умолчанию' })
    .getByRole('option', { name: '09:30' })
    .click();
  await expect(taskTime).toContainText('09:30');
  await nav.getByRole('link', { name: /Общие/ }).click();
  await expect(page.locator('.sl-v3-band')).toHaveCount(2);
  await expandAll(page);
  await expect(timezone).toHaveValue('Europe/Moscow');
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Сохранено');
  await expect(save).toBeDisabled();
  await nav.getByRole('link', { name: /Задачи/ }).click();
  await expect(page.locator('.sl-v3-band')).toHaveCount(1);
  await expandAll(page);
  await expect(reminder).toHaveValue('15');
  await expect(taskTime).toContainText('09:30');
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Сохранено');
  await page.reload();
  await expect(page.locator('.sl-v3-band')).toHaveCount(1);
  await expandAll(page);
  await expect(page.getByLabel('Напоминание заранее')).toHaveValue('15');
  await expect(page.getByRole('combobox', { name: 'Время задачи по умолчанию' })).toContainText(
    '09:30',
  );

  await nav.getByRole('link', { name: /Общие/ }).click();
  await expect(page.locator('.sl-v3-band')).toHaveCount(2);
  await expandAll(page);
  await expect(page.getByLabel('Часовой пояс (IANA)')).toHaveValue('Europe/Moscow');
  const tz = page.getByLabel('Часовой пояс (IANA)');
  await tz.fill('Europe/Warsaw');
  let patchCount = 0;
  await page.route('**/api/v1/settings', async (route) => {
    if (route.request().method() === 'PATCH') {
      patchCount += 1;
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          error: { code: 'INTERNAL_ERROR', message: 'boom', requestId: 'req-t040-1' },
        }),
      });
      return;
    }
    await route.continue();
  });
  await save.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Внутренняя ошибка');
  await expect(tz).toHaveValue('Europe/Warsaw');
  await expect(save).toBeEnabled();
  expect(patchCount).toBe(1);
  await page.unroute('**/api/v1/settings');
  await save.click();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Сохранено');
  await page.reload();
  await expect(page.locator('.sl-v3-band')).toHaveCount(2);
  await expandAll(page);
  await expect(page.getByLabel('Часовой пояс (IANA)')).toHaveValue('Europe/Warsaw');

  const tzDraft = page.getByLabel('Часовой пояс (IANA)');
  await tzDraft.fill('Asia/Almaty');
  await page.getByRole('link', { name: 'Dashboard' }).click();
  const dialog = page.getByRole('dialog', { name: 'Уйти без сохранения?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Остаться' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/settings\/general$/);
  await expect(tzDraft).toHaveValue('Asia/Almaty');
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Уйти без сохранения' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('Signal Lab Settings V3: interface preferences, layout metrics and notes', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await enterV3(page);
  await expandAll(page);
  await expect(page.getByRole('button', { name: 'Дизайн Signal', exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Дизайн Signal Lab', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');

  const stackWidths = await page
    .locator('.sl-v3-stack-field')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
  expect(stackWidths).toHaveLength(2);
  expect(Math.abs(stackWidths[0]! - stackWidths[1]!)).toBeLessThanOrEqual(1);
  const toneWidths = await page
    .locator('.sl-v3-band[data-group-id="tone"] .sl-v3-field')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
  expect(toneWidths).toHaveLength(3);
  expect(Math.abs(toneWidths[0]! - toneWidths[1]!)).toBeLessThanOrEqual(1);
  expect(Math.abs(toneWidths[0]! - toneWidths[2]!)).toBeLessThanOrEqual(1);
  const controls = await page
    .locator('.sl-v3-band[data-group-id="poll"] .sl-v3-field-ctl')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
  expect(controls).toEqual([314, 314, 314, 314]);
  const pollRows = await page
    .locator('.sl-v3-band[data-group-id="poll"] .sl-v3-field')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  expect(new Set(pollRows).size).toBe(2);
  const colorsBox = await page
    .locator('.sl-v3-band[data-group-id="tone"] .sl-v3-field--colors')
    .boundingBox();
  const toneBox = await page
    .locator('.sl-v3-band[data-group-id="tone"] .sl-v3-band-content')
    .boundingBox();
  expect(colorsBox).not.toBeNull();
  expect(toneBox).not.toBeNull();
  expect(colorsBox!.x + colorsBox!.width).toBeLessThanOrEqual(toneBox!.x + toneBox!.width / 2);
  for (const name of ['Сохранить цвета', 'Сбросить']) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(Math.round(box?.width ?? 0)).toBe(36);
    expect(Math.round(box?.height ?? 0)).toBe(36);
  }

  await page.getByRole('button', { name: 'Тема Тёмная', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Тема Светлая', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  const density = page.getByRole('group', { name: 'Плотность' });
  await density.getByRole('button', { name: 'Плотная' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'dense');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-signal-density')))
    .toBe('dense');
  await page.getByRole('button', { name: 'Акцент шалфей' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'sage');

  const posInput = page.getByLabel('Позитивный цвет');
  await posInput.evaluate((el) => {
    const input = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, '#00aa00');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.getByRole('button', { name: 'Сохранить цвета' }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-positive-color')))
    .toBe('#00aa00');
  await page.getByRole('button', { name: 'Сбросить' }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-positive-color')))
    .toBe('#0284c7');

  await page.getByRole('switch', { name: 'Тикер в шапке' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-ticker', 'off');
  await page.getByRole('switch', { name: 'Автообновление котировок' }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-signal-live')))
    .toBe('off');
  await page.getByRole('switch', { name: 'Уменьшить анимации' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce');

  await expect(page.getByLabel('Интервал уведомлений')).toHaveCount(0);
  await page.getByLabel('Интервал дашборда').fill('20');
  const save = page.getByRole('button', { name: 'Сохранить настройки' });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Сохранено');
  await page.reload();
  await expect(page.locator('.sl-v3-band')).toHaveCount(5);
  await expandAll(page);
  await expect(page.getByLabel('Интервал дашборда')).toHaveValue('20');

  const chainField = page.locator('.sl-v3-field--chain');
  await chainField.getByRole('button', { name: /Ethereum/ }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-wallet-chain')))
    .toBe('ethereum');
  await chainField.getByRole('button', { name: /BSC/ }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('nexter-wallet-chain')))
    .toBe('bsc');

  await openV3(page, '/settings/notes');
  await expect(page.locator('.sl-v3-band')).toHaveCount(1);
  await expandAll(page);
  const notesBand = page.locator('.sl-v3-band[data-group-id="notes-store"]');
  await expect(notesBand).not.toContainText('ИИ для заметок');
  await expect(notesBand).not.toContainText('DeepSeek');
  const notesField = await notesBand.locator('.sl-v3-field').boundingBox();
  const notesContent = await notesBand.locator('.sl-v3-band-content').boundingBox();
  expect(notesField).not.toBeNull();
  expect(notesContent).not.toBeNull();
  expect(notesField!.x + notesField!.width).toBeLessThan(notesContent!.x + notesContent!.width / 2);
  const autosave = page.getByLabel('Интервал автосохранения');
  await expect(autosave).toHaveValue('10');
  await autosave.fill('25');
  await page.getByRole('button', { name: 'Сохранить настройки' }).click();
  await expect(page.locator('.sl-v3-save-status')).toHaveText('Сохранено');
  await page.reload();
  await expect(page.locator('.sl-v3-band')).toHaveCount(1);
  await expandAll(page);
  await expect(page.getByLabel('Интервал автосохранения')).toHaveValue('25');
});
