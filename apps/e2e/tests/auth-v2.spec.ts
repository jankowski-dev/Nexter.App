import { expect, test } from '@playwright/test';
import { generateSync } from 'otplib';
import {
  enableSignalLab,
  fillCode,
  readRecoveryCodes,
  resetAuthTables,
  resetTotpStep,
  setupToken,
  testPassword,
} from './auth-v2-helpers';

test.skip(
  process.env.NEXTER_TEST_DB !== '1',
  'Set NEXTER_TEST_DB=1 and use a dedicated test database; this suite truncates auth tables.',
);

test.beforeEach(async () => {
  await resetAuthTables();
});

test('Signal Lab Auth V2 Feather: setup, 2FA, login, reset, recovery through the real API', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const email = `playwright-auth-v2-${Date.now()}@example.com`;
  const newPassword = 'correct horse battery staple 2';
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  await enableSignalLab(page);

  // 1. Setup — Feather shell and form validation.
  await page.goto('/setup');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.locator('.sl-auth')).toBeVisible();
  await expect(page.locator('.fa-auth')).toHaveCount(0);
  await expect(page.locator('.auth-scene')).toHaveCount(0);
  await expect(page.locator('.sl-auth-meta')).toHaveText('Первый запуск');
  await expect(page.locator('.sl-auth-top')).toContainText('Nexter');
  await expect(page.locator('.sl-auth-logo')).toHaveAttribute('aria-label', 'Nexter');
  await expect(page.getByRole('heading', { name: 'Создание кабинета' })).toBeVisible();

  await page.getByLabel('Токен настройки', { exact: true }).fill(setupToken);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Пароль (минимум 12 символов)', { exact: true }).fill(testPassword);
  await page.getByLabel('Повторите пароль', { exact: true }).fill(`${testPassword}-mismatch`);
  await expect(page.getByText('Сила пароля: надёжный')).toBeVisible();
  await page.getByRole('button', { name: 'Создать владельца' }).click();
  await expect(page.getByRole('alert')).toHaveText('Пароли не совпадают');
  await page.getByLabel('Повторите пароль', { exact: true }).fill(testPassword);
  await page.getByRole('button', { name: 'Создать владельца' }).click();

  // 2. Recovery codes.
  await expect(page.getByRole('heading', { name: 'Сохраните коды восстановления' })).toBeVisible();
  const recoveryCodes = await readRecoveryCodes(page);
  expect(recoveryCodes.length).toBeGreaterThanOrEqual(2);
  await page.getByRole('button', { name: 'Я сохранил коды — продолжить' }).click();

  // 3. Setup 2FA with a real TOTP.
  await expect(page).toHaveURL(/\/setup-2fa$/);
  await expect(page.locator('.sl-auth-meta')).toHaveText('Два фактора');
  await expect(page.getByRole('heading', { name: 'Включите 2FA' })).toBeVisible();
  await expect(page.locator('.sl-auth-qr img[alt="QR-код для TOTP"]')).toBeVisible();
  const secret = (await page.locator('.sl-auth-secret').textContent())?.trim() ?? '';
  expect(secret.length).toBeGreaterThan(10);
  await fillCode(page, generateSync({ secret }));
  await page.getByRole('button', { name: 'Включить 2FA' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('.signal-app')).toBeVisible();

  // Already-enabled TOTP on /setup-2fa redirects back to the dashboard
  // (409 CONFLICT with details.reason = TOTP_ALREADY_ENABLED).
  await page.goto('/setup-2fa');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('.signal-app')).toBeVisible();

  // 4. Logout → Feather login.
  await page.getByRole('button', { name: 'Выйти' }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.locator('.sl-auth-meta')).toHaveText('Шаг 1 из 2');
  await expect(page.getByRole('heading', { name: 'Вход в Nexter' })).toBeVisible();
  await expect(page.getByText('Введите данные владельца, чтобы продолжить.')).toBeVisible();
  await expect(page.getByText('Личный кабинет')).toHaveCount(0);
  await expect(page.getByText('Только для владельца кабинета')).toHaveCount(0);

  const emailInput = page.getByLabel('Email', { exact: true });
  const passwordInput = page.getByLabel('Пароль', { exact: true });
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByText('Введите email', { exact: true })).toBeVisible();
  await expect(page.getByText('Введите пароль', { exact: true })).toBeVisible();
  await expect(emailInput).toHaveAttribute('aria-invalid', 'true');
  await expect(passwordInput).toHaveAttribute('aria-invalid', 'true');

  await passwordInput.fill('secret-value');
  await emailInput.fill('owner@');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByText('Проверьте формат email', { exact: true })).toBeVisible();

  // Show/hide password toggle.
  const showEye = page.getByRole('button', { name: 'Показать пароль' });
  await expect(showEye).toHaveAttribute('aria-pressed', 'false');
  await showEye.click();
  const hideEye = page.getByRole('button', { name: 'Скрыть пароль' });
  await expect(hideEye).toHaveAttribute('aria-pressed', 'true');
  await expect(passwordInput).toHaveAttribute('type', 'text');
  await hideEye.click();
  await expect(page.getByRole('button', { name: 'Показать пароль' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(passwordInput).toHaveAttribute('type', 'password');

  // Wrong credentials → server error and both fields red.
  await emailInput.fill(email);
  await passwordInput.fill('wrong-password-123');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('alert')).toHaveText('Неверный email или пароль.');
  await expect(emailInput).toHaveAttribute('aria-invalid', 'true');
  await expect(passwordInput).toHaveAttribute('aria-invalid', 'true');

  // 5. Forgot password → reset password with a recovery code.
  await page.getByRole('link', { name: 'Забыли пароль?' }).click();
  await expect(page).toHaveURL(/\/reset-password$/);
  await expect(page.locator('.sl-auth-meta')).toHaveText('Сброс пароля');
  await expect(page.getByRole('heading', { name: 'Новый пароль' })).toBeVisible();

  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Код восстановления', { exact: true }).fill(recoveryCodes[0]!);
  await page.getByLabel('Новый пароль (минимум 12 символов)', { exact: true }).fill(newPassword);
  await page.getByLabel('Повторите пароль', { exact: true }).fill(`${newPassword}-mismatch`);
  await page.getByRole('button', { name: 'Сохранить пароль' }).click();
  await expect(page.getByRole('alert')).toHaveText('Пароли не совпадают');
  await page.getByLabel('Повторите пароль', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: 'Сохранить пароль' }).click();

  await expect(page.getByRole('heading', { name: 'Пароль обновлён' })).toBeVisible();
  const newCodes = await readRecoveryCodes(page);
  expect(newCodes.length).toBeGreaterThanOrEqual(2);
  await page.getByRole('link', { name: 'Войти', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);

  // 6. Login with the new password → 2FA screen.
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page).toHaveURL(/\/2fa$/);
  await expect(page.locator('.sl-auth-meta')).toHaveText('Шаг 2 из 2');
  await expect(page.getByText('Шаг 1 из 2')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Подтвердите вход' })).toBeVisible();
  await expect(page.locator('.sl-auth-foot')).toHaveText('Код обновляется каждые 30 секунд');

  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await expect(page.getByRole('alert')).toHaveText('Введите все шесть цифр');
  await expect(page.getByLabel('Цифра 1 из 6')).toHaveAttribute('aria-invalid', 'true');

  await fillCode(page, '000000');
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await expect(page.getByRole('alert')).toContainText('Неверный код');
  for (let index = 1; index <= 6; index += 1) {
    await expect(page.getByLabel(`Цифра ${index} из 6`)).toHaveValue('');
  }

  await resetTotpStep();
  await fillCode(page, generateSync({ secret }));
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // 7. Logout → password login → pending 2FA → recovery with a new recovery code.
  await page.getByRole('button', { name: 'Выйти' }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page).toHaveURL(/\/2fa$/);
  await page.getByRole('link', { name: 'Резервный код' }).click();
  await expect(page).toHaveURL(/\/recovery$/);
  await expect(page.locator('.sl-auth-meta')).toHaveText('Восстановление доступа');
  await expect(page.getByRole('heading', { name: 'Резервный код' })).toBeVisible();
  await page.getByLabel('Резервный код', { exact: true }).fill(newCodes[0]!);
  await page.getByRole('button', { name: 'Восстановить доступ' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('.signal-app')).toBeVisible();

  expect(pageErrors).toEqual([]);
});
