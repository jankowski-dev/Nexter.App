import { expect, test } from '@playwright/test';
import { generateSync } from 'otplib';
import { Client } from 'pg';

const setupToken = process.env.SETUP_TOKEN ?? '';
const password = 'correct horse battery staple';

function dateInputValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

test.skip(process.env.NEXTER_TEST_DB !== '1', 'Test DB only');

test.beforeAll(async () => {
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

test('finance accounts, operations, transfers and overview through the UI', async ({ page }) => {
  const email = `playwright-finance-${Date.now()}@example.com`;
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

  const csrf =
    (await page.context().cookies()).find((cookie) => cookie.name === 'nexter_csrf')?.value ?? '';
  const post = async (url: string, data: Record<string, unknown>) => {
    const response = await page.request.post(url, {
      headers: { 'x-csrf-token': csrf },
      data,
    });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const patch = async (url: string, data: Record<string, unknown>) => {
    const response = await page.request.patch(url, {
      headers: { 'x-csrf-token': csrf },
      data,
    });
    expect(response.status()).toBe(200);
    return response.json();
  };
  const today = dateInputValue(new Date());

  const card = (await post('/api/v1/finance/accounts', {
    name: 'Карта',
    kind: 'card',
    currency: 'BYN',
    openingBalance: '100',
    openingDate: '2026-05-27',
    fxRate: '1',
  })) as { id: string };
  const cash = (await post('/api/v1/finance/accounts', {
    name: 'Наличные',
    kind: 'cash',
    currency: 'BYN',
    openingBalance: '0',
    openingDate: '2026-05-27',
    fxRate: '1',
  })) as { id: string };
  const incomeCategory = (await post('/api/v1/finance/categories', {
    name: 'Доход',
    kind: 'income',
  })) as { id: string };
  const expenseCategory = (await post('/api/v1/finance/categories', {
    name: 'Продукты',
    kind: 'expense',
  })) as { id: string };
  await patch('/api/v1/finance/rates/USD', { rate: '2.965' });

  await post('/api/v1/finance/transactions', {
    kind: 'income',
    occurredOn: today,
    accountId: card.id,
    categoryId: incomeCategory.id,
    amount: '1000',
    title: 'Зарплата',
  });
  await post('/api/v1/finance/transactions', {
    kind: 'expense',
    occurredOn: today,
    accountId: card.id,
    categoryId: expenseCategory.id,
    amount: '250',
    title: 'Продукты',
  });
  await post('/api/v1/finance/transfers', {
    kind: 'card_topup',
    occurredOn: today,
    fromAccountId: card.id,
    toAccountId: cash.id,
    fromAmount: '100',
    toAmount: '100',
  });

  await page.goto('/finance');
  await expect(page.getByRole('heading', { name: 'Обзор', exact: true })).toBeVisible();
  await expect(page.getByText('Чистый капитал')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Net worth')).toHaveCount(0);
  await expect(page.getByText('850,00 BYN').first()).toBeVisible();
  await expect(
    page.locator('[aria-label="Разделы финансов"]').getByRole('tab', { name: 'Обзор' }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('img', { name: /Доходы и расходы по месяцам/ })).toBeVisible();
  await expect(page.locator('.capital-card')).toContainText('850,00');
  await expect(page.locator('.donut-wrap')).toHaveCount(0);
  await expect(page.locator('.totals-strip')).toHaveCount(0);
  await expect(page.locator('.recent-card')).toHaveCount(0);

  // Capital accounts: a toggle in Settings excludes an account from capital.
  await page.goto('/settings/finance');
  const capitalSwitch = page.getByRole('switch', { name: 'Учитывать счёт Карта в капитале' });
  await expect(capitalSwitch).toBeVisible();
  await capitalSwitch.click();
  await expect(capitalSwitch).toHaveAttribute('aria-checked', 'false');
  await page.goto('/finance');
  await expect(page.locator('.capital-card')).toContainText('100,00');
  await page.goto('/settings/finance');
  await page.getByRole('switch', { name: 'Учитывать счёт Карта в капитале' }).click();
  await expect(
    page.getByRole('switch', { name: 'Учитывать счёт Карта в капитале' }),
  ).toHaveAttribute('aria-checked', 'true');
  await page.goto('/finance');
  await expect(page.locator('.capital-card')).toContainText('850,00');

  // Categories: create with a color swatch, then edit the same category.
  await page.locator('[aria-label="Разделы финансов"]').getByRole('tab', { name: 'Счета' }).click();
  await page.getByTestId('finance-categories-tab').click();
  await page.getByRole('button', { name: 'Новая категория' }).first().click();
  const categoryDialog = page.locator('.fin-category-modal');
  await expect(categoryDialog).toBeVisible();
  await categoryDialog.getByLabel('Название категории').fill('Проверка цвета');
  const swatches = categoryDialog.getByRole('button', { name: /^Цвет #/ });
  await expect(swatches.first()).toBeVisible();
  await swatches.nth(3).click();
  await categoryDialog.getByRole('button', { name: 'Создать категорию' }).click();
  await expect(page.locator('.fin-category-modal')).toHaveCount(0);
  await expect(page.getByText('Проверка цвета').first()).toBeVisible();

  await page.locator('.fa-cat-list-row').filter({ hasText: 'Проверка цвета' }).click();
  const editCategoryDialog = page.locator('.fin-category-modal');
  await expect(editCategoryDialog).toBeVisible();
  await editCategoryDialog.getByLabel('Название категории').fill('Проверка цвета 2');
  await editCategoryDialog
    .getByRole('button', { name: /^Цвет #/ })
    .nth(4)
    .click();
  await editCategoryDialog.getByRole('button', { name: 'Сохранить категорию' }).click();
  await expect(page.locator('.fin-category-modal')).toHaveCount(0);
  await expect(page.getByText('Проверка цвета 2').first()).toBeVisible();

  // Journal: filter, search, edit an income entry and cancel/restore an expense.
  await page
    .locator('[aria-label="Разделы финансов"]')
    .getByRole('tab', { name: 'Журнал' })
    .click();
  await expect(page).toHaveURL(/\/finance\/journal$/);
  await expect(page.getByRole('heading', { name: 'Журнал операций' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Новая операция' })).toBeVisible();
  await expect(page.locator('.summary-strip')).toHaveCount(0);
  await expect(page.locator('.info-line')).toHaveCount(0);
  await expect(page.getByTestId('finance-journal-tab-all')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByText('Зарплата').first()).toBeVisible();
  await expect(page.getByText('Продукты').first()).toBeVisible();

  await page.getByLabel('Поиск по журналу…').fill('Зарплата');
  await expect(page.locator('.journal-row').filter({ hasText: 'Зарплата' }).first()).toBeVisible();
  await expect(page.locator('.journal-row').filter({ hasText: 'Продукты' })).toHaveCount(0);
  await page.getByLabel('Поиск по журналу…').fill('');

  const incomeRow = page.locator('.journal-row').filter({ hasText: 'Зарплата' }).first();
  await incomeRow.hover();
  await incomeRow.getByRole('button', { name: 'Изменить' }).click();
  const editDialog = page.locator('.fin-operation-modal');
  await expect(editDialog).toBeVisible();
  await expect(editDialog.getByLabel('Сумма')).toHaveValue('1000');
  await editDialog.getByLabel('Комментарий').fill('Зарплата за месяц');
  await editDialog.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(page.locator('.fin-operation-modal')).toHaveCount(0);
  await expect(incomeRow).toContainText('Зарплата за месяц');

  const expenseRow = page.locator('.journal-row').filter({ hasText: 'Продукты' }).first();
  await expenseRow.hover();
  await expenseRow.getByRole('button', { name: 'Отменить' }).click();
  const cancelDialog = page.getByRole('dialog').filter({ hasText: 'Отменить операцию?' });
  await expect(cancelDialog).toBeVisible();
  await cancelDialog.getByRole('button', { name: 'Отменить операцию' }).click();
  await expect(cancelDialog).toHaveCount(0);
  await page.getByTestId('finance-journal-tab-cancelled').click();
  const cancelledRow = page.locator('.journal-row').filter({ hasText: 'Продукты' }).first();
  await cancelledRow.hover();
  await cancelledRow.getByRole('button', { name: 'Вернуть' }).click();
  await page.getByTestId('finance-journal-tab-all').click();
  await expect(page.locator('.journal-row').filter({ hasText: 'Продукты' }).first()).toBeVisible();

  // Accounts: create a USD account and a new credit.
  await page.locator('[aria-label="Разделы финансов"]').getByRole('tab', { name: 'Счета' }).click();
  await expect(page.getByRole('heading', { name: 'Счета', exact: true })).toBeVisible();
  await expect(page.locator('.accounts-summary')).toHaveCount(0);
  await expect(page.locator('.totals-strip')).toHaveCount(0);
  await expect(page.getByText('Карта', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Наличные').first()).toBeVisible();

  await page.getByRole('button', { name: 'Новый счёт' }).click();
  const accountDialog = page.locator('.fin-account-modal');
  await expect(accountDialog).toBeVisible();
  await accountDialog.getByLabel('Название счёта').fill('Доллары');
  await accountDialog.getByRole('button', { name: 'USD', exact: true }).click();
  await expect(accountDialog.getByLabel('Курс к BYN')).toHaveValue('2.965');
  await accountDialog.getByRole('button', { name: 'Добавить счёт' }).click();
  await expect(page.locator('.fin-account-modal')).toHaveCount(0);
  await expect(page.getByText('Доллары').first()).toBeVisible();

  await page.getByRole('button', { name: 'Получить кредит' }).first().click();
  const creditDialog = page.locator('.fin-credit-modal');
  await expect(creditDialog).toBeVisible();
  await creditDialog.getByLabel('Название кредита').fill('Кредит на авто');
  await creditDialog.getByLabel('Сумма кредита').fill('500');
  await creditDialog.getByLabel('Счёт зачисления').selectOption({ index: 1 });
  await creditDialog.getByRole('button', { name: 'Получить кредит' }).click();
  await expect(page.locator('.fin-credit-modal')).toHaveCount(0);
  await expect(page.getByText('Кредит на авто').first()).toBeVisible();

  // Statistics: default year preset, breakdown and week switch.
  await page
    .locator('[aria-label="Разделы финансов"]')
    .getByRole('tab', { name: 'Статистика' })
    .click();
  await expect(page.getByTestId('finance-stats-period-year')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByText('Структура', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Импорт' })).toHaveCount(0);
  await page.getByTestId('finance-stats-period-week').click();
  await expect(page.getByTestId('finance-stats-period-week')).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/finance/journal');
  const mobileJournalRow = page.locator('.journal-row').first();
  await expect(mobileJournalRow).toBeVisible();
  await expect(mobileJournalRow.locator('.account-cell')).toBeHidden();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  await page.goto('/finance/operations');
  await expect(page).toHaveURL(/\/finance\/journal$/);
  await page.goto('/finance/categories');
  await expect(page).toHaveURL(/\/finance\/accounts\?section=categories$/);
  await expect(page.getByTestId('finance-categories-tab')).toHaveAttribute('aria-selected', 'true');
  await page.goto('/finance/statistics?view=crypto');
  await expect(page).toHaveURL(/\/trading\/statistics$/);
});
