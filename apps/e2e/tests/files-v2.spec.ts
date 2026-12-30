import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  apiCreateFolder,
  collectPageHealth,
  expectToast,
  fileTile,
  folderTile,
  minimalPdf,
  noHorizontalOverflow,
  openSignalLabFiles,
  resetTables,
  setupOwner,
  shotsDir,
  tinyPng,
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

test('Signal Lab Files: header, centered search, dense grid 13/9, light/dark, no overflow', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const health = collectPageHealth(page);
  await setupOwner(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openSignalLabFiles(page);

  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.getByRole('heading', { level: 1, name: 'Файлы' })).toBeVisible();
  const stats = page.getByTestId('header-stats');
  await expect(stats).toHaveText(/0\s*файлов · 0\s*папок · .+ из .+/);
  await expect(page.getByTestId('new-folder-btn')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Новая папка' })).toHaveCount(1);
  await expect(page.getByTestId('upload-btn')).toBeVisible();
  await expect(page.getByTestId('search-input')).toHaveAttribute('placeholder', 'Поиск по файлам');
  await expect(page.getByTestId('search-input')).toHaveAttribute('aria-label', 'Поиск по файлам');
  await expect(page.getByRole('tab')).toHaveCount(8);
  for (const label of [
    'Все',
    'Документы',
    'Изображения',
    'Аудио и видео',
    'Архивы',
    'Другое',
    'Избранное',
    'Корзина',
  ]) {
    await expect(page.getByRole('tab', { name: new RegExp(`^${label}`) })).toBeVisible();
  }
  await expect(page.getByRole('tab', { name: /^Все/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('empty-state')).toHaveAttribute('data-empty-kind', 'folder');
  await expect(page.getByTestId('empty-state')).toContainText('В хранилище пока пусто');
  expect(
    await page
      .getByTestId('search-input')
      .evaluate((element) => getComputedStyle(element).backgroundColor),
  ).toBe('rgba(0, 0, 0, 0)');
  await page.screenshot({ path: `${shotsDir}/01-empty-1920-light.png` });

  const searchCentering = async (viewportWidth: number) => {
    const delta = await page.evaluate(() => {
      const header = document.querySelector('.vb-cmd')!.getBoundingClientRect();
      const search = document.querySelector('.vb-search')!.getBoundingClientRect();
      return Math.abs(search.left + search.width / 2 - (header.left + header.width / 2));
    });
    expect(delta, `search center at ${viewportWidth}`).toBeLessThanOrEqual(1.5);
  };
  await searchCentering(1920);

  for (let index = 1; index <= 15; index += 1) {
    await apiCreateFolder(page, `Папка ${String(index).padStart(2, '0')}`);
  }
  await page.reload();
  await expect(page.getByTestId('files-v2')).toBeVisible();
  await expect(page.locator('[data-tile="folder"]')).toHaveCount(15, { timeout: 15_000 });
  await uploadViaButton(page, [
    { name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('sample') },
    { name: 'photo.png', mimeType: 'image/png', buffer: tinyPng },
  ]);
  await expect(fileTile(page, 'sample.txt')).toBeVisible({ timeout: 15_000 });
  await expect(fileTile(page, 'photo.png')).toBeVisible({ timeout: 15_000 });

  const metrics = await page.evaluate(() => {
    const grid = document.querySelector('.vb-grid') as HTMLElement;
    const style = getComputedStyle(grid);
    return {
      columns: style.gridTemplateColumns.split(' ').length,
      rowGap: style.rowGap,
      columnGap: style.columnGap,
      justify: style.justifyContent,
    };
  });
  expect(metrics).toEqual({
    columns: 13,
    rowGap: '13px',
    columnGap: '10px',
    justify: 'start',
  });
  const folderArt = await folderTile(page, 'Папка 01').locator('.vb-tile-art').boundingBox();
  expect(Math.round(folderArt?.width ?? 0)).toBe(92);
  expect(Math.round(folderArt?.height ?? 0)).toBe(92);
  const flatIcon = await fileTile(page, 'sample.txt').locator('.vb-tile-art').boundingBox();
  expect(Math.round(flatIcon?.width ?? 0)).toBe(74);
  const photoBox = await fileTile(page, 'photo.png').locator('.vb-photo-box').boundingBox();
  expect(Math.round(photoBox?.width ?? 0)).toBe(92);
  expect(Math.round(photoBox?.height ?? 0)).toBe(68);
  await expect(fileTile(page, 'sample.txt').locator('.vb-ic')).toHaveAttribute(
    'data-style',
    'vb-flat-v1',
  );
  await expect(folderTile(page, 'Папка 01').locator('.vb-ic').first()).toHaveAttribute(
    'data-folder-style',
    'vb-glass-ref-v3',
  );
  expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `${shotsDir}/02-files-1920-light.png` });

  await page.setViewportSize({ width: 1440, height: 900 });
  await searchCentering(1440);
  const medium = await page.evaluate(() => {
    const grid = document.querySelector('.vb-grid') as HTMLElement;
    return {
      columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      gridWidth: grid.getBoundingClientRect().width,
    };
  });
  expect(medium.columns).toBe(9);
  const folderArt1440 = await folderTile(page, 'Папка 01').locator('.vb-tile-art').boundingBox();
  expect(Math.round(folderArt1440?.width ?? 0)).toBe(88);
  const flat1440 = await fileTile(page, 'sample.txt').locator('.vb-tile-art').boundingBox();
  expect(Math.round(flat1440?.width ?? 0)).toBe(72);
  const photo1440 = await fileTile(page, 'photo.png').locator('.vb-photo-box').boundingBox();
  expect(Math.round(photo1440?.width ?? 0)).toBe(86);
  expect(Math.round(photo1440?.height ?? 0)).toBe(64);
  expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `${shotsDir}/03-files-1440-light.png` });

  await page.evaluate(() => localStorage.setItem('nexter-theme', 'signal-dark'));
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByTestId('files-v2')).toBeVisible();
  await expect(page.locator('[data-tile="folder"]')).toHaveCount(15, { timeout: 15_000 });
  expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0);
  const darkSurface = await page
    .locator('.vb-main')
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(darkSurface).toBe('rgb(18, 27, 43)');
  await page.screenshot({ path: `${shotsDir}/04-files-1440-dark.png` });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.screenshot({ path: `${shotsDir}/05-files-1920-dark.png` });

  await page.evaluate(() => localStorage.setItem('nexter-theme', 'signal'));
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
  expect(health.consoleErrors).toEqual([]);
  expect(health.failedResponses).toEqual([]);
});

