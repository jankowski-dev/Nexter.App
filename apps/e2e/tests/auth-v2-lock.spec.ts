import { expect, test } from '@playwright/test';
import { expandAll, resetTables, setupOwner } from './settings-v3-helpers';

test.skip(
  process.env.NEXTER_TEST_DB !== '1',
  'Set NEXTER_TEST_DB=1 and use a dedicated test database; this suite truncates auth tables.',
);

test.beforeEach(async () => {
  await resetTables();
});

async function openSignalLabSecurity(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/settings/security?nexter-design=signal-lab');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.locator('.sl-v3-page')).toBeVisible();
  await expandAll(page);
}

async function createPinThroughSetup(page: import('@playwright/test').Page, pin: string) {
  await page.getByRole('button', { name: 'Установить код' }).click();
  await expect(page.locator('.sl-auth--lock')).toBeVisible();
  await page.getByLabel('Новый код блокировки', { exact: true }).fill(pin);
  await page.getByLabel('Повторите код блокировки', { exact: true }).fill(pin);
  await page.getByRole('button', { name: 'Сохранить и заблокировать' }).click();
}

test('Signal Lab app-lock: Feather PIN setup, keypad unlock, auto-submit and logout reset', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));

  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSignalLabSecurity(page);

  await page.getByRole('button', { name: 'Установить код' }).click();
  const overlay = page.locator('.sl-auth--lock');
  await expect(overlay).toBeVisible();
  await expect(overlay).toHaveAttribute('role', 'dialog');
  await expect(overlay).toHaveAttribute('aria-modal', 'true');
  await expect(overlay).toHaveAttribute('aria-label', 'Блокировка Nexter');
  await expect(overlay.locator('.sl-auth-meta')).toHaveText('Блокировка');
  await expect(overlay.getByRole('heading', { name: 'Код блокировки' })).toBeVisible();
  await expect(overlay.locator('.sl-auth-logo canvas')).toBeVisible();
  const newPinInput = overlay.getByLabel('Новый код блокировки');
  const cancelSetup = overlay.getByRole('button', { name: 'Отмена' });
  await expect(newPinInput).toBeVisible();
  await expect(overlay.getByLabel('Повторите код блокировки')).toBeVisible();

  // Setup overlay traps Tab and restores focus to the trigger on cancel.
  await cancelSetup.focus();
  await page.keyboard.press('Tab');
  await expect(newPinInput).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(cancelSetup).toBeFocused();
  await cancelSetup.click();
  await expect(page.locator('.sl-auth--lock')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Установить код' })).toBeFocused();

  await page.getByRole('button', { name: 'Установить код' }).click();
  await page.getByLabel('Новый код блокировки', { exact: true }).fill('12345');
  await page.getByLabel('Повторите код блокировки', { exact: true }).fill('12345');
  await page.getByRole('button', { name: 'Сохранить и заблокировать' }).click();
  await expect(page.getByRole('alert')).toHaveText('Код должен состоять из 6 цифр.');

  await page.getByLabel('Новый код блокировки', { exact: true }).fill('123456');
  await page.getByLabel('Повторите код блокировки', { exact: true }).fill('654321');
  await page.getByRole('button', { name: 'Сохранить и заблокировать' }).click();
  await expect(page.getByRole('alert')).toHaveText('Коды не совпадают.');

  await page.getByLabel('Новый код блокировки', { exact: true }).fill('246810');
  await page.getByLabel('Повторите код блокировки', { exact: true }).fill('246810');
  await page.getByRole('button', { name: 'Сохранить и заблокировать' }).click();

  // Immediate unlock overlay after saving the PIN.
  await expect(page.locator('.sl-auth--lock')).toBeVisible();
  await expect(page.locator('.sl-auth--lock .sl-auth-meta')).toHaveText('Заблокировано');
  await expect(page.locator('.auth-page--lock')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'С возвращением' })).toBeVisible();
  await expect(page.getByText('Nexter · заблокировано')).toBeVisible();
  await expect(page.getByText('Код хранится только на этом устройстве')).toHaveCount(0);
  await expect(page.locator('.sl-auth--lock .sl-auth-logo canvas')).toBeVisible();

  const pinInput = page.getByLabel('Код блокировки', { exact: true });
  const resetLink = page.getByRole('button', { name: 'Забыли код? Сбросить и выйти' });
  await expect(pinInput).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(resetLink).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(pinInput).toBeFocused();

  const keypad = page.getByRole('group', { name: 'Цифровая клавиатура' });
  await expect(keypad).toBeVisible();
  await keypad.getByRole('button', { name: '2', exact: true }).click();
  await keypad.getByRole('button', { name: '4', exact: true }).click();
  await keypad.getByRole('button', { name: '6', exact: true }).click();
  await expect(page.locator('.sl-auth-pin-dot.is-filled')).toHaveCount(3);
  await keypad.getByRole('button', { name: 'Удалить цифру' }).click();
  await expect(page.locator('.sl-auth-pin-dot.is-filled')).toHaveCount(2);
  await keypad.getByRole('button', { name: 'Удалить цифру' }).click();
  await keypad.getByRole('button', { name: 'Удалить цифру' }).click();
  await expect(page.locator('.sl-auth-pin-dot.is-filled')).toHaveCount(0);

  // Automatic submit on the sixth digit and error recovery.
  await page.getByLabel('Код блокировки', { exact: true }).fill('000000');
  await expect(page.getByRole('alert')).toHaveText('Неверный код. Осталось попыток: 4.');
  await expect(page.locator('.sl-auth-pin-dot.is-filled')).toHaveCount(0);

  // Physical keyboard (focus restored to the PIN input) → success view → unlock.
  await page.keyboard.type('246810');
  await page.locator('.sl-auth-success').waitFor({ state: 'visible' });
  const successFocus = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    return {
      tag: active?.tagName ?? '',
      inDialog: Boolean(active?.closest('.sl-auth--lock')),
      inSuccess: Boolean(active?.closest('.sl-auth-success')),
    };
  });
  expect(successFocus.tag).not.toBe('BODY');
  expect(successFocus.inDialog).toBe(true);
  expect(successFocus.inSuccess).toBe(true);
  await expect(page.getByText('Разблокировано')).toBeVisible();
  await expect(page.locator('.sl-auth--lock .sl-auth-meta')).toHaveText('Готово');
  await expect(page.getByText('Сейчас откроем рабочее пространство.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.sl-v3-page')).toBeVisible();
  const restoredFocus = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    return {
      isBody: active === document.body || active === null,
      inMain: Boolean(active?.closest('#main')),
    };
  });
  expect(restoredFocus.isBody).toBe(false);
  expect(restoredFocus.inMain).toBe(true);

  // Lock again via Shift+L, cancel and confirm the inline reset.
  await page.mouse.click(10, 10);
  await page.keyboard.press('Shift+L');
  await expect(page.locator('.sl-auth--lock')).toBeVisible();

  await resetLink.click();
  const confirm = page.getByRole('group', { name: 'Подтверждение выхода' });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByRole('button', { name: 'Отмена' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Отмена' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(resetLink).toBeFocused();

  await resetLink.click();
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Сбросить и выйти' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.sl-auth')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Вход в Nexter' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('nexter-lock-pin-v1'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('nexter-app-locked-v1'))).toBeNull();
  expect(pageErrors).toEqual([]);
});

