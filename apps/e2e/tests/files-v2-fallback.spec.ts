import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { openSignalLabFiles, resetTables, setupOwner, shotsDir } from './files-v2-helpers';

test.skip(
  process.env.NEXTER_TEST_DB !== '1',
  'Set NEXTER_TEST_DB=1 and use a dedicated test database; this suite truncates auth tables.',
);

test.beforeEach(async () => {
  await resetTables();
  mkdirSync(shotsDir, { recursive: true });
});

async function switchDesignLive(
  page: import('@playwright/test').Page,
  id: 'signal' | 'signal-lab',
) {
  await page.evaluate((nextId) => {
    localStorage.setItem('nexter-design', nextId);
    window.dispatchEvent(
      new CustomEvent('nexter-ui-preference', { detail: { key: 'nexter-design' } }),
    );
  }, id);
}

test('Signal keeps the legacy Files UI and Signal Lab overrides /files without reload', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await setupOwner(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  const html = page.locator('html');

  await page.goto('/files?nexter-design=signal');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(page.getByRole('heading', { name: 'Файлы', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Новый файл' }).first()).toBeVisible();
  await expect(page.getByTestId('files-v2')).toHaveCount(0);
  await expect(page.getByTestId('header-stats')).toHaveCount(0);
  await page.screenshot({ path: `${shotsDir}/12-signal-fallback-1920.png` });

  // Upload through the legacy Signal flow remains functional.
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Новый файл' }).first().click();
  const chooser = await chooserPromise;
  await chooser.setFiles({
    name: 'legacy.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('legacy'),
  });
  await expect(page.getByText('legacy.txt')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-file-card]')).toHaveCount(1);

  // Live switch to Signal Lab keeps the same route and renders Concept B.
  await switchDesignLive(page, 'signal-lab');
  await expect(html).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.getByTestId('files-v2')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Файлы' })).toBeVisible();
  await expect(page.getByTestId('header-stats')).toContainText('1');
  await expect(page.locator('[data-tile="file"] b[title="legacy.txt"]')).toBeVisible();
  await expect(page.locator('[data-file-card]')).toHaveCount(0);

  // Live switch back to Signal restores the legacy UI without reload.
  await switchDesignLive(page, 'signal');
  await expect(html).toHaveAttribute('data-design', 'signal');
  await expect(page.getByTestId('files-v2')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Новый файл' }).first()).toBeVisible();
  await expect(page.locator('[data-file-card]')).toHaveCount(1);

  // Escape hatch still forces Signal Lab and persists it.
  await page.goto('/files?nexter-design=signal-lab');
  await expect(html).toHaveAttribute('data-design', 'signal-lab');
  await expect(page.getByTestId('files-v2')).toBeVisible();
  await page.goto('/files');
  await expect(html).toHaveAttribute('data-design', 'signal-lab');
  await openSignalLabFiles(page);
  await expect(page.getByTestId('files-v2')).toBeVisible();
});
