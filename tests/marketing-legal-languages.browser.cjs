/* Real static-page runtime; all network requests are intercepted locally.
   This checks legal interface language, never translates the published text. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const playwright = require(process.env.PLAYWRIGHT_MODULE || (process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ? path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, 'playwright') : 'playwright'));
const root = path.resolve(process.env.WIP_DESIGN_ROOT || path.join(__dirname, '..'));
const origin = 'https://weldinspectpro.com';
const documents = ['terms', 'privacy', 'dpa', 'legal', 'acceptable-use', 'billing-refund-policy', 'service-availability', 'cookies', 'subprocessors', 'nl/privacy', 'nl/algemene-voorwaarden'];
const languages = ['nl', 'de', 'en'];
const labels = {
  nl: { login: 'Inloggen', notice: 'Dit document is in de oorspronkelijke taal gepubliceerd.', allow: 'Optionele analyse toestaan', reject: 'Optionele analyse weigeren', enabled: 'Optionele analyse staat aan.', disabled: 'Optionele analyse staat uit.' },
  de: { login: 'Anmelden', notice: 'Dieses Dokument ist in seiner Originalsprache veröffentlicht.', allow: 'Optionale Analysen zulassen', reject: 'Optionale Analysen ablehnen', enabled: 'Optionale Analysen sind aktiviert.', disabled: 'Optionale Analysen sind deaktiviert.' },
  en: { login: 'Log in', notice: 'This document is published in its original language.', allow: 'Allow optional analytics', reject: 'Decline optional analytics', enabled: 'Optional analytics are enabled.', disabled: 'Optional analytics are disabled.' },
};

(async () => {
  const browser = await playwright.chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || (fs.existsSync('/tmp/chromium') ? '/tmp/chromium' : undefined), args: ['--no-sandbox'] });
  const results = [];
  async function run(name, callback, mobile = false) {
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    await context.addCookies([{ name: 'wip_privacy_choice', value: 'v1.reject', domain: 'weldinspectpro.com', path: '/', secure: true, sameSite: 'Lax' }]);
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [], external = [], missing = [], api = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== origin) { external.push(url.href); return route.abort(); }
      if (url.pathname === '/api/v1/analytics/events') return route.fulfill({ contentType: 'application/json', body: '{"ok":true}' });
      if (url.pathname.startsWith('/api/')) { api.push(url.pathname); return route.fulfill({ status: 501, contentType: 'application/json', body: '{"ok":false}' }); }
      const pathname = decodeURIComponent(url.pathname).replace(/^\//, '');
      const file = [pathname, pathname + '.html', pathname.replace(/\/$/, '') + '/index.html'].map(candidate => path.resolve(root, candidate)).find(candidate => candidate.startsWith(root + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile());
      if (!file) { missing.push(url.pathname); return route.fulfill({ status: 404, body: 'Missing local fixture' }); }
      const contentType = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain', '.json': 'application/json' }[path.extname(file)] || 'application/octet-stream';
      return route.fulfill({ contentType, body: fs.readFileSync(file) });
    });
    try {
      await callback(page, context);
      assert.deepEqual(errors, [], 'Browser errors');
      assert.deepEqual(external, [], 'No external service is contacted');
      assert.deepEqual(api, [], 'No account or payment request is made');
      assert.deepEqual(missing, [], 'All referenced static assets exist');
      results.push({ name, result: 'PASS' });
      console.log('PASS', name);
    } catch (error) {
      results.push({ name, result: 'FAIL', message: error.message, errors, external, api, missing });
      console.error('FAIL', name, error.message);
    } finally { await context.close(); }
  }
  async function assertUnchangedDocument(page, route) {
    const original = fs.readFileSync(path.join(root, route + '.html'), 'utf8');
    const bodies = await page.evaluate(source => {
      const comparable = main => {
        const clone = main.cloneNode(true);
        clone.querySelectorAll('[data-legal-ui]').forEach(element => element.remove());
        return clone.innerHTML;
      };
      return { original: comparable(new DOMParser().parseFromString(source, 'text/html').querySelector('main')), rendered: comparable(document.querySelector('main')) };
    }, original);
    assert.equal(bodies.rendered, bodies.original, 'Every original legal body node and link remains unchanged');
    assert.equal(await page.locator('main').getAttribute('lang'), 'nl');
    for (const link of await page.locator('main a[href*="/legal/versions/"]').all()) {
      const url = new URL(await link.getAttribute('href'), origin);
      assert.equal(url.search, '', 'Versioned document URLs retain their exact path without language query');
    }
  }
  async function assertInterface(page, language) {
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    assert.equal(await page.locator('[data-wip-language]').first().inputValue(), language);
    assert.equal((await page.locator('.nav-actions a[href*="app.weldinspectpro.com/login"]').innerText()).trim(), labels[language].login);
    assert.ok((await page.locator('[data-original-language-note]').innerText()).startsWith(labels[language].notice));
    const login = new URL(await page.locator('.nav-actions a[href*="app.weldinspectpro.com/login"]').getAttribute('href'));
    assert.equal(login.searchParams.get('lang'), language);
    if (await page.locator('[data-legal-ui]').count()) assert.equal(await page.locator('[data-legal-ui]').getAttribute('lang'), language);
  }
  for (const route of documents) {
    for (const language of languages) {
      await run(`${route}: ${language} interface preserves the Dutch source`, async page => {
        await page.goto(`${origin}/${route}?lang=${language}`);
        await page.waitForFunction(() => window.WIPLanguage && document.querySelector('[data-original-language-note]'));
        await assertInterface(page, language);
        await assertUnchangedDocument(page, route);
        if (route === 'cookies') {
          const fit = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
          assert.ok(fit.document <= fit.viewport + 2, `Mobile legal page overflows: ${JSON.stringify(fit)}`);
        }
      }, route === 'cookies');
    }
  }
  await run('cookie choices and original text survive in-place NL/DE/EN changes', async (page, context) => {
    await page.goto(`${origin}/cookies?lang=nl`);
    await page.waitForFunction(() => window.WIPLanguage && document.querySelector('[data-privacy-choice="reject"]')?.getAttribute('aria-pressed') === 'true');
    for (const language of ['de', 'en', 'nl']) {
      await page.locator('[data-wip-language]').first().selectOption(language);
      await assertInterface(page, language);
      const accept = page.locator('[data-legal-ui] [data-privacy-choice="accept"]');
      const reject = page.locator('[data-legal-ui] [data-privacy-choice="reject"]');
      assert.equal((await accept.innerText()).trim(), labels[language].allow);
      assert.equal((await reject.innerText()).trim(), labels[language].reject);
      await accept.click();
      assert.equal(await accept.getAttribute('aria-pressed'), 'true');
      assert.ok((await page.locator('[data-legal-ui] [data-privacy-state]').innerText()).startsWith(labels[language].enabled));
      assert.equal((await context.cookies()).find(cookie => cookie.name === 'wip_privacy_choice').value, 'v1.accept');
      await reject.click();
      assert.equal(await reject.getAttribute('aria-pressed'), 'true');
      assert.ok((await page.locator('[data-legal-ui] [data-privacy-state]').innerText()).startsWith(labels[language].disabled));
      assert.equal((await context.cookies()).find(cookie => cookie.name === 'wip_privacy_choice').value, 'v1.reject');
      await assertUnchangedDocument(page, 'cookies');
    }
  });
  await browser.close();
  if (process.env.WIP_TEST_REPORT) fs.writeFileSync(process.env.WIP_TEST_REPORT, JSON.stringify(results, null, 2) + '\n');
  const failed = results.filter(result => result.result !== 'PASS');
  console.log(`${results.length - failed.length}/${results.length} legal language browser cases passed.`);
  if (failed.length) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