test('Signal Lab app-lock: five wrong attempts trigger the cooldown lockout', async ({ page }) => {
  test.setTimeout(180_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSignalLabSecurity(page);
  await createPinThroughSetup(page, '135790');
  await expect(page.locator('.sl-auth--lock')).toBeVisible();

  const pin = page.getByLabel('Код блокировки', { exact: true });
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    await pin.fill('000000');
    await expect(page.getByRole('alert')).toHaveText(
      `Неверный код. Осталось попыток: ${5 - attempt}.`,
    );
    await expect(page.locator('.sl-auth-pin-dot.is-filled')).toHaveCount(0);
  }

  await pin.fill('000000');
  await expect(page.getByRole('alert')).toHaveText('Слишком много попыток. Подождите 30 секунд.');
  await expect(page.locator('.sl-auth-status')).toHaveText(/Подождите (30|29) с/);
  await expect(pin).toBeDisabled();
  await expect(
    page.getByRole('group', { name: 'Цифровая клавиатура' }).getByRole('button', {
      name: '1',
      exact: true,
    }),
  ).toBeDisabled();
});

test('Signal keeps the legacy lock overlay when Signal Lab is not selected', async ({ page }) => {
  test.setTimeout(180_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/security');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal');

  await page.getByRole('button', { name: 'Установить код' }).click();
  await expect(page.locator('.auth-page--lock')).toBeVisible();
  await expect(page.locator('.sl-auth--lock')).toHaveCount(0);

  await page.getByLabel('Новый код блокировки', { exact: true }).fill('123456');
  await page.getByLabel('Повторите код блокировки', { exact: true }).fill('123456');
  await page.getByRole('button', { name: 'Сохранить и заблокировать' }).click();

  await expect(page.getByText('Приложение заблокировано')).toBeVisible();
  await expect(page.locator('.auth-page--lock .auth-orbit')).toBeVisible();
  await expect(page.locator('.sl-auth')).toHaveCount(0);

  await page.getByLabel('Код блокировки', { exact: true }).fill('123456');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
