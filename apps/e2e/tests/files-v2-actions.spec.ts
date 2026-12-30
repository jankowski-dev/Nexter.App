import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  expectToast,
  fileTile,
  folderTile,
  openSignalLabFiles,
  resetTables,
  setupOwner,
  shotsDir,
  uploadViaButton,
} from './files-v2-helpers';

test.skip(
  process.env.NEXTER_TEST_DB !== '1',
  'Set NEXTER_TEST_DB=1 and use a dedicated test database; this suite truncates auth tables.',
);

test.beforeEach(async () => {
  await resetTables();
  mkdirSync(shotsDir, { recursive: true });
});

async function createFolderUi(page: import('@playwright/test').Page, name: string) {
  await page.getByTestId('new-folder-btn').click();
  await page.getByRole('dialog').getByTestId('modal-input').fill(name);
  await page.getByRole('dialog').getByTestId('modal-confirm').click();
  await expectToast(page, `Папка «${name}» создана`);
  await expect(folderTile(page, name)).toBeVisible();
}

test('Signal Lab Files: selection, context menus, DnD, folder delete to root, trash, errors', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openSignalLabFiles(page);

  await createFolderUi(page, 'Alpha');
  await createFolderUi(page, 'Beta');
  await uploadViaButton(page, [
    { name: 'f1.txt', mimeType: 'text/plain', buffer: Buffer.from('one') },
    { name: 'f2.txt', mimeType: 'text/plain', buffer: Buffer.from('two') },
    { name: 'f3.txt', mimeType: 'text/plain', buffer: Buffer.from('three') },
  ]);
  for (const name of ['f1.txt', 'f2.txt', 'f3.txt']) {
    await expect(fileTile(page, name)).toBeVisible({ timeout: 15_000 });
  }
  await folderTile(page, 'Alpha').dblclick();
  await expect(page.getByTestId('breadcrumb')).toContainText('Alpha');
  await uploadViaButton(page, [
    { name: 'a1.txt', mimeType: 'text/plain', buffer: Buffer.from('alpha file') },
  ]);
  await expect(fileTile(page, 'a1.txt')).toBeVisible({ timeout: 15_000 });
  await page.locator('[data-crumb="root"]').click();

  // ── Selection: click, Ctrl, Shift, single bar, monochrome, padding ──────
  await fileTile(page, 'f1.txt').click();
  const bar = page.getByTestId('selection-bar');
  await expect(bar).toBeVisible();
  await expect(page.getByTestId('bulk-count')).toHaveText('1');
  for (const label of [
    'Открыть',
    'Скачать',
    'Переименовать',
    'Переместить в…',
    'В избранное',
    'Удалить',
    'Снять выделение',
  ]) {
    await expect(bar.getByRole('button', { name: new RegExp(label) })).toBeVisible();
  }
  const paddingBottom = await page
    .getByTestId('files-body')
    .evaluate((element) => getComputedStyle(element).paddingBottom);
  expect(paddingBottom).toBe('92px');
  const selectedFilter = await fileTile(page, 'f1.txt')
    .locator('.vb-ic')
    .evaluate((element) => getComputedStyle(element).filter);
  expect(selectedFilter).toContain('grayscale(1)');
  await page.screenshot({ path: `${shotsDir}/08-selection-single.png` });

  await fileTile(page, 'f3.txt').click({ modifiers: ['Shift'] });
  await expect(page.getByTestId('bulk-count')).toHaveText('3');
  await fileTile(page, 'f2.txt').click({ modifiers: ['Control'] });
  await expect(page.getByTestId('bulk-count')).toHaveText('2');
  await fileTile(page, 'f2.txt').click({ modifiers: ['Control'] });
  await expect(page.getByTestId('bulk-count')).toHaveText('3');
  await expect(bar.getByRole('button', { name: /^Открыть/ })).toHaveCount(0);
  await expect(bar.getByRole('button', { name: /^Переименовать/ })).toHaveCount(0);
  await expect(page.getByTestId('toast')).toHaveCount(0, { timeout: 5000 });
  await page.screenshot({ path: `${shotsDir}/09-selection-multi.png` });
  await page.keyboard.press('Escape');
  await expect(bar).toHaveCount(0);

  // ── Context menus: file, folder, background + clamp ─────────────────────
  await fileTile(page, 'f1.txt').click({ button: 'right' });
  const fileMenu = page.locator('[data-context-kind="file"]');
  await expect(fileMenu).toBeVisible();
  for (const label of [
    'Открыть',
    'Скачать',
    'Переименовать',
    'Переместить в…',
    'В избранное',
    'Удалить в корзину',
  ]) {
    await expect(fileMenu.getByRole('menuitem', { name: label })).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(fileMenu).toHaveCount(0);

  await folderTile(page, 'Alpha').click({ button: 'right' });
  const folderMenu = page.locator('[data-context-kind="folder"]');
  await expect(folderMenu).toBeVisible();
  await expect(folderMenu.getByRole('menuitem', { name: 'Открыть' })).toBeVisible();
  await expect(folderMenu.getByRole('menuitem', { name: 'В избранное' })).toBeVisible();
  await expect(folderMenu.getByRole('menuitem', { name: 'Удалить папку' })).toBeVisible();
  await page.keyboard.press('Escape');

  await fileTile(page, 'f1.txt').click();
  const body = page.getByTestId('files-body');
  const bodyBox = (await body.boundingBox())!;
  await page.mouse.click(bodyBox.x + bodyBox.width - 40, bodyBox.y + bodyBox.height / 2, {
    button: 'right',
  });
  const backgroundMenu = page.locator('[data-context-kind="background"]');
  await expect(backgroundMenu).toBeVisible();
  await expect(backgroundMenu).toContainText('Выбрать файл');
  await expect(backgroundMenu).toContainText('Создать папку');
  await expect(backgroundMenu).toContainText('Сортировка');
  await expect(backgroundMenu.getByRole('menuitem', { name: 'По изменению' })).toBeVisible();
  await expect(backgroundMenu.getByRole('menuitem', { name: 'По имени' })).toBeVisible();
  await expect(backgroundMenu.getByRole('menuitem', { name: 'По размеру' })).toBeVisible();
  await expect(backgroundMenu.getByRole('menuitem', { name: 'По типу' })).toBeVisible();
  await expect(backgroundMenu.getByRole('menuitem', { name: 'Снять выделение' })).toBeVisible();
  await page.screenshot({ path: `${shotsDir}/10-context-background.png` });
  await backgroundMenu.getByRole('menuitem', { name: 'Снять выделение' }).click();
  await expect(bar).toHaveCount(0);

  // Menu near the viewport edge stays clamped.
  await page.mouse.click(bodyBox.x + bodyBox.width - 40, bodyBox.y + bodyBox.height - 20, {
    button: 'right',
  });
  const clampedMenu = page.locator('[data-context-kind="background"]');
  await expect(clampedMenu).toBeVisible();
  const menuBox = (await clampedMenu.boundingBox())!;
  expect(menuBox.x).toBeGreaterThanOrEqual(9);
  expect(menuBox.y).toBeGreaterThanOrEqual(9);
  expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(1920 - 9);
  expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(1080 - 9);
  await clampedMenu.getByRole('menuitem', { name: 'По имени' }).click();
  await expect(page.getByTestId('sort-btn')).toContainText('По имени');

  // ── DnD: file → folder, folder self (rejected), folder → root crumb ─────
  await fileTile(page, 'f1.txt').dragTo(folderTile(page, 'Alpha'));
  await expectToast(page, 'Файл «f1.txt» перемещён в «Alpha»');
  await expect(fileTile(page, 'f1.txt')).toHaveCount(0);

  await folderTile(page, 'Alpha').dragTo(page.getByTestId('files-body'), {
    targetPosition: { x: 1200, y: 420 },
  });
  await expectToast(page, 'Папка уже в «Хранилище»');

  await folderTile(page, 'Alpha').dblclick();
  await createFolderUi(page, 'Gamma');
  await folderTile(page, 'Gamma').dragTo(page.locator('[data-crumb="root"]'));
  await expectToast(page, 'Папка «Gamma» перемещена в «Хранилище»');
  await page.locator('[data-crumb="root"]').click();
  await expect(folderTile(page, 'Gamma')).toBeVisible();

  // File → background (current smart context folder = last opened folder).
  await folderTile(page, 'Beta').dblclick();
  await expect(page.getByTestId('breadcrumb')).toContainText('Beta');
  await page.getByRole('tab', { name: /^Документы/ }).click();
  await expect(fileTile(page, 'f2.txt')).toBeVisible();
  await fileTile(page, 'f2.txt').dragTo(page.getByTestId('files-body'), {
    targetPosition: { x: 1200, y: 420 },
  });
  await expectToast(page, 'Файл «f2.txt» перемещён в «Beta»');
  await page.getByRole('tab', { name: /^Все/ }).click();
  await expect(page.getByTestId('breadcrumb')).toContainText('Beta');
  await expect(fileTile(page, 'f2.txt')).toBeVisible();
  await page.locator('[data-crumb="root"]').click();

  // ── Folder delete moves direct files/subfolders to root ─────────────────
  await createFolderUi(page, 'Del');
  await folderTile(page, 'Del').dblclick();
  await uploadViaButton(page, [
    { name: 'inner.txt', mimeType: 'text/plain', buffer: Buffer.from('inner') },
  ]);
  await expect(fileTile(page, 'inner.txt')).toBeVisible({ timeout: 15_000 });
  await createFolderUi(page, 'Sub');
  await page.locator('[data-crumb="root"]').click();
  await folderTile(page, 'Del').click({ button: 'right' });
  await page
    .locator('[data-context-kind="folder"]')
    .getByRole('menuitem', { name: 'Удалить папку' })
    .click();
  const delDialog = page.getByRole('dialog');
  await expect(delDialog.getByRole('heading', { name: 'Удалить папку «Del»?' })).toBeVisible();
  await expect(delDialog).toContainText('Файлы и вложенные папки переместятся в корень хранилища');
  await delDialog.getByTestId('modal-confirm').click();
  await expectToast(page, 'файлов перемещено в корень: 1');
  await expect(folderTile(page, 'Del')).toHaveCount(0);
  await expect(fileTile(page, 'inner.txt')).toBeVisible();
  await expect(folderTile(page, 'Sub')).toBeVisible();

  // ── Trash: restore, purge, empty ────────────────────────────────────────
  await fileTile(page, 'f3.txt').click({ button: 'right' });
  await page
    .locator('[data-context-kind="file"]')
    .getByRole('menuitem', { name: 'Удалить в корзину' })
    .click();
  await expect(page.getByRole('dialog')).toContainText('Удалить файл в корзину?');
  await page.getByRole('dialog').getByTestId('modal-confirm').click();
  await expectToast(page, 'Файл перемещён в корзину');
  await expect(fileTile(page, 'f3.txt')).toHaveCount(0);

  await page.getByRole('tab', { name: /^Корзина/ }).click();
  await expect(fileTile(page, 'f3.txt')).toBeVisible();
  await expect(page.getByTestId('breadcrumb')).toContainText('Корзина');
  await fileTile(page, 'f3.txt').click();
  await expect(bar.getByRole('button', { name: /^Восстановить/ })).toBeVisible();
  await expect(bar.getByRole('button', { name: /^Удалить навсегда/ })).toBeVisible();
  await bar.getByRole('button', { name: /^Восстановить/ }).click();
  await expectToast(page, 'Файл восстановлен: f3.txt');
  await expect(page.getByTestId('empty-state')).toHaveAttribute('data-empty-kind', 'trash');
  await page.screenshot({ path: `${shotsDir}/11-trash-empty.png` });

  await page.getByRole('tab', { name: /^Все/ }).click();
  await fileTile(page, 'f3.txt').click({ button: 'right' });
  await page
    .locator('[data-context-kind="file"]')
    .getByRole('menuitem', { name: 'Удалить в корзину' })
    .click();
  await page.getByRole('dialog').getByTestId('modal-confirm').click();
  await page.getByRole('tab', { name: /^Корзина/ }).click();
  await fileTile(page, 'f3.txt').click();
  await bar.getByRole('button', { name: /^Удалить навсегда/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Удалить файл навсегда?');
  await page.getByRole('dialog').getByTestId('modal-confirm').click();
  await expectToast(page, 'Файл удалён навсегда');
  await expect(page.getByTestId('empty-state')).toHaveAttribute('data-empty-kind', 'trash');

  // Multi-delete to trash + empty trash.
  await page.getByRole('tab', { name: /^Все/ }).click();
  await uploadViaButton(page, [
    { name: 'g1.txt', mimeType: 'text/plain', buffer: Buffer.from('g1') },
    { name: 'g2.txt', mimeType: 'text/plain', buffer: Buffer.from('g2') },
  ]);
  await expect(fileTile(page, 'g2.txt')).toBeVisible({ timeout: 15_000 });
  await fileTile(page, 'g1.txt').click();
  await fileTile(page, 'g2.txt').click({ modifiers: ['Control'] });
  await expect(page.getByTestId('bulk-count')).toHaveText('2');
  await bar.getByRole('button', { name: /^Удалить$/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Удалить выбранные объекты?');
  await expect(page.getByRole('dialog')).toContainText('Файлов: 2');
  await page.getByRole('dialog').getByTestId('modal-confirm').click();
  await expectToast(page, 'Удалено объектов: 2');
  await page.getByRole('tab', { name: /^Корзина/ }).click();
  await expect(fileTile(page, 'g1.txt')).toBeVisible();
  await page.getByTestId('empty-trash-btn').click();
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: 'Очистить корзину?' }),
  ).toBeVisible();
  await page.getByRole('dialog').getByTestId('modal-confirm').click();
  await expectToast(page, 'Корзина очищена');
  await expect(page.getByTestId('empty-state')).toHaveAttribute('data-empty-kind', 'trash');

  // ── Background menu upload + OS drop upload ─────────────────────────────
  await page.getByRole('tab', { name: /^Все/ }).click();
  await page.mouse.click(bodyBox.x + bodyBox.width - 60, bodyBox.y + 200, { button: 'right' });
  const chooserPromise = page.waitForEvent('filechooser');
  await page
    .locator('[data-context-kind="background"]')
    .getByRole('menuitem', { name: 'Выбрать файл' })
    .click();
  const chooser = await chooserPromise;
  await chooser.setFiles({ name: 'g3.txt', mimeType: 'text/plain', buffer: Buffer.from('g3') });
  await expect(fileTile(page, 'g3.txt')).toBeVisible({ timeout: 15_000 });

  const dataTransfer = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['dropped via os'], 'dropped.txt', { type: 'text/plain' }));
    return transfer;
  });
  await body.dispatchEvent('dragenter', { dataTransfer });
  await body.dispatchEvent('dragover', { dataTransfer });
  await body.dispatchEvent('drop', { dataTransfer });
  await expect(fileTile(page, 'dropped.txt')).toBeVisible({ timeout: 15_000 });

  // ── Errors: >10 MiB rejected client-side; 413 quota error from server ───
  await uploadViaButton(page, [
    {
      name: 'too-big.bin',
      mimeType: 'application/octet-stream',
      buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
    },
  ]);
  await expect(page.getByTestId('upload-error')).toContainText('Файл «too-big.bin» больше 10 МБ');
  await expect(fileTile(page, 'too-big.bin')).toHaveCount(0);
  await page.getByRole('button', { name: 'Скрыть' }).click();

  await page.route('**/api/v1/files', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fulfill({
      status: 413,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'FILES_QUOTA_EXCEEDED',
          message: 'Недостаточно места: занято 512 МБ из 512 МБ',
          requestId: 'quota-test',
          details: { usedBytes: 536870912, quotaBytes: 536870912, fileBytes: 5 },
        },
      }),
    });
  });
  await uploadViaButton(page, [
    { name: 'quota.txt', mimeType: 'text/plain', buffer: Buffer.from('quota') },
  ]);
  await expect(page.getByTestId('upload-error')).toContainText(
    /Недостаточно места: занято 512\s*МБ из 512\s*МБ/,
  );
  await expect(fileTile(page, 'quota.txt')).toHaveCount(0);
  await page.unroute('**/api/v1/files');
  await page.getByRole('button', { name: 'Скрыть' }).click();
});