test('Signal Lab Files: folders, navigation, uploads, duplicates, previews, tabs, search, sort', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const health = collectPageHealth(page);
  await setupOwner(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openSignalLabFiles(page);

  // Folder create + navigation + nested folder.
  await page.getByTestId('new-folder-btn').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Новая папка' })).toBeVisible();
  expect(
    await dialog
      .getByTestId('modal-input')
      .evaluate((element) => getComputedStyle(element).backgroundColor),
  ).not.toBe('rgb(241, 246, 255)');
  await page.screenshot({ path: `${shotsDir}/13-new-folder-modal.png` });
  await dialog.getByTestId('modal-input').fill('Работа');
  await dialog.getByTestId('modal-confirm').click();
  await expectToast(page, 'Папка «Работа» создана');
  await expect(folderTile(page, 'Работа')).toBeVisible();

  await page.getByTestId('new-folder-btn').click();
  await page.getByRole('dialog').getByTestId('modal-input').fill('работа');
  await page.getByRole('dialog').getByTestId('modal-confirm').click();
  await expect(page.getByRole('dialog').getByTestId('modal-error')).toHaveText(
    'Папка с таким названием уже есть',
  );
  await page.getByRole('dialog').getByTestId('modal-cancel').click();

  await folderTile(page, 'Работа').dblclick();
  await expect(page.getByTestId('breadcrumb')).toContainText('Работа');
  await expect(page.getByTestId('empty-state')).toContainText('В папке «Работа» пока пусто');
  await page.getByTestId('new-folder-btn').click();
  await page.getByRole('dialog').getByTestId('modal-input').fill('Отчёты');
  await page.getByRole('dialog').getByTestId('modal-confirm').click();
  await expect(folderTile(page, 'Отчёты')).toBeVisible();
  await folderTile(page, 'Отчёты').dblclick();
  await expect(page.getByTestId('breadcrumb')).toContainText('Отчёты');
  await page.locator('[data-crumb="root"]').click();
  await expect(page.getByTestId('breadcrumb')).not.toContainText('Работа');

  // Uploads: text, image, pdf, json, audio, svg.
  await uploadViaButton(page, [
    { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello files v2') },
    { name: 'photo.png', mimeType: 'image/png', buffer: tinyPng },
    { name: 'report.pdf', mimeType: 'application/pdf', buffer: minimalPdf() },
    { name: 'data.json', mimeType: 'application/json', buffer: Buffer.from('{"b":1,"a":2}') },
    { name: 'voice.ogg', mimeType: 'audio/ogg', buffer: Buffer.from('OggS') },
    {
      name: 'logo.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
    },
  ]);
  for (const name of [
    'note.txt',
    'photo.png',
    'report.pdf',
    'data.json',
    'voice.ogg',
    'logo.svg',
  ]) {
    await expect(fileTile(page, name)).toBeVisible({ timeout: 20_000 });
  }
  await expect(fileTile(page, 'photo.png').locator('.vb-photo')).toBeVisible();
  await expect(fileTile(page, 'photo.png').locator('.vb-photo')).toHaveAttribute(
    'src',
    /disposition=inline/,
  );
  await expect(fileTile(page, 'note.txt').locator('.vb-ic')).toHaveAttribute(
    'data-style',
    'vb-flat-v1',
  );

  // Duplicate upload auto-suffix via server.
  await uploadViaButton(page, [
    { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('second') },
  ]);
  await expect(fileTile(page, 'note (2).txt')).toBeVisible({ timeout: 15_000 });

  // Text quick preview.
  await fileTile(page, 'note.txt').dblclick();
  const preview = page.getByTestId('quick-preview');
  await expect(preview).toBeVisible();
  await expect(preview.getByTestId('preview-text')).toContainText('hello files v2');
  await page.screenshot({ path: `${shotsDir}/06-quick-preview-text.png` });
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);

  // JSON preview pretty-prints.
  await fileTile(page, 'data.json').dblclick();
  await expect(page.getByTestId('quick-preview').getByTestId('preview-text')).toContainText(
    '"b": 1',
  );
  await page
    .getByTestId('quick-preview')
    .getByRole('button', { name: 'Закрыть', exact: true })
    .last()
    .click();
  await expect(page.getByTestId('quick-preview')).toHaveCount(0);

  // Audio preview uses inline URL.
  await fileTile(page, 'voice.ogg').dblclick();
  const audio = page.getByTestId('quick-preview').getByTestId('preview-audio');
  await expect(audio).toBeVisible();
  await expect(audio).toHaveAttribute('controls', '');
  await expect(audio).toHaveAttribute('src', /disposition=inline/);
  await page.keyboard.press('Escape');

  // SVG gets no inline preview, only explanation + download.
  await fileTile(page, 'logo.svg').dblclick();
  const svgPreview = page.getByTestId('quick-preview');
  await expect(svgPreview).toContainText('предпросмотр недоступен в браузере');
  await expect(svgPreview.getByTestId('preview-download')).toBeVisible();
  await expect(svgPreview.locator('img')).toHaveCount(0);
  await svgPreview.getByTestId('preview-download').click();
  await svgPreview.getByRole('button', { name: 'Закрыть', exact: true }).last().click();

  // Image lightbox with 2 images, arrows, counter and backdrop close.
  await uploadViaButton(page, [{ name: 'photo2.png', mimeType: 'image/png', buffer: tinyPng }]);
  await expect(fileTile(page, 'photo2.png')).toBeVisible({ timeout: 15_000 });
  await fileTile(page, 'photo.png').dblclick();
  const lightbox = page.getByTestId('lightbox');
  await expect(lightbox).toBeVisible();
  await expect(page.getByTestId('lightbox-name')).toHaveText('photo.png');
  const beforeCounter = await page.getByTestId('lightbox-counter').textContent();
  expect(beforeCounter?.trim()).toMatch(/^[12] \/ 2$/);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('lightbox-name')).toHaveText('photo2.png');
  const afterCounter = await page.getByTestId('lightbox-counter').textContent();
  expect(afterCounter).not.toBe(beforeCounter);
  await page.getByTestId('lightbox-next').click();
  await expect(page.getByTestId('lightbox-name')).toHaveText('photo.png');
  await expect(page.getByTestId('toast')).toHaveCount(0, { timeout: 5000 });
  await page.screenshot({ path: `${shotsDir}/07-lightbox-1920.png` });
  await page.locator('[data-lb-stage]').click({ position: { x: 12, y: 12 } });
  await expect(lightbox).toHaveCount(0);

  // PDF opens in a new tab via the inline endpoint with hardened headers.
  const pdfTile = fileTile(page, 'report.pdf');
  const pdfId = await pdfTile.getAttribute('data-file-id');
  expect(pdfId).toBeTruthy();
  const popupPromise = page.context().waitForEvent('page');
  await pdfTile.dblclick();
  const popup = await popupPromise;
  await expect.poll(() => popup.url()).toContain('/content?disposition=inline');
  await popup.close();
  const inlineResponse = await page.request.get(
    `/api/v1/files/${pdfId}/content?disposition=inline`,
  );
  expect(inlineResponse.status()).toBe(200);
  expect(inlineResponse.headers()['content-type']).toBe('application/pdf');
  expect(inlineResponse.headers()['content-disposition']).toMatch(/^inline;/);
  expect(inlineResponse.headers()['x-content-type-options']).toBe('nosniff');
  expect(inlineResponse.headers()['content-security-policy']).toContain('sandbox');

  // Search (debounced server query), Ctrl+K and Escape clear.
  await page.keyboard.press('Control+K');
  await expect(page.getByTestId('search-input')).toBeFocused();
  await page.getByTestId('search-input').fill('note');
  await expect(fileTile(page, 'note.txt')).toBeVisible();
  await expect(fileTile(page, 'photo.png')).toHaveCount(0);
  await expect(page.locator('.vb-searchinfo')).toContainText('Поиск: «note»');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('search-input')).toHaveValue('');
  await expect(fileTile(page, 'photo.png')).toBeVisible();
  await page.getByTestId('search-input').fill('zzz-missing');
  await expect(page.getByTestId('empty-state')).toHaveAttribute('data-empty-kind', 'search');
  await expect(page.getByTestId('empty-state')).toContainText('Ничего не найдено');
  await page.getByRole('button', { name: 'Сбросить поиск' }).click();
  await expect(fileTile(page, 'photo.png')).toBeVisible();

  // Tabs: global sections and counters.
  await page.getByRole('tab', { name: /^Изображения/ }).click();
  await expect(fileTile(page, 'photo.png')).toBeVisible();
  await expect(fileTile(page, 'note.txt')).toHaveCount(0);
  await expect(page.getByTestId('breadcrumb')).toContainText('Изображения');
  await page.getByRole('tab', { name: /^Документы/ }).click();
  await expect(fileTile(page, 'report.pdf')).toBeVisible();
  await expect(fileTile(page, 'photo.png')).toHaveCount(0);
  await page.getByRole('tab', { name: /^Аудио и видео/ }).click();
  await expect(fileTile(page, 'voice.ogg')).toBeVisible();
  await page.getByRole('tab', { name: /^Архивы/ }).click();
  await expect(page.getByTestId('empty-state')).toHaveAttribute('data-empty-kind', 'section');
  await expect(page.getByTestId('empty-state')).toContainText('В разделе «Архивы» пока пусто');
  await page.getByRole('button', { name: 'Показать все файлы' }).click();
  await expect(fileTile(page, 'photo.png')).toBeVisible();
  await page.getByRole('tab', { name: /^Избранное/ }).click();
  await expect(page.getByTestId('empty-state')).toHaveAttribute('data-empty-kind', 'favorites');
  await page.getByRole('tab', { name: /^Все/ }).click();

  // Sorting via toolbar menu + direction toggle.
  await page.getByTestId('sort-btn').click();
  await expect(page.getByTestId('sort-menu')).toBeVisible();
  await page.getByTestId('sort-menu').getByRole('menuitem', { name: 'По имени' }).click();
  await expect(page.getByTestId('sort-btn')).toContainText('По имени');
  const dirButton = page.getByTestId('sort-dir');
  if ((await dirButton.getAttribute('aria-label')) === 'По убыванию') await dirButton.click();
  await expect(dirButton).toHaveAttribute('aria-label', 'По возрастанию');
  const ascNames = await page.locator('[data-tile="file"] b').allTextContents();
  expect(ascNames[0]).toBe('data.json');
  await dirButton.click();
  await expect(dirButton).toHaveAttribute('aria-label', 'По убыванию');
  await expect
    .poll(async () => (await page.locator('[data-tile="file"] b').allTextContents())[0])
    .toBe('voice.ogg');

  // Rename + move via the unified selection bar.
  await page.getByTestId('sort-btn').click();
  await page.getByTestId('sort-menu').getByRole('menuitem', { name: 'По изменению' }).click();
  await fileTile(page, 'note.txt').click();
  const bar = page.getByTestId('selection-bar');
  await expect(bar).toBeVisible();
  await expect(page.getByTestId('bulk-count')).toHaveText('1');
  await bar.getByRole('button', { name: 'Переименовать' }).click();
  await page.getByRole('dialog').getByTestId('modal-input').fill('renamed.txt');
  await page.getByRole('dialog').getByTestId('modal-confirm').click();
  await expectToast(page, 'Файл переименован');
  await expect(fileTile(page, 'renamed.txt')).toBeVisible();
  await fileTile(page, 'renamed.txt').click();
  await page.getByTestId('selection-bar').getByRole('button', { name: 'Переместить в…' }).click();
  const moveDialog = page.getByRole('dialog');
  await expect(moveDialog.locator('[role="listbox"]')).toBeVisible();
  await page.screenshot({ path: `${shotsDir}/14-move-dialog.png` });
  await moveDialog.locator('[data-move-target]', { hasText: 'Работа' }).click();
  await expectToast(page, 'Файл «renamed.txt» перемещён в «Работа»');
  await expect(fileTile(page, 'renamed.txt')).toHaveCount(0);
  await folderTile(page, 'Работа').dblclick();
  await expect(fileTile(page, 'renamed.txt')).toBeVisible();
  await page.locator('[data-crumb="root"]').click();

  // Folder favorite via context menu + folder in Favorites.
  await folderTile(page, 'Работа').click({ button: 'right' });
  const folderMenu = page.locator('[data-context-kind="folder"]');
  await expect(folderMenu).toBeVisible();
  await folderMenu.getByRole('menuitem', { name: 'В избранное' }).click();
  await expectToast(page, '«Работа» в избранном');
  await fileTile(page, 'photo.png').click({ button: 'right' });
  await page
    .locator('[data-context-kind="file"]')
    .getByRole('menuitem', { name: 'В избранное' })
    .click();
  await page.getByRole('tab', { name: /^Избранное/ }).click();
  await expect(folderTile(page, 'Работа')).toBeVisible();
  await expect(fileTile(page, 'photo.png')).toBeVisible();
  await expect(page.getByRole('tab', { name: /^Избранное/ })).toHaveAttribute('data-count', '2');
  await folderTile(page, 'Работа').click();
  await expect(page.getByTestId('selection-bar')).toContainText('Убрать из избранного');
  await page
    .getByTestId('selection-bar')
    .getByRole('button', { name: 'Убрать из избранного' })
    .click();
  await expectToast(page, '«Работа» убран из избранного');
  await expect(page.getByTestId('selection-bar')).toHaveCount(0);
  await page.getByRole('tab', { name: /^Все/ }).click();
  expect(health.consoleErrors).toEqual([]);
  expect(health.failedResponses).toEqual([]);
});
