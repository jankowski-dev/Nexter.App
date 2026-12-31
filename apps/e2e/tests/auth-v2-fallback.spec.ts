import { expect, test } from '@playwright/test';

async function canvasPixelCount(
  locator: import('@playwright/test').Locator,
): Promise<{ nonEmpty: number; width: number; height: number }> {
  return locator.evaluate((element) => {
    const canvas = element as HTMLCanvasElement;
    const context = canvas.getContext('2d');
    if (!context) return { nonEmpty: 0, width: canvas.width, height: canvas.height };
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let nonEmpty = 0;
    for (let index = 3; index < data.length; index += 4) {
      if (data[index]! > 0) nonEmpty += 1;
    }
    return { nonEmpty, width: canvas.width, height: canvas.height };
  });
}

async function canvasFrame(locator: import('@playwright/test').Locator): Promise<string> {
  return locator.evaluate((element) => (element as HTMLCanvasElement).toDataURL());
}

test('Signal keeps its split auth with a live logo while Signal Lab renders Feather', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');

  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal');
  await expect(page.locator('.fa-auth')).toBeVisible();
  await expect(page.locator('.fa-auth-brand')).toBeVisible();
  await expect(page.locator('.sl-auth')).toHaveCount(0);
  const signalCanvas = page.locator('.auth-logo canvas');
  await expect(signalCanvas).toBeVisible();
  await page.waitForTimeout(250);
  const signalFrameA = await canvasFrame(signalCanvas);
  await page.waitForTimeout(400);
  const signalFrameB = await canvasFrame(signalCanvas);
  expect(signalFrameB).not.toBe(signalFrameA);

  await page.goto('/login?nexter-design=signal-lab');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.locator('.sl-auth')).toBeVisible();
  await expect(page.locator('.fa-auth')).toHaveCount(0);
  await expect(page.locator('.sl-auth-meta')).toHaveText('Шаг 1 из 2');
  await expect(page.getByRole('heading', { name: 'Вход в Nexter' })).toBeVisible();
  await expect(page.getByText('Введите данные владельца, чтобы продолжить.')).toBeVisible();
  await expect(page.getByText('Личный кабинет')).toHaveCount(0);
  await expect(page.getByText('Только для владельца кабинета')).toHaveCount(0);

  const cardBox = await page.locator('.sl-auth-card').boundingBox();
  const emailBox = await page.getByLabel('Email', { exact: true }).boundingBox();
  const passwordBox = await page.getByLabel('Пароль', { exact: true }).boundingBox();
  const submitBox = await page.getByRole('button', { name: 'Войти' }).boundingBox();
  expect(Math.round(cardBox!.width)).toBe(400);
  expect(Math.round(emailBox!.width)).toBe(400);
  expect(Math.round(emailBox!.height)).toBe(62);
  expect(Math.round(passwordBox!.height)).toBe(62);
  expect(Math.round(submitBox!.height)).toBe(62);

  const logo = page.locator('.sl-auth-logo');
  const logoBox = await logo.boundingBox();
  expect(Math.round(logoBox!.width)).toBe(24);
  expect(Math.round(logoBox!.height)).toBe(24);
  expect(logoBox!.x).toBeLessThan(100);
  expect(logoBox!.y).toBeLessThan(80);
  await expect(logo).toHaveAttribute('aria-label', 'Nexter');
  const logoCanvas = logo.locator('canvas');
  await expect(logoCanvas).toBeVisible();
  await page.waitForTimeout(250);
  const pixelInfo = await canvasPixelCount(logoCanvas);
  expect(pixelInfo.width).toBeGreaterThanOrEqual(24);
  expect(pixelInfo.nonEmpty).toBeGreaterThan(40);
  const frameA = await canvasFrame(logoCanvas);
  await page.waitForTimeout(400);
  const frameB = await canvasFrame(logoCanvas);
  expect(frameB).not.toBe(frameA);

  const surface = await page.evaluate(() => {
    const auth = document.querySelector('.sl-auth') as HTMLElement;
    const title = document.querySelector('.sl-auth-title') as HTMLElement;
    const backgroundImages: string[] = [];
    for (const element of [auth, ...Array.from(auth.querySelectorAll('*'))]) {
      const style = getComputedStyle(element);
      if (style.backgroundImage !== 'none') {
        backgroundImages.push(`${element.tagName}.${element.className}`);
      }
    }
    return {
      background: getComputedStyle(auth).backgroundColor,
      color: getComputedStyle(auth).color,
      titleColor: getComputedStyle(title).color,
      titleFont: getComputedStyle(title).fontFamily,
      bodyFont: getComputedStyle(auth).fontFamily,
      backgroundImages,
    };
  });
  expect(surface.background).toBe('rgb(255, 255, 255)');
  expect(surface.color).toBe('rgb(10, 10, 10)');
  expect(surface.titleColor).toBe('rgb(10, 10, 10)');
  expect(surface.titleFont).toContain('Inter Tight');
  expect(surface.bodyFont).toContain('Inter');
  expect(surface.backgroundImages).toEqual([]);
});

