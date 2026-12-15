/* Compare every rendered home locale against the unchanged full translation
   catalog. All requests are intercepted; no real service or account is used. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const design = path.resolve(process.env.WIP_DESIGN_ROOT || path.join(__dirname, '../dist'));
const origin = 'https://weldinspectpro.com';
const types = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.vtt': 'text/vtt' };
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined, args: ['--no-sandbox'] });
  try {
    async function snapshots(routePath, full, viewport) {
      const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
      await context.addCookies([{ name: 'wip_privacy_choice', value: 'v1.reject', domain: 'weldinspectpro.com', path: '/', secure: true, sameSite: 'Lax' }]);
      const page = await context.newPage();
      const errors = [];
      let catalog = false;
      page.on('pageerror', err => errors.push(err.message));
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
        let file = path.join(design, decodeURIComponent(url.pathname));
        if (url.pathname.endsWith('/')) file = path.join(file, 'index.html');
        if (/\/home-catalog\.[a-f0-9]+\.js$/.test(url.pathname)) { catalog = true; if (full) file = path.join(design, 'assets/i18n/catalog.js'); }
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ contentType: types[path.extname(file)] || 'application/octet-stream', path: file });
      });
      try {
        await page.goto(origin + routePath, { waitUntil: 'load' });
        await page.waitForFunction(() => !!window.WIPLanguage);
        assert.ok(catalog, 'built homepage loads the compact catalog');
        const result = [];
        const capture = () => page.evaluate(() => ({
          language: document.documentElement.lang, title: document.title,
          text: document.body.textContent, visibleText: document.body.innerText,
          attrs: [...document.querySelectorAll('[alt],[aria-label],[title],a[href],meta[content],link[rel=canonical]')].map(e => ['alt','aria-label','title','href','content'].map(a => e.getAttribute(a))),
          structured: [...document.querySelectorAll('script[type="application/ld+json"]')].map(e => e.textContent),
        }));
        result.push(await capture());
        for (const language of ['nl', 'de', 'en']) {
          await page.evaluate(lang => window.WIPLanguage.set(lang), language);
          result.push(await capture());
        }
        // Exercise the language-dependent mobile menu and product tab controls.
        if (viewport.width < 820) {
          await page.locator('.menu-button').click();
          result.push(await capture());
          await page.locator('.menu-button').click();
        }
        await page.locator('[data-product-tab="dashboard"]').click();
        result.push(await capture());
        assert.deepEqual(errors, []);
        return result;
      } finally { await context.close(); }
    }
    for (const route of ['/', '/nl/', '/de/']) for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      assert.deepEqual(await snapshots(route, false, viewport), await snapshots(route, true, viewport), route + ' ' + viewport.width);
      console.log('PASS', route, viewport.width, 'all locales, menu and tabs unchanged');
    }
  } finally { await browser.close(); }
})().catch(err => { console.error(err.message.slice(0, 4000)); process.exitCode = 1; });
