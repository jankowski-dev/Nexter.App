import { expect, test, type Page } from '@playwright/test';
import { generateSync } from 'otplib';
import { Client } from 'pg';

async function chooseWorkspaceFilter(page: Page, label: string): Promise<void> {
  await page.getByRole('button', { name: /^Фильтр:/ }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${label}`) }).click();
}

async function chooseWorkspaceSort(page: Page, label: string): Promise<void> {
  await page.getByRole('button', { name: /^Сортировка:/ }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${label}`) }).click();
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

  const nav = page.getByRole('navigation', { name: 'Основная навигация' });
  await nav.getByRole('link', { name: 'Workspace' }).click();
  await page.getByRole('tab', { name: 'Секреты', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Секреты', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // ── Encrypted vault: setup → create → persist encrypted → unlock → delete ──
  await page.getByLabel('Мастер-пароль').fill(masterPassword);
  await page.getByLabel('Повторите пароль').fill(masterPassword);
  await page.getByRole('button', { name: 'Создать хранилище' }).click();
  await expect(page.getByRole('button', { name: 'Новая запись' }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Новая запись' }).first().click();
  const vaultDialog = page.locator('.ws-vault-drawer');
  await expect(vaultDialog).toBeVisible();
  await vaultDialog.getByLabel('Название').click();
  await vaultDialog.getByLabel('Название').pressSequentially('Test Login', { delay: 20 });
  await expect(vaultDialog.getByLabel('Название')).toHaveValue('Test Login');
  await vaultDialog.getByLabel('Логин').fill('user@example.com');
  await vaultDialog.getByRole('button', { name: /Сгенерировать/ }).click();
  await expect(vaultDialog.getByLabel('Пароль', { exact: true })).not.toHaveValue('');
  await vaultDialog.getByLabel('Пароль', { exact: true }).fill('s3cret-password');
  await vaultDialog.getByLabel('Ссылка').fill('https://example.com');
  await vaultDialog.getByLabel('Заметки').fill('Тестовая запись vault');
  await page.keyboard.press('Escape');
  await expect(page.locator('.ws-vault-drawer')).toHaveCount(0);

  await expect(page.getByText('Test Login').first()).toBeVisible();
  await expect(page.getByText('user@example.com').first()).toBeVisible();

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
  await expect(page.getByText('Test Login').first()).toBeVisible();

  await page.getByRole('button', { name: 'Открыть запись Test Login' }).click();
  const editDialog = page.locator('.ws-vault-drawer');
  await expect(editDialog.getByLabel('Пароль', { exact: true })).toHaveValue('s3cret-password');
  await editDialog.getByRole('button', { name: 'Удалить запись' }).click();
  const confirmVaultDelete = page.getByRole('alertdialog', { name: 'Удалить запись?' });
  await expect(confirmVaultDelete).toBeVisible();
  await confirmVaultDelete.getByRole('button', { name: 'Удалить' }).click();
  await expect(page.locator('.ws-vault-drawer')).toHaveCount(0);
  await expect(page.getByText('Test Login')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Показать архивные записи' })).toHaveCount(0);

  // ── Tasks: calendar creation, attachment, completion, list drag/delete ──
  await page.getByRole('tab', { name: 'Задачи', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Задачи', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Плитка' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: /^Фильтр: Открытые/ })).toBeVisible();

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate(),
  ).padStart(2, '0')}`;

  await page.getByRole('button', { name: 'Новая задача' }).first().click();
  const taskDialog = page.getByRole('dialog');
  await taskDialog.getByLabel('Название задачи').fill('Проверить BASED');
  await expect(taskDialog.getByLabel('Название задачи')).toHaveAttribute('autocomplete', 'off');
  await expect(taskDialog.getByText('Приоритет')).toHaveCount(0);
  await taskDialog.getByLabel('Описание').fill('Пересмотреть тезис');
  await taskDialog.getByRole('button', { name: /^Срок:/ }).click();
  await taskDialog.getByRole('button', { name: todayKey }).click();
  await taskDialog.locator('input[type="file"]').setInputFiles({
    name: 'dot.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP4z8DwH4QZYAwAR8oH+WdZbrcAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await expect(taskDialog.getByAltText('dot.jpg').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const todayCell = page.locator(`[data-date="${todayKey}"]`);
  const createdChip = todayCell.locator('[data-task-id]').filter({ hasText: 'Проверить BASED' });
  await expect(createdChip).toBeVisible();
  await createdChip
    .getByRole('button', { name: /Проверить BASED/ })
    .first()
    .click();
  const completedTaskDrawer = page.getByRole('dialog');
  await expect(completedTaskDrawer.getByText('Пересмотреть тезис')).toBeVisible();
  await expect(completedTaskDrawer.getByAltText('dot.jpg').first()).toBeVisible();
  const saveImageButton = completedTaskDrawer
    .getByRole('button', { name: /^Сохранить в Файлы/ })
    .first();
  if (await saveImageButton.isEnabled()) await saveImageButton.click();
  await expect(
    completedTaskDrawer.getByRole('button', { name: /^Сохранено/ }).first(),
  ).toBeDisabled();
  await completedTaskDrawer.getByRole('button', { name: 'Завершить задачу' }).first().click();
  await expect(
    completedTaskDrawer.getByRole('button', { name: 'Вернуть задачу в работу' }).first(),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    todayCell.locator('[data-task-id]').filter({ hasText: 'Проверить BASED' }),
  ).toHaveCount(0);
  await chooseWorkspaceFilter(page, 'Выполненные');
  const doneChip = todayCell.locator('[data-task-id]').filter({ hasText: 'Проверить BASED' });
  await expect(doneChip).toHaveAttribute('data-task-status', 'done');

  await page.getByRole('button', { name: 'Список' }).click();
  await chooseWorkspaceFilter(page, 'Открытые');
  await page.getByRole('button', { name: 'Новая задача' }).first().click();
  const listTaskDialog = page.getByRole('dialog');
  await listTaskDialog.getByLabel('Название задачи').fill('Задача для списка');
  await listTaskDialog.getByLabel('Описание').fill('Скрытое описание');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Задача для списка').first()).toBeVisible();
  await expect(page.getByText('Скрытое описание')).toHaveCount(0);
  await expect(page.getByText('тег1, тег2')).toHaveCount(0);

  await page.getByRole('button', { name: 'Открыть задачу Задача для списка' }).click();
  const taskView = page.getByRole('dialog');
  await expect(taskView.getByLabel('Название задачи')).toHaveValue('Задача для списка');
  await expect(taskView.getByLabel('Описание')).toHaveValue('Скрытое описание');
  await expect(taskView.getByRole('combobox', { name: 'Повтор' })).toHaveCount(0);
  await taskView.getByRole('button', { name: /^Срок:/ }).click();
  await expect(taskView.getByRole('button', { name: todayKey, exact: true })).toBeVisible();
  await taskView.getByRole('button', { name: /^Срок:/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const listRow = page.locator('[data-task-id]').filter({ hasText: 'Задача для списка' }).first();
  await listRow.getByRole('button', { name: 'Завершить задачу' }).first().click();
  await expect(page.getByText('Задача для списка')).toHaveCount(0);
  await chooseWorkspaceFilter(page, 'Выполненные');
  await expect(page.getByText('Задача для списка').first()).toBeVisible();

  const doneRow = page.locator('[data-task-id]').filter({ hasText: 'Задача для списка' }).first();
  await doneRow.getByRole('button', { name: 'Удалить задачу' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Удалить задачу?' })).toBeVisible();
  await page.getByRole('button', { name: 'Отменить удаление задачи' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await doneRow.getByRole('button', { name: 'Удалить задачу' }).click();
  await page.getByRole('button', { name: 'Подтвердить удаление задачи' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByText('Задача для списка')).toHaveCount(0);

  const monthValue = String(today.getMonth() + 1).padStart(2, '0');
  const firstDate = `${today.getFullYear()}-${monthValue}-10`;
  const secondDate = `${today.getFullYear()}-${monthValue}-11`;

  await page.getByRole('button', { name: 'Плитка' }).click();
  await chooseWorkspaceFilter(page, 'Все задачи');
  await page.getByRole('button', { name: 'Новая задача' }).first().click();
  const calendarDialog = page.getByRole('dialog');
  await calendarDialog.getByLabel('Название задачи').fill('Календарная задача');
  await calendarDialog.getByRole('button', { name: /^Срок:/ }).click();
  await calendarDialog.getByRole('button', { name: firstDate, exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const firstCell = page.locator(`[data-date="${firstDate}"]`);
  const secondCell = page.locator(`[data-date="${secondDate}"]`);
  const chip = firstCell.locator('[data-task-id]').filter({ hasText: 'Календарная задача' });
  await expect(chip).toBeVisible();
  await chip.dragTo(secondCell);
  await expect(
    secondCell.locator('[data-task-id]').filter({ hasText: 'Календарная задача' }),
  ).toBeVisible();

  const movedChip = secondCell.locator('[data-task-id]').filter({ hasText: 'Календарная задача' });
  await movedChip.getByRole('button', { name: 'Завершить задачу' }).first().click();
  await expect(movedChip).toHaveAttribute('data-task-status', 'done');
  await movedChip
    .getByRole('button', { name: /Календарная задача/ })
    .first()
    .click();
  const movedDrawer = page.getByRole('dialog');
  await expect(
    movedDrawer.getByRole('button', { name: 'Вернуть задачу в работу' }).first(),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // ── Notes: gallery/list, editor, attachments, filters, delete ──
  await page.getByRole('tab', { name: 'Заметки', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Заметки', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('button', { name: 'Новая заметка' }).first().click();
  const noteDrawer = page.getByRole('dialog');
  await noteDrawer.getByLabel('Заголовок заметки').click();
  await expect(noteDrawer.getByRole('button', { name: 'жирный' })).toHaveCount(0);
  await expect(
    noteDrawer.getByRole('button', { name: 'Улучшить текст с помощью ИИ' }).first(),
  ).toBeVisible();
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
  await noteDrawer
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: 'note.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 test'),
    });
  await expect(noteDrawer.getByText('note.pdf').first()).toBeVisible();
  const noteSaveButton = noteDrawer.getByRole('button', { name: /^Сохранить в Файлы/ }).first();
  if (await noteSaveButton.isEnabled()) await noteSaveButton.click();
  await expect(
    noteDrawer.getByRole('button', { name: 'Сохранено в Файлы' }).first(),
  ).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: 'Открыть заметку Идея по портфелю' }).click();
  const noteView = page.getByRole('dialog');
  await expect(noteView.getByLabel('Заголовок заметки')).toHaveValue('Идея по портфелю');
  await expect(noteView.locator('.ws-note-read')).toContainText(
    'Проверить корреляцию BASED и LINK',
  );
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await chooseWorkspaceFilter(page, 'С файлами');
  await expect(page.getByText('Идея по портфелю').first()).toBeVisible();
  await chooseWorkspaceFilter(page, 'С аудио');
  await expect(page.getByText('Идея по портфелю')).toHaveCount(0);
  await chooseWorkspaceFilter(page, 'Все');
  await page.getByLabel('Поиск по рабочему пространству').fill('корреляцию');
  await expect(page.getByText('Идея по портфелю').first()).toBeVisible();
  await chooseWorkspaceSort(page, 'По созданию');
  await expect(page.getByText('Идея по портфелю').first()).toBeVisible();
  await chooseWorkspaceSort(page, 'По изменению');

  await page.getByRole('button', { name: 'Открыть заметку Идея по портфелю' }).click();
  const deleteDrawer = page.getByRole('dialog');
  await deleteDrawer.getByRole('button', { name: 'Удалить заметку' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Удалить заметку?' })).toBeVisible();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Отмена' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await deleteDrawer.getByRole('button', { name: 'Удалить заметку' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Удалить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Идея по портфелю')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Архивные' })).toHaveCount(0);
  await page.getByLabel('Поиск по рабочему пространству').fill('');

  await page.getByRole('button', { name: 'Новая заметка' }).first().click();
  const longNote = page.getByRole('dialog');
  await longNote.getByLabel('Заголовок заметки').fill('Длинная заметка');
  const longText = longNote.getByLabel('Текст заметки');
  await longText.fill(Array.from({ length: 120 }, (_, index) => `Строка ${index + 1}`).join('\n'));
  await expect(longText).toHaveValue(/Строка 120/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Длинная заметка').first()).toBeVisible();

  const longCard = page.locator('.ws-note-card').filter({ hasText: 'Длинная заметка' }).first();
  await longCard.getByRole('button', { name: 'Удалить заметку' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Удалить заметку?' })).toBeVisible();
  await page.getByRole('button', { name: 'Отменить удаление' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await longCard.getByRole('button', { name: 'Удалить заметку' }).click();
  await page.getByRole('button', { name: 'Подтвердить удаление' }).click();
  await expect(page.getByText('Длинная заметка')).toHaveCount(0);

  await page.getByRole('tab', { name: 'Файлы', exact: true }).click();
  await expect(page.getByText('note.pdf').first()).toBeVisible();
  await expect(page.getByText('dot.jpg').first()).toBeVisible();
  await expect(page.getByText('Из заметки').first()).toBeVisible();
  await expect(page.getByText('Из задачи').first()).toBeVisible();
});