test('Signal Lab login: validation, server error and soft blue focus ring', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('**/api/v1/auth/login', async (route) => {
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid credentials',
          requestId: 'req-auth-v2-1',
        },
      }),
    });
  });
  await page.goto('/login?nexter-design=signal-lab');
  const email = page.getByLabel('Email', { exact: true });
  const password = page.getByLabel('Пароль', { exact: true });

  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByText('Введите email', { exact: true })).toBeVisible();
  await expect(page.getByText('Введите пароль', { exact: true })).toBeVisible();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveAttribute('aria-describedby', 'sl-login-email-error');

  await email.fill('owner@example.com');
  await expect(email).toHaveAttribute('aria-invalid', 'false');
  await email.focus();
  // Wait for the 180ms invalid→valid and focus transitions to settle before
  // sampling computed styles, otherwise border/box-shadow can be mid-transition.
  await expect(email).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
  await expect(email).toHaveCSS('box-shadow', /rgba?\(31, 79, 255/);
  const blueFocus = await email.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      boxShadow: style.boxShadow,
      outlineStyle: style.outlineStyle,
      borderColor: style.borderTopColor,
    };
  });
  expect(blueFocus.boxShadow).toMatch(/rgba?\(31, 79, 255/);
  expect(blueFocus.outlineStyle).toBe('none');
  expect(blueFocus.borderColor).toBe('rgba(0, 0, 0, 0)');

  await page.getByRole('button', { name: 'Показать пароль' }).focus();
  await page.keyboard.press('Tab');
  const submit = page.getByRole('button', { name: 'Войти' });
  await expect(submit).toBeFocused();
  const submitFocus = await submit.evaluate((element) => {
    const style = getComputedStyle(element);
    return { boxShadow: style.boxShadow, outlineStyle: style.outlineStyle };
  });
  expect(submitFocus.boxShadow).toMatch(/rgba?\(31, 79, 255/);
  expect(submitFocus.outlineStyle).toBe('none');

  await password.fill('wrong-password-123');
  await submit.click();
  await expect(page.getByRole('alert')).toHaveText('Неверный email или пароль.');
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toHaveCSS('border-top-color', 'rgb(180, 35, 24)');

  await email.focus();
  const errorFocus = await email.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      boxShadow: style.boxShadow,
      outlineStyle: style.outlineStyle,
      borderColor: style.borderTopColor,
    };
  });
  expect(errorFocus.boxShadow).toMatch(/rgba?\(180, 35, 24/);
  expect(errorFocus.outlineStyle).toBe('none');
  expect(errorFocus.borderColor).toBe('rgb(180, 35, 24)');
});

