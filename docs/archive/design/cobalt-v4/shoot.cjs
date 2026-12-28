/* Screenshot + overflow/console verification for Nexter Cobalt prototypes.
   Usage: node Backups/design-preview/ui-v4/shoot.cjs
*/
const { chromium } = require('../../../../node_modules/.pnpm/playwright-core@1.64.1/node_modules/playwright-core');
const path = require('node:path');
const fs = require('node:fs');

const root = __dirname;
const shots = path.join(root, 'shots');
fs.mkdirSync(shots, { recursive: true });

const targets = [
  { id: 'ui-kit', file: path.join(root, 'ui-kit.html') },
  { id: 'ledger', file: path.join(root, 'ledger', 'index.html') },
  { id: 'statement', file: path.join(root, 'statement', 'index.html') },
];
const viewports = [
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

const url = (file) => 'file:///' + path.resolve(file).replace(/\\/g, '/');

async function measure(page) {
  return page.evaluate(() => {
    const html = document.documentElement;
    const body = document.body;
    const vw = window.innerWidth;
    const overflow = [];
    document.querySelectorAll('body *').forEach((el) => {
      if (el.closest('[hidden]') || el.closest('.m-ticker')) return;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && (r.right > vw + 0.5 || r.left < -0.5)) {
        const cls =
          typeof el.className === 'string' && el.className
            ? el.className.split(/\s+/).slice(0, 2).join('.')
            : el.tagName;
        if (overflow.length < 8)
          overflow.push({ tag: el.tagName, cls, left: Math.round(r.left), right: Math.round(r.right) });
      }
    });
    return {
      inner: [vw, window.innerHeight],
      scroll: [html.scrollWidth, html.scrollHeight],
      hOverflow: html.scrollWidth > vw + 1 || body.scrollWidth > vw + 1,
      overflow,
    };
  });
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  let failures = 0;
  for (const target of targets) {
    for (const vp of viewports) {
      const page = await browser.newPage({ viewport: vp, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' && !/ERR_|Failed to load|net::/.test(m.text())) {
          errors.push('console: ' + m.text());
        }
      });
      await page.goto(url(target.file), { waitUntil: 'load', timeout: 30000 });
      await page.waitForTimeout(350);
      const m = await measure(page);
      const bad = m.hOverflow || errors.length > 0 || m.overflow.length > 0;
      if (bad) failures += 1;
      console.log(
        `${bad ? 'FAIL' : 'ok  '} ${target.id}-${vp.width} errors=${errors.length} hOverflow=${m.hOverflow} scroll=${m.scroll.join('x')}${m.overflow.length ? ' ' + JSON.stringify(m.overflow) : ''}${errors.length ? ' ERR: ' + errors.join(' | ') : ''}`,
      );
      await page.screenshot({
        path: path.join(shots, `${target.id}-${vp.width}.png`),
        fullPage: target.id !== 'ledger',
      });
      if (target.id === 'ledger') {
        await page.screenshot({
          path: path.join(shots, `${target.id}-${vp.width}-full.png`),
          fullPage: true,
        });
      }
      await page.close();
    }
  }

  // Interaction smoke for both variant pages: filter + expand.
  for (const id of ['ledger', 'statement']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(url(path.join(root, id, 'index.html')), { waitUntil: 'load' });
    await page.waitForTimeout(200);
    await page.click('[data-filter="loss"]');
    await page.waitForTimeout(100);
    const lossRows = await page.locator('tr.position-row:not([hidden])').count();
    const metaLoss = await page.locator('#positions-meta').innerText();
    await page.click('[data-filter="all"]');
    await page.waitForTimeout(100);
    await page.click('[data-expand="BTC"]');
    await page.waitForTimeout(100);
    let ordersOk;
    if (id === 'ledger') {
      const toolbarVisible = await page.locator('.orders-toolbar[data-for="BTC"]').isVisible();
      const orderRows = await page.locator('.order-row[data-for="BTC"]:visible').count();
      await page.locator('.order-row[data-for="BTC"] .order-check').first().click();
      const sellBtn = page.locator('.orders-toolbar[data-for="BTC"] [data-sell-selected]');
      const sellText = (await sellBtn.innerText()).trim();
      const sellEnabled = await sellBtn.isEnabled();
      ordersOk = toolbarVisible && orderRows === 2 && sellText.includes('1') && sellEnabled;
      // Context panel follows selection: market-only SOL and held ETH.
      await page.click('.m-market-row[aria-label="Открыть токен SOL"]');
      await page.waitForTimeout(80);
      const statusOut = (await page.locator('#d-status').innerText()).trim();
      const sellHidden = await page.locator('#d-sell').isHidden();
      const emptyOrders = await page.locator('#d-orders .d-empty').count();
      await page.locator('tr.position-row', { hasText: 'ETH' }).click();
      await page.waitForTimeout(80);
      const statusHeld = (await page.locator('#d-status').innerText()).trim();
      const ethOrders = await page.locator('#d-orders .d-order').count();
      ordersOk =
        ordersOk &&
        statusOut === 'вне портфеля' &&
        sellHidden &&
        emptyOrders === 1 &&
        statusHeld === 'в портфеле' &&
        ethOrders === 1;
    } else {
      ordersOk = await page.locator('.orders-row[data-orders="BTC"]').isVisible();
    }
    console.log(
      `${lossRows === 1 && metaLoss.includes('1 позиция') && ordersOk ? 'ok  ' : 'FAIL'} ${id}-interactions lossRows=${lossRows} meta="${metaLoss}" ordersOk=${ordersOk}`,
    );
    if (!(lossRows === 1 && metaLoss.includes('1 позиция') && ordersOk)) failures += 1;
    await page.close();
  }

  await browser.close();
  if (failures > 0) {
    console.error(`FAILURES: ${failures}`);
    process.exit(1);
  }
  console.log('All prototype checks passed.');
})();
