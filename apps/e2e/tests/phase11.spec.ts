import { expect, test, type Page } from '@playwright/test';
import { generateSync } from 'otplib';
import { Client } from 'pg';

async function chooseWorkspaceFilter(page: Page, label: string): Promise<void> {
  await page.getByRole('tab', { name: new RegExp(`^${label}`) }).click();
}

async function chooseWorkspaceSort(page: Page, label: string): Promise<void> {
  await page.getByRole('button', { name: /^Сортировка:/ }).click();
  await page.getByRole('menuitemradio', { name: label, exact: true }).click();
}
const setupToken = process.env.SETUP_TOKEN ?? '';
const password = 'correct horse battery staple';
const masterPassword = 'vault master password 123';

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

test('encrypted vault, tasks and notes through the UI', async ({ page }) => {
  const email = `playwright-phase11-${Date.now()}@example.com`;
  const habitStartedOn = new Date().toISOString().slice(0, 10);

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

  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  const habitDialog = page.getByRole('dialog');
  await habitDialog.getByLabel('Название').fill('Без сахара');
  await habitDialog.getByRole('button', { name: /^Дата начала воздержания/ }).click();
  await habitDialog.getByRole('button', { name: habitStartedOn }).click();
  await habitDialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Без сахара')).toBeVisible();
  await page.getByRole('button', { name: 'Удалить привычку Без сахара' }).click();
  await expect.poll(() => page.evaluate('document.body.style.overflow')).toBe('hidden');
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(page.getByText('Без сахара')).toHaveCount(0);
  await expect.poll(() => page.evaluate('document.body.style.overflow')).toBe('');
  await page.getByRole('button', { name: 'Архив', exact: true }).click();
  await expect(page.getByText('Без сахара')).toBeVisible();
  await page.getByRole('button', { name: 'Вернуть' }).click();
  await page.getByRole('button', { name: 'Активные', exact: true }).click();
  await expect(page.getByText('Без сахара')).toBeVisible();

  const nav = page.getByRole('navigation', { name: 'Основная навигация' });

  await nav.getByRole('link', { name: 'Workspace' }).click();
  await page.getByRole('tab', { name: 'Секреты' }).click();
  await expect(page.getByRole('tab', { name: 'Секреты' })).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Мастер-пароль').fill(masterPassword);
  await page.getByLabel('Повторите пароль').fill(masterPassword);
  await page.getByRole('button', { name: 'Создать хранилище' }).click();
  await expect(page.getByRole('button', { name: 'Новая запись' }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Новая запись' }).first().click();
  const vaultDialog = page.getByRole('dialog');
  await vaultDialog.getByLabel('Название').click();
  await vaultDialog.getByLabel('Название').pressSequentially('Test Login', { delay: 20 });
  await expect(vaultDialog.getByLabel('Название')).toHaveValue('Test Login');
  await vaultDialog.getByLabel('Логин').fill('user@example.com');
  await vaultDialog.getByRole('button', { name: 'Сгенерировать' }).click();
  await expect(vaultDialog.getByLabel('Пароль', { exact: true })).not.toHaveValue('');
  await vaultDialog.getByLabel('Пароль', { exact: true }).fill('s3cret-password');
  await vaultDialog.getByLabel('Ссылка').fill('https://example.com');
  await vaultDialog.getByLabel('Заметки').fill('Тестовая запись vault');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await expect(page.getByText('Test Login')).toBeVisible();
  await expect(page.getByText('user@example.com')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Изменить' })).toHaveCount(0);

  const vaultResponse = await page.request.get('/api/v1/vault');
  expect(vaultResponse.status()).toBe(200);
  const vaultBody = await vaultResponse.text();
  expect(vaultBody).not.toContain('Test Login');
  expect(vaultBody).not.toContain('s3cret-password');
  expect(vaultBody).not.toContain('Тестовая запись vault');

  await page.reload();
  await expect(page.getByLabel('Мастер-пароль')).toBeVisible();
  await page.getByLabel('Мастер-пароль').fill('wrong master password');
  await page.getByRole('button', { name: 'Разблокировать' }).click();
  await expect(page.getByText('Неверный мастер-пароль.')).toBeVisible();

  await page.getByLabel('Мастер-пароль').fill(masterPassword);
  await page.getByRole('button', { name: 'Разблокировать' }).click();
  await expect(page.getByText('Test Login')).toBeVisible();
  await expect(page.getByText('user@example.com')).toBeVisible();

  await page.getByText('Test Login').click();
  const editDialog = page.getByRole('dialog');
  await expect(editDialog.getByLabel('Пароль', { exact: true })).toHaveValue('s3cret-password');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByText('Test Login').click();
  const deleteVaultDialog = page.getByRole('dialog', { name: 'Изменить запись' });
  await deleteVaultDialog.getByRole('button', { name: 'Удалить запись' }).click();
  const confirmVaultDelete = page.getByRole('dialog', { name: 'Удалить запись?' });
  await expect(confirmVaultDelete).toBeVisible();
  await confirmVaultDelete.getByRole('button', { name: 'Удалить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Test Login')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Показать архивные записи' })).toHaveCount(0);

  await nav.getByRole('link', { name: 'Workspace' }).click();
  await expect(page.getByRole('tab', { name: 'Задачи', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Плитка' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('tab', { name: /^Открытые/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate(),
  ).padStart(2, '0')}`;

  await page.getByRole('button', { name: 'Новая задача' }).first().click();
  const taskDialog = page.getByRole('dialog');
  await taskDialog.getByLabel('Название').fill('Проверить BASED');
  await expect(taskDialog.getByLabel('Название')).toHaveAttribute('autocomplete', 'off');
  await expect(taskDialog.getByLabel('Название')).toHaveCSS('border-bottom-width', '0px');
  await expect(taskDialog.getByLabel('Название')).toHaveCSS('font-size', '24px');
  await expect(taskDialog.getByText('Приоритет')).toHaveCount(0);
  await expect(taskDialog.getByText('Прикреплённых файлов нет')).toBeVisible();
  await expect(taskDialog.getByRole('button', { name: 'Готово' })).toHaveCount(0);
  await taskDialog.getByLabel('Описание').fill('Пересмотреть тезис');
  await taskDialog.getByLabel('Срок').click();
  await taskDialog.getByRole('button', { name: todayKey }).click();
  await taskDialog.locator('input[type="file"]').setInputFiles({
    name: 'dot.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP4z8DwH4QZYAwAR8oH+WdZbrcAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await expect(taskDialog.getByAltText('dot.jpg')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const todayCell = page.locator(`[data-date="${todayKey}"]`);
  await expect(todayCell.getByRole('button', { name: /Проверить BASED/ })).toBeVisible();
  await todayCell.getByRole('button', { name: /Проверить BASED/ }).click();
  const completedTaskDrawer = page.getByRole('dialog');
  await expect(completedTaskDrawer.getByText('Пересмотреть тезис')).toBeVisible();
  await expect(completedTaskDrawer.getByAltText('dot.jpg')).toBeVisible();
  await completedTaskDrawer.getByRole('button', { name: 'Сохранить в Файлы' }).click();
  await expect(completedTaskDrawer.getByRole('button', { name: 'Сохранено' })).toBeDisabled();
  await completedTaskDrawer.getByRole('button', { name: 'Завершить задачу' }).click();
  await expect(
    completedTaskDrawer.getByRole('button', { name: 'Вернуть задачу в работу' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const completedChip = todayCell.locator('[data-task-id]').filter({ hasText: 'Проверить BASED' });
  await expect(completedChip.getByRole('button', { name: /Проверить BASED/ })).toBeVisible();
  await expect(completedChip).toHaveAttribute('data-task-status', 'done');
  await expect(completedChip).toHaveCSS('background-color', 'rgb(236, 253, 245)');

  await page.getByRole('button', { name: 'Список' }).click();
  await chooseWorkspaceFilter(page, 'Открытые');
  await page.getByRole('button', { name: 'Новая задача' }).first().click();
  const listTaskDialog = page.getByRole('dialog');
  await listTaskDialog.getByLabel('Название').fill('Задача для списка');
  await listTaskDialog.getByLabel('Описание').fill('Скрытое описание');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Задача для списка')).toBeVisible();
  await expect(page.getByText('Скрытое описание')).toHaveCount(0);
  await expect(page.getByText('тег1, тег2')).toHaveCount(0);

  await page.getByRole('button', { name: 'Открыть задачу Задача для списка' }).click();
  const taskView = page.getByRole('dialog');
  await expect(taskView.getByLabel('Название')).toHaveValue('Задача для списка');
  await expect(taskView.getByLabel('Описание')).toHaveValue('Скрытое описание');
  await expect(taskView.getByRole('combobox', { name: 'Повтор' })).toHaveCount(0);
  await taskView.getByLabel('Срок').click();
  await expect(taskView.getByRole('button', { name: todayKey })).toBeVisible();
  await taskView.getByLabel('Срок').click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Завершить задачу' }).click();
  await expect(page.getByText('Задача для списка')).toHaveCount(0);
  await chooseWorkspaceFilter(page, 'Выполненные');
  await expect(page.getByText('Задача для списка')).toBeVisible();

  const listTaskRow = page.locator('[data-task-id]').filter({ hasText: 'Задача для списка' });
  await listTaskRow.getByRole('button', { name: 'Удалить задачу' }).click();
  await expect(page.getByRole('heading', { name: 'Удалить задачу?' })).toBeVisible();
  await page.getByRole('button', { name: 'Отменить удаление задачи' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await listTaskRow.getByRole('button', { name: 'Удалить задачу' }).click();
  await page.getByRole('button', { name: 'Подтвердить удаление задачи' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Задача для списка')).toHaveCount(0);

  const monthValue = String(today.getMonth() + 1).padStart(2, '0');
  const firstDate = `${today.getFullYear()}-${monthValue}-10`;
  const secondDate = `${today.getFullYear()}-${monthValue}-11`;

  await page.getByRole('button', { name: 'Плитка' }).click();
  await chooseWorkspaceFilter(page, 'Все задачи');
  await page.getByRole('button', { name: 'Новая задача' }).first().click();
  const calendarDialog = page.getByRole('dialog');
  await calendarDialog.getByLabel('Название').fill('Календарная задача');
  await calendarDialog.getByLabel('Срок').click();
  await calendarDialog.getByRole('button', { name: firstDate }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const firstCell = page.locator(`[data-date="${firstDate}"]`);
  const secondCell = page.locator(`[data-date="${secondDate}"]`);
  const chip = firstCell.locator('[data-task-id]');
  await expect(chip.getByRole('button', { name: /Календарная задача/ })).toBeVisible();
  await chip.dragTo(secondCell);

  await expect(secondCell.getByRole('button', { name: /Календарная задача/ })).toBeVisible();
  await expect(firstCell.getByRole('button', { name: /Календарная задача/ })).toHaveCount(0);

  const movedChip = secondCell.locator('[data-task-id]');
  await movedChip.getByRole('button', { name: 'Завершить задачу' }).click();
  await expect(movedChip).toHaveAttribute('data-task-status', 'done');

  await secondCell.getByRole('button', { name: /Календарная задача/ }).click();
  const movedDrawer = page.getByRole('dialog');
  await expect(movedDrawer.getByRole('button', { name: 'Вернуть задачу в работу' })).toBeVisible();
  await expect(movedDrawer.getByText('↻ Повтор')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Список' }).click();
  await chooseWorkspaceFilter(page, 'Открытые');
  await expect(page.getByText('↻ Повтор')).toHaveCount(0);

  await nav.getByRole('link', { name: 'Workspace' }).click();
  await page.getByRole('tab', { name: 'Секреты' }).click();
  await expect(page.getByLabel('Мастер-пароль')).toBeVisible();

  await nav.getByRole('link', { name: 'Workspace' }).click();
  await page.getByRole('tab', { name: 'Заметки', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Заметки', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Список' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Плитка' }).click();
  await expect(page.getByRole('button', { name: 'Плитка' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Список' }).click();
  await page.getByRole('button', { name: 'Новая заметка' }).first().click();
  const noteDrawer = page.getByRole('dialog');
  await noteDrawer.getByLabel('Заголовок заметки').click();
  await expect(noteDrawer.getByRole('button', { name: 'Готово' })).toHaveCount(0);
  await expect(noteDrawer.getByRole('button', { name: 'жирный' })).toHaveCount(0);
  await expect(
    noteDrawer.getByRole('button', { name: 'Улучшить текст с помощью ИИ' }),
  ).toBeVisible();
  await expect(noteDrawer.getByLabel('Заголовок заметки')).toHaveCSS('border-top-width', '0px');
  await expect(noteDrawer.getByRole('img', { name: /Подсказка:/ }).first()).toBeVisible();
  await noteDrawer
    .getByLabel('Заголовок заметки')
    .pressSequentially('Идея по портфелю', { delay: 20 });
  await expect(noteDrawer.getByLabel('Заголовок заметки')).toHaveValue('Идея по портфелю');
  await noteDrawer.getByLabel('Текст заметки').click();
  await noteDrawer
    .getByLabel('Текст заметки')
    .pressSequentially('Проверить корреляцию BASED и LINK', { delay: 20 });
  await expect(noteDrawer.getByLabel('Текст заметки')).toHaveValue(
    'Проверить корреляцию BASED и LINK',
  );
  await noteDrawer.locator('input[type="file"]').setInputFiles({
    name: 'note.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 test'),
  });
  await expect(noteDrawer.getByText('note.pdf')).toBeVisible();
  await noteDrawer.getByRole('button', { name: 'Сохранить в Файлы' }).click();
  await expect(noteDrawer.getByRole('button', { name: 'Сохранено' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByText('Идея по портфелю').first().click();
  const noteView = page.getByRole('dialog');
  await expect(noteView.getByLabel('Заголовок заметки')).toHaveValue('Идея по портфелю');
  await expect(noteView.getByLabel('Текст заметки')).toHaveValue(
    'Проверить корреляцию BASED и LINK',
  );
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await chooseWorkspaceFilter(page, 'С файлами');
  await expect(page.getByText('Идея по портфелю')).toBeVisible();
  await chooseWorkspaceFilter(page, 'С аудио');
  await expect(page.getByText('Идея по портфелю')).toHaveCount(0);
  await chooseWorkspaceFilter(page, 'Все заметки');

  await page.getByLabel('Поиск по рабочему пространству').fill('корреляцию');
  await expect(page.getByText('Идея по портфелю')).toBeVisible();
  await chooseWorkspaceSort(page, 'По созданию');
  await expect(page.getByText('Идея по портфелю')).toBeVisible();
  await chooseWorkspaceSort(page, 'По изменению');

  await page.getByText('Идея по портфелю').first().click();
  const deleteDrawer = page.getByRole('dialog');
  await deleteDrawer.getByRole('button', { name: 'Удалить заметку', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Удалить заметку?' })).toBeVisible();
  await page.getByRole('button', { name: 'Отменить удаление' }).click();
  await expect(page.getByRole('heading', { name: 'Удалить заметку?' })).toHaveCount(0);
  await deleteDrawer.getByRole('button', { name: 'Удалить заметку', exact: true }).click();
  await page.getByRole('button', { name: 'Подтвердить удаление' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Идея по портфелю')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Архивные' })).toHaveCount(0);

  await page.getByLabel('Поиск по рабочему пространству').fill('');

  await page.getByRole('button', { name: 'Новая заметка' }).first().click();
  const longNote = page.getByRole('dialog');
  await longNote.getByLabel('Заголовок заметки').fill('Длинная заметка');
  await longNote
    .getByLabel('Текст заметки')
    .fill(Array.from({ length: 120 }, (_, index) => `Строка ${index + 1}`).join('\n'));
  const longText = longNote.getByLabel('Текст заметки');
  await longText.evaluate((element) => {
    element.scrollTop = 0;
  });
  await longText.hover();
  await page.mouse.wheel(0, 220);
  await page.waitForTimeout(250);
  const snap = await longText.evaluate((element) => {
    const lineHeight = Number.parseFloat(window.getComputedStyle(element).lineHeight);
    return { scrollTop: element.scrollTop, lineHeight };
  });
  expect(snap.scrollTop).toBeGreaterThan(0);
  expect(
    Math.abs(snap.scrollTop / snap.lineHeight - Math.round(snap.scrollTop / snap.lineHeight)),
  ).toBeLessThan(0.05);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Удалить заметку' }).first().click();
  await expect(page.getByRole('heading', { name: 'Удалить заметку?' })).toBeVisible();
  await expect(page.getByLabel('Заголовок заметки')).toHaveCount(0);
  await page.getByRole('button', { name: 'Отменить удаление' }).click();
  await expect(page.getByRole('heading', { name: 'Удалить заметку?' })).toHaveCount(0);

  await page.getByRole('tab', { name: 'Файлы' }).click();
  await expect(page.getByText('note.pdf')).toBeVisible();
  await expect(page.getByText('dot.jpg')).toBeVisible();
  await expect(page.getByText('Из заметки')).toBeVisible();
  await expect(page.getByText('Из задачи')).toBeVisible();
});
