import { expect, test } from '@playwright/test';
import { generateSync } from 'otplib';
import { Client } from 'pg';

const setupToken = process.env.SETUP_TOKEN ?? '';
const password = 'correct horse battery staple';
const newPassword = 'correct horse battery staple 2';

async function resetTotpStep(): Promise<void> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    await client.query('update users set last_totp_step = null');
  } finally {
    await client.end();
  }
}

test.skip(
  process.env.NEXTER_TEST_DB !== '1',
  'Set NEXTER_TEST_DB=1 and use a dedicated test database; this suite truncates auth tables.',
);

test.beforeAll(async () => {
  if (process.env.NEXTER_TEST_DB !== '1') {
    return;
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    await client.query(
      'truncate table audit_log, sessions, settings, rate_limits, users restart identity cascade',
    );
  } finally {
    await client.end();
  }
});

test('setup, TOTP, login and password change through the real UI', async ({ page }) => {
  const email = `playwright-${Date.now()}@example.com`;

  await page.goto('/setup');
  await page.getByRole('button', { name: 'Открыть форму' }).click();
  await expect(page.getByRole('heading', { name: 'Первый запуск' })).toBeVisible();

  await page.getByLabel('Setup token').fill(setupToken);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль (минимум 12 символов)').fill(password);
  await page.getByLabel('Повторите пароль').fill(password);
  await page.getByRole('button', { name: 'Создать владельца' }).click();

  await expect(page.getByRole('heading', { name: 'Сохраните recovery codes' })).toBeVisible();
  await page.getByRole('button', { name: 'Я сохранил коды — продолжить' }).click();

  await expect(page.getByRole('heading', { name: 'Включите 2FA' })).toBeVisible();
  const secret = (await page.locator('code').textContent())?.trim() ?? '';
  expect(secret.length).toBeGreaterThan(10);

  await page.getByLabel('Код из приложения').fill(generateSync({ secret }));
  await page.getByRole('button', { name: 'Включить 2FA' }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole('progressbar', { name: 'Выполнение задач на сегодня' }),
  ).toBeVisible();

  await page.goto('/setup-2fa');
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.getByRole('button', { name: 'Выйти' }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('button', { name: 'Открыть форму' }).click();

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Войти' }).click();

  await expect(page.getByRole('heading', { name: 'Двухфакторная проверка' })).toBeVisible();
  await resetTotpStep();
  await page.getByLabel('Код').fill(generateSync({ secret }));
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto('/settings/security');
  await expect(page.getByRole('heading', { name: 'Безопасность' })).toBeVisible();

  await page.getByLabel('Текущий пароль').fill(password);
  await page.getByLabel('Новый пароль (минимум 12 символов)').fill(newPassword);
  await page.getByRole('button', { name: 'Изменить пароль' }).click();
  await expect(page.getByText('Пароль изменён. Текущая сессия обновлена')).toBeVisible();

  await page.getByRole('button', { name: 'Выйти' }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('button', { name: 'Открыть форму' }).click();

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль').fill(newPassword);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('heading', { name: 'Двухфакторная проверка' })).toBeVisible();
  await resetTotpStep();
  await page.getByLabel('Код').fill(generateSync({ secret }));
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto('/settings/security');
  await page.getByRole('button', { name: 'Установить код' }).click();
  await page.getByLabel('Новый код блокировки').fill('123456');
  await page.getByLabel('Повторите код блокировки').fill('123456');
  await page.getByRole('button', { name: 'Сохранить и заблокировать' }).click();

  await expect(page.getByText('Приложение заблокировано')).toBeVisible();
  await expect(page.locator('.auth-page--lock .auth-panel')).toBeVisible();
  await expect(page.locator('.auth-page--lock .auth-orbit')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Разблокировать' })).toBeVisible();
  const lockScene = await page.locator('.auth-page--lock .auth-panel').evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundImage, backdrop: style.backdropFilter };
  });
  expect(lockScene.background).toContain('rgba(');
  expect(lockScene.backdrop).toContain('blur');
  await page.setViewportSize({ width: 390, height: 844 });
  const lockMobile = await page.locator('.auth-page--lock').evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      overflow: element.scrollWidth - element.clientWidth,
      left: rect.left,
      right: rect.right,
      viewport: window.innerWidth,
    };
  });
  expect(lockMobile.overflow).toBeLessThanOrEqual(0);
  expect(lockMobile.left).toBeGreaterThanOrEqual(0);
  expect(lockMobile.right).toBeLessThanOrEqual(lockMobile.viewport);
  await page.setViewportSize({ width: 1280, height: 720 });
  const lockLogo = page.locator('.auth-logo');
  const lockCanvas = lockLogo.locator('canvas');
  await expect(lockLogo).toHaveAttribute('aria-label', 'Nexter');
  await expect(lockCanvas).toBeVisible();
  const lockFrameA = await lockCanvas.evaluate((element) =>
    (element as HTMLCanvasElement).toDataURL(),
  );
  await page.waitForTimeout(350);
  const lockFrameB = await lockCanvas.evaluate((element) =>
    (element as HTMLCanvasElement).toDataURL(),
  );
  expect(lockFrameB).not.toBe(lockFrameA);
  await page.getByLabel('Код блокировки').fill('000000');
  await expect(page.getByRole('alert')).toContainText('Неверный код');

  await page.getByLabel('Код блокировки').fill('123456');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/settings/security');
  await page.getByRole('button', { name: 'Удалить код' }).click();
  const deletePinDialog = page.getByRole('dialog', { name: 'Удалить код блокировки?' });
  await expect(deletePinDialog).toBeVisible();
  await deletePinDialog.getByRole('button', { name: 'Удалить код' }).click();
  await expect(page.getByText('Код не установлен')).toBeVisible();
});