test('Signal Lab 2FA: step meta, empty validation and pasted six-digit code', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/2fa?nexter-design=signal-lab');
  await expect(page.locator('.sl-auth-meta')).toHaveText('Шаг 2 из 2');
  await expect(page.getByText('Шаг 1 из 2')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Подтвердите вход' })).toBeVisible();
  await expect(page.locator('.sl-auth-foot')).toHaveText('Код обновляется каждые 30 секунд');

  for (let index = 1; index <= 6; index += 1) {
    await expect(page.getByLabel(`Цифра ${index} из 6`)).toBeVisible();
  }
  const cellBox = await page.getByLabel('Цифра 1 из 6').boundingBox();
  expect(Math.round(cellBox!.height)).toBe(62);

  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await expect(page.getByRole('alert')).toHaveText('Введите все шесть цифр');
  await expect(page.getByLabel('Цифра 1 из 6')).toHaveAttribute('aria-invalid', 'true');

  await page.evaluate(() => {
    const input = document.querySelector('input[aria-label="Цифра 1 из 6"]') as HTMLInputElement;
    const data = new DataTransfer();
    data.setData('text/plain', '123456');
    input.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  for (let index = 1; index <= 6; index += 1) {
    await expect(page.getByLabel(`Цифра ${index} из 6`)).toHaveValue(String(index));
  }
  await expect(page.getByLabel('Цифра 1 из 6')).toHaveAttribute('aria-invalid', 'false');
});

test('Signal Lab 2FA success keeps focus inside the success block', async ({ page }) => {
  await page.route('**/api/v1/auth/2fa/verify', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        user: {
          id: '00000000-0000-4000-8000-000000000001',
          email: 'owner@example.com',
          role: 'owner',
          totpEnabled: true,
        },
      }),
    });
  });
  await page.goto('/2fa?nexter-design=signal-lab');
  await page.getByLabel('Цифра 1 из 6').click();
  await page.keyboard.type('123456');
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await page.locator('.sl-auth-code.is-success').waitFor({ state: 'visible' });
  const focus = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    return {
      tag: active?.tagName ?? '',
      text: active?.textContent?.trim() ?? '',
      inAuth: Boolean(active?.closest('.sl-auth')),
    };
  });
  expect(focus.tag).not.toBe('BODY');
  expect(focus.tag).toBe('H1');
  expect(focus.text).toBe('Подтвердите вход');
  expect(focus.inAuth).toBe(true);
  await expect(page.locator('.sl-auth-code.is-success')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test('Signal Lab: reduced motion logo is static and dark theme stays white', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('nexter-theme', 'signal-dark'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login?nexter-design=signal-lab');

  await expect(page.locator('.sl-auth')).toBeVisible();
  await expect(page.locator('.fa-auth')).toHaveCount(0);
  const canvas = page.locator('.sl-auth-logo canvas');
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(250);
  const pixelInfo = await canvasPixelCount(canvas);
  expect(pixelInfo.nonEmpty).toBeGreaterThan(40);
  const frameA = await canvasFrame(canvas);
  await page.waitForTimeout(450);
  const frameB = await canvasFrame(canvas);
  expect(frameB).toBe(frameA);

  const surface = await page.evaluate(() => {
    const auth = document.querySelector('.sl-auth') as HTMLElement;
    const title = document.querySelector('.sl-auth-title') as HTMLElement;
    const email = document.querySelector('#sl-login-email') as HTMLElement;
    const password = document.querySelector('#sl-login-password') as HTMLElement;
    return {
      theme: document.documentElement.dataset.theme,
      background: getComputedStyle(auth).backgroundColor,
      titleColor: getComputedStyle(title).color,
      emailBackground: getComputedStyle(email).backgroundColor,
      passwordBackground: getComputedStyle(password).backgroundColor,
      passwordColor: getComputedStyle(password).color,
    };
  });
  expect(surface.theme).toBe('dark');
  expect(surface.background).toBe('rgb(255, 255, 255)');
  expect(surface.titleColor).toBe('rgb(10, 10, 10)');
  expect(surface.emailBackground).toBe('rgb(255, 255, 255)');
  expect(surface.passwordBackground).toBe('rgb(245, 245, 246)');
  expect(surface.passwordColor).toBe('rgb(10, 10, 10)');
});

test('Signal Lab login fits 390px and switching the design restores the Signal fallback', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login?nexter-design=signal-lab');
  await expect(page.locator('.sl-auth')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(0);
  const cardBox = await page.locator('.sl-auth-card').boundingBox();
  expect(cardBox!.width).toBeLessThanOrEqual(400);

  await page.evaluate(() => {
    localStorage.setItem('nexter-design', 'signal');
    window.dispatchEvent(
      new CustomEvent('nexter-ui-preference', { detail: { key: 'nexter-design' } }),
    );
  });
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal');
  await expect(page.locator('.fa-auth')).toBeVisible();
  await expect(page.locator('.sl-auth')).toHaveCount(0);

  await page.goto('/login?nexter-design=signal-lab');
  await expect(page.locator('.sl-auth')).toBeVisible();
  await page.goto('/login?nexter-design=signal');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'signal');
  await expect(page.locator('.fa-auth')).toBeVisible();
  await expect(page.locator('.sl-auth')).toHaveCount(0);
});
