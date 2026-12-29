/* All network calls in this suite are intercepted. No real payment, signup,
   email or third-party request is made. Run against the integrated HTML with:
   WIP_DESIGN_ROOT=/path/to/integrated/site node tests/marketing-checkout.browser.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const playwright = require(process.env.PLAYWRIGHT_MODULE || (process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ? path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, 'playwright') : 'playwright'));
const root = path.resolve(__dirname, '..');
const design = path.resolve(process.env.WIP_DESIGN_ROOT || root);
const origin = 'https://weldinspectpro.com';
const legalManifestBytes = fs.readFileSync(path.join(root, 'legal/versions/2026-12-03.1/manifest.json'));
const legalManifest = JSON.parse(legalManifestBytes);
const legalDigest = require('node:crypto').createHash('sha256').update(legalManifestBytes).digest('hex');
const legal = { ...legalManifest, manifest_sha256: legalDigest, configured: true, validated: true };
const id = 'c3b625bd-9bea-4e29-aa58-36c87e7f2812';
const secondId = 'c3b625bd-9bea-4e29-aa58-36c87e7f2813';
const token = 'a'.repeat(64), secondToken = 'b'.repeat(64);
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
function quote(seats = 1, cycle = 'monthly', configured = true, mode = 'live') {
  const unit = cycle === 'monthly' ? 5900 : 59290, gross = unit * seats, net = Math.round(gross / 1.21);
  return { ok: true, seats, billing_cycle: cycle, plan_code: 'professional', plan_name: 'Professional', unit_amount_cents: Math.round(unit / 1.21), unit_gross_cents: unit, subtotal_cents: net, vat_percent: 21, vat_cents: gross - net, total_cents: gross, currency: 'EUR', terms_url: legal.documents[0].url, legal: { ...legal, configured }, checkout_configured: configured, provider_mode: mode };
}
function receipt(status = 'open', overrides = {}) {
  return { ok: true, payment_id: id, checkout_token: token, status, amount_cents: 5900, currency: 'EUR', seats: 1, billing_cycle: 'monthly', checkout_url: 'https://www.mollie.com/checkout/select-method/fixture', payment_confirmed: false, provider_subscription_ready: false, provider_mode: 'live', can_retry: ['failed', 'canceled', 'expired'].includes(status), legal, pricing: quote(), login_url: 'https://app.weldinspectpro.com/login', ...overrides };
}
(async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || (fs.existsSync('/tmp/chromium') ? '/tmp/chromium' : undefined);
  const browser = await playwright.chromium.launch({ headless: true, executablePath, args: ['--no-sandbox'] });
  const results = [];
  async function run(name, fn) {
    if (process.env.WIP_TEST_FILTER && !name.includes(process.env.WIP_TEST_FILTER)) return;
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: 'wip_privacy_choice', value: 'v1.reject', domain: 'weldinspectpro.com', path: '/', secure: true, sameSite: 'Lax' }]);
    const page = await context.newPage(); page.setDefaultTimeout(6000);
    const requests = [], errors = [], external = [], analytics = [];
    page.on('pageerror', error => errors.push(error.message));
    let methodHandler = async () => ({ json: { ok: true, checked: true, available: true, provider_mode: 'live',
      methods: [{ id: 'creditcard', name: 'Card', recurring_method: 'creditcard' }] } });
    let handler = async (url) => ({ status: 200, json: quote(Number(url.searchParams.get('seats') || 1), url.searchParams.get('billing_cycle') || 'monthly') });
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.pathname.startsWith('/api/')) {
        const record = { method: request.method(), path: url.pathname, url, headers: request.headers(), body: request.postDataJSON() };
        // Existing site analytics are also intercepted, but are independent of
        // transactional checkout/lead responses and must not consume fixtures.
        if (url.pathname === '/api/v1/analytics/events') { analytics.push(record); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
        requests.push(record);
        const result = await (url.pathname.endsWith('/payment-methods') ? methodHandler : handler)(url, record);
        if (result.delay) await sleep(result.delay);
        if (result.abort) return route.abort('failed');
        return route.fulfill({ status: result.status || 200, contentType: 'application/json', body: JSON.stringify(result.json) });
      }
      if (url.origin !== origin) { external.push(url.href); return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Intercepted provider fixture</title><h1>Intercepted provider fixture</h1>' }); }
      const routePath = decodeURIComponent(url.pathname).replace(/^\//, '');
      const isOwnedScript = ['assets/js/checkout-flow.js', 'assets/js/enterprise-flow.js'].includes(routePath);
      const directory = isOwnedScript ? root : design;
      const candidates = [routePath, routePath + '.html', routePath.replace(/\/$/, '') + '/index.html'];
      const file = candidates.map(candidate => path.resolve(directory, candidate)).find(candidate => candidate.startsWith(directory + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile());
      if (!file) return route.fulfill({ status: 404, body: 'Fixture resource not found' });
      const ext = path.extname(file); const type = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' }[ext] || 'application/octet-stream';
      return route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(file) });
    });
    try {
      await fn({ page, context, requests, errors, external, analytics, handle: value => { handler = value; }, methods: value => { methodHandler = value; } });
      assert.deepEqual(errors, [], 'Browser runtime errors');
      results.push({ name, result: 'PASS' }); console.log('PASS', name);
    } catch (error) { results.push({ name, result: 'FAIL', message: error.message }); console.error('FAIL', name, error.message); }
    finally { await context.close(); }
  }
  async function fill(page) {
    await page.locator('[name=first_name]').fill('Test'); await page.locator('[name=last_name]').fill('Fixture');
    await page.locator('[name=email]').fill('buyer@example.invalid'); await page.locator('[name=password]').fill('OnlyFixture9!Alpha');
    await page.locator('[name=legal_name]').fill('Fixture Company'); await page.locator('[name=street]').fill('Teststraat');
    await page.locator('[name=house_number]').fill('1'); await page.locator('[name=postal_code]').fill('1000AA'); await page.locator('[name=city]').fill('Teststad');
  }
  async function assertSelection(page, seats, cycle, language) {
    await page.waitForFunction(({ seats, cycle }) => !document.querySelector('[data-checkout-fields]').disabled && document.querySelector('[name=seats]').value === String(seats) && document.querySelector('[name=billing_cycle]').value === cycle, { seats, cycle });
    const url = new URL(page.url());
    assert.deepEqual(url.searchParams.getAll('seats'), [String(seats)]);
    assert.deepEqual(url.searchParams.getAll('cycle'), [cycle]);
    assert.equal(url.searchParams.get('lang'), language);
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    assert.equal(await page.locator(`[data-plan="${cycle}"]`).getAttribute('aria-pressed'), 'true');
    const amount = new Intl.NumberFormat({ nl: 'nl-NL', de: 'de-DE', en: 'en-GB' }[language], { style: 'currency', currency: 'EUR' }).format(quote(seats, cycle).total_cents / 100);
    const normalise = value => String(value).replace(/\s+/g, ' ').trim();
    for (const displayed of await page.locator('[data-price-total]').allTextContents()) assert.equal(normalise(displayed), normalise(amount));
    const login = new URL(await page.locator('.checkout-login').getAttribute('href'));
    const next = new URL(login.searchParams.get('next'), login.origin);
    assert.equal(next.pathname, '/billing');
    assert.equal(next.searchParams.get('seats'), String(seats));
    assert.equal(next.searchParams.get('billing_cycle'), cycle);
    assert.equal(next.searchParams.get('lang'), language);
  }
  for (const [language, pricing, switched] of [['nl', '/nl/prijzen', 'de'], ['de', '/de/pricing', 'en'], ['en', '/pricing', 'nl']]) {
    await run(`checkout selection survives language, reload and browser back from ${language}`, async ({ page, requests }) => {
      await page.goto(`${origin}${pricing}?lang=${language}`);
      await page.locator('a[href*="cycle=monthly"]').first().click();
      await assertSelection(page, 1, 'monthly', language);
      const historyLength = await page.evaluate(() => {
        const url = new URL(location.href);
        url.searchParams.set('utm_source', 'continuity-fixture');
        url.hash = 'subscription';
        history.replaceState({ continuity: 'preserve' }, '', url.href);
        return history.length;
      });
      await page.locator('[name=first_name]').fill('Fixture');
      await page.locator('[data-seat-3]').click();
      await assertSelection(page, 3, 'monthly', language);
      await page.locator('[data-plan="yearly"]').click();
      await assertSelection(page, 3, 'yearly', language);
      const quoteCount = requests.filter(request => request.path.endsWith('/public-quote')).length;
      await page.locator('[data-wip-language]').first().selectOption(switched);
      await assertSelection(page, 3, 'yearly', switched);
      assert.equal(await page.locator('[name=first_name]').inputValue(), 'Fixture');
      assert.equal(requests.filter(request => request.path.endsWith('/public-quote')).length, quoteCount, 'A language switch does not restart the quote');
      assert.equal(await page.evaluate(() => history.length), historyLength, 'Seat and cycle choices do not create browser-back steps');
      assert.deepEqual(await page.evaluate(() => history.state), { continuity: 'preserve' });
      assert.equal(new URL(page.url()).searchParams.get('utm_source'), 'continuity-fixture');
      assert.equal(new URL(page.url()).hash, '#subscription');
      await page.reload();
      await assertSelection(page, 3, 'yearly', switched);
      await page.locator('.checkout-back').click();
      await page.waitForURL(/\/(?:prijzen|pricing)(?:\?|$)/);
      await page.goBack();
      await assertSelection(page, 3, 'yearly', switched);
      assert.equal(new URL(page.url()).searchParams.get('utm_source'), 'continuity-fixture');
      assert.equal(new URL(page.url()).hash, '#subscription');
      assert.equal(requests.some(request => request.method !== 'GET'), false);
    });
  }
  await run('checkout selection normalises incoming defaults, bounds and duplicate query values', async ({ page, requests }) => {
    for (const [query, seats, cycle] of [
      ['', 1, 'yearly'],
      ['cycle=weekly&seats=1001', 1000, 'yearly'],
      ['cycle=monthly&seats=0', 1, 'monthly'],
      ['cycle=monthly&seats=2.5', 1, 'monthly'],
      ['cycle=yearly&cycle=monthly&seats=3&seats=5', 3, 'yearly'],
    ]) {
      await page.goto(`${origin}/nl/checkout?lang=nl&${query}`);
      await assertSelection(page, seats, cycle, 'nl');
    }
    assert.equal(requests.some(request => request.method !== 'GET'), false);
  });
  await run('checkout selection restores the previous confirmed choice after a quote failure', async ({ page, handle, requests }) => {
    handle(async url => Number(url.searchParams.get('seats')) === 3
      ? { status: 503, json: { detail: { code: 'BILLING_PRICE_UNAVAILABLE' } } }
      : { json: quote(1, 'monthly') });
    await page.goto(`${origin}/nl/checkout?cycle=monthly&seats=1&lang=nl`);
    await assertSelection(page, 1, 'monthly', 'nl');
    await page.locator('[data-seat-3]').click();
    await page.getByRole('button', { name: 'Vorige selectie herstellen' }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get('seats'), '3');
    assert.equal(await page.locator('[data-price-total]').first().innerText(), '—');
    await page.getByRole('button', { name: 'Vorige selectie herstellen' }).click();
    await assertSelection(page, 1, 'monthly', 'nl');
    await page.reload();
    await assertSelection(page, 1, 'monthly', 'nl');
    assert.equal(requests.some(request => request.method !== 'GET'), false);
  });
  for (const [selected, expected] of [['de', 'de'], ['en', 'en'], ['', 'nl']]) {
    await run(`selected language ${selected || 'default NL'} reaches checkout and the next retry`, async ({ page, handle, requests }) => {
      handle(async url => {
        if (url.pathname.endsWith('/public-checkout')) return { json: receipt() };
        if (url.pathname.endsWith('/retry')) return { json: receipt('open', { payment_id: secondId, checkout_token: secondToken }) };
        if (url.pathname.includes('/public-payment-status/')) return { json: receipt('failed') };
        return { json: quote() };
      });
      const languageQuery = selected ? `&lang=${selected}` : '';
      await page.goto(`${origin}/nl/checkout?cycle=monthly${languageQuery}`);
      await page.waitForFunction(() => !document.querySelector('[data-checkout-fields]').disabled);
      await fill(page);
      for (const name of ['accepted_business_order', 'accepted_terms', 'accepted_direct_debit']) await page.locator(`[name=${name}]`).check();
      await page.locator('[type=submit]').click(); await page.waitForURL(/www\.mollie\.com/);
      const initial = requests.find(request => request.path.endsWith('/public-checkout'));
      assert.equal(initial.body.language, expected);
      assert.equal(initial.body.accepted_legal_version, legal.version);
      await page.goto(`${origin}/nl/checkout?payment_id=${id}${languageQuery}`);
      const retryLabel = { nl: 'Betaling opnieuw starten', de: 'Zahlung erneut versuchen', en: 'Retry payment' }[expected];
      await page.getByRole('button', { name: retryLabel, exact: true }).waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'), expected);
      for (const name of ['retry_accepted_business_order', 'retry_accepted_terms', 'retry_accepted_recurring_payment']) await page.locator(`[name=${name}]`).check();
      await page.getByRole('button', { name: retryLabel, exact: true }).click(); await page.waitForURL(/www\.mollie\.com/);
      const retry = requests.find(request => request.path.endsWith('/retry'));
      assert.equal(retry.body.language, expected);
      assert.equal(retry.body.accepted_legal_version, legal.version);
      assert.equal(retry.body.accepted_legal_digest, legalDigest);
      assert.equal(retry.headers['x-checkout-token'], token);
      assert.notEqual(retry.body.request_key, initial.body.request_key);
    });
  }
  await run('existing-account checkout preserves the selected subscription and language through login', async ({ page, handle, requests }) => {
    handle(async (url) => url.pathname.endsWith('/public-checkout')
      ? { status: 409, json: { detail: { code: 'ACCOUNT_EXISTS_SIGN_IN' } } }
      : { json: quote(Number(url.searchParams.get('seats') || 3), 'monthly') });
    await page.goto(`${origin}/nl/checkout?cycle=monthly&seats=3&lang=de`);
    await page.waitForFunction(() => !document.querySelector('[data-checkout-fields]').disabled);
    const header = new URL(await page.locator('.checkout-login').getAttribute('href'));
    assert.equal(header.origin + header.pathname, 'https://app.weldinspectpro.com/login');
    assert.equal(header.searchParams.get('lang'), 'de');
    const next = new URL(header.searchParams.get('next'), header.origin);
    assert.equal(next.pathname, '/billing');
    assert.equal(next.searchParams.get('billing_cycle'), 'monthly');
    assert.equal(next.searchParams.get('seats'), '3');
    assert.equal(next.searchParams.get('lang'), 'de');
    await fill(page);
    await page.locator('[name=accepted_business_order]').check();
    await page.locator('[name=accepted_terms]').check();
    await page.locator('[name=accepted_direct_debit]').check();
    await page.locator('[type=submit]').click();
    const resume = page.locator('[data-payment-status] a[href*="/login"]');
    await resume.waitFor();
    assert.equal(await resume.getAttribute('href'), header.href);
    assert.equal(requests.filter(request => request.path.endsWith('/public-checkout')).length, 1);
  });
  await run('checkout only shows verified method branding and distinguishes SEPA recurring', async ({ page, methods, requests }) => {
    methods(async (url) => {
      if (url.pathname.endsWith('/payment-methods')) return { json: { ok: true, available: true, provider_mode: 'live', methods: [
        { id: 'ideal', name: 'iDEAL', image: 'https://mollie.com/external/icons/payment-methods/ideal.svg', recurring_method: 'directdebit' },
        { id: 'creditcard', name: 'Creditcard', image: 'https://unrelated.invalid/tracker.svg', recurring_method: 'creditcard' }
      ], recurring_methods: [{ id: 'directdebit', name: 'SEPA-incasso', image: 'https://mollie.com/external/icons/payment-methods/directdebit.svg' }] } };
      return { json: quote(1, 'monthly') };
    });
    await page.goto(`${origin}/nl/checkout?cycle=monthly`);
    await page.locator('[data-payment-method="ideal"]').waitFor();
    assert.match(await page.locator('[data-payment-method="ideal"]').innerText(), /iDEAL \| Wero/);
    assert.equal(await page.locator('[data-payment-method="creditcard"] img').getAttribute('src'), '/assets/payments/creditcard.svg', 'Known methods use bundled official assets instead of arbitrary supplied hosts');
    assert.equal(await page.locator('[data-payment-method="wero"]').count(), 0, 'Standalone Wero is not invented from co-branding');
    assert.equal(await page.locator('[data-sepa-explainer]').isVisible(), true);
    assert.equal(requests.find(r => r.path.endsWith('/payment-methods')).url.searchParams.get('amount_cents'), '5900');
    assert.equal(requests.some(r => r.method === 'POST'), false);
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `No horizontal overflow at ${width}px`);
      const screenshot = path.join(root, 'test-results', `checkout-redesign-${width}.png`);
      fs.mkdirSync(path.dirname(screenshot), { recursive: true });
      await page.screenshot({ path: screenshot, fullPage: true });
    }
  });
  await run('unavailable method discovery blocks order but keeps selection usable', async ({ page, methods }) => {
    methods(async (url) => url.pathname.endsWith('/payment-methods') ? { status: 503, json: { ok: false } } : { json: quote(1, 'monthly') });
    await page.goto(`${origin}/nl/checkout?cycle=monthly`);
    await page.waitForFunction(() => !document.querySelector('[data-checkout-fields]').disabled);
    assert.equal(await page.locator('[data-payment-method]').count(), 0);
    assert.equal(await page.locator('[data-sepa-explainer]').isVisible(), false);
    assert.match(await page.locator('[data-methods-status]').innerText(), /niet worden gecontroleerd/);
    assert.equal(await page.locator('[type=submit]').isDisabled(), true);
    assert.equal(await page.locator('[data-plan=monthly]').isEnabled(), true);
  });
  for (const [lang, words] of [['nl', 'Geen betaalmethode'], ['en', 'No payment method'], ['de', 'keine Zahlungsart']]) {
    await run('large order blocked and recalculated ' + lang, async ({ page, context, methods, requests }) => {
      await context.clearCookies();
      await page.setViewportSize({ width: 1280, height: 720 });
      methods(async url => {
        const available = url.searchParams.get('amount_cents') === '118000' && url.searchParams.get('country') === 'NL';
        return { json: { ok: true, checked: true, provider_mode: 'live', available,
          methods: available ? [{ id: 'creditcard', name: 'Card', recurring_method: 'creditcard' }] : [] } };
      });
      await page.goto(origin + '/nl/checkout?cycle=yearly&seats=20&lang=' + lang);
      await page.locator('[data-payment-status]').getByText(words, { exact: false }).waitFor();
      const btn = page.locator('[type=submit]');
      assert.equal(await btn.isDisabled(), true);
      await fill(page);
      await page.locator('input[type=checkbox]').evaluateAll(inputs => inputs.forEach(input => { input.checked = true; }));
      await page.locator('[data-checkout-form]').evaluate(form => form.requestSubmit());
      assert.equal(requests.some(r => r.method === 'POST'), false);
      await page.locator('[data-payment-status] button').first().click();
      await page.waitForFunction(() => !document.querySelector('[type=submit]').disabled);
      assert.equal(await page.locator('[name=seats]').inputValue(), '20');
      assert.equal(await page.locator('[name=billing_cycle]').inputValue(), 'monthly');
      assert.equal(await page.locator('[name=email]').inputValue(), 'buyer@example.invalid');
      assert.equal(await page.locator('[name=accepted_terms]').isChecked(), false);
      await btn.scrollIntoViewIfNeeded();
      assert.equal(await btn.evaluate(el => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), true);
      await page.locator('[name=country]').selectOption('BE');
      await page.locator('[data-payment-status]').getByText(words, { exact: false }).waitFor();
      assert.equal(await btn.isDisabled(), true);
      assert.equal(requests.some(r => r.method === 'POST'), false);
    });
  }
  await run('unavailable checkout remains disabled with verified price and no account mutation', async ({ page, handle, requests }) => {
    handle(async url => ({ json: quote(Number(url.searchParams.get('seats')), 'monthly', false, 'test') }));
    await page.goto(`${origin}/nl/checkout?cycle=monthly&seats=100`);
    await page.locator('[data-payment-status]').getByText(/Online betalen is nog niet beschikbaar/).waitFor();
    assert.equal(await page.locator('[data-checkout-fields]').evaluate(fields => fields.disabled), true);
    assert.equal(await page.locator('[type=submit]').isDisabled(), true);
    assert.match(await page.locator('[data-price-subtotal]').innerText(), /4\.876,03/);
    assert.match(await page.locator('[data-price-total]').first().innerText(), /5\.900,00/);
    assert.equal(requests.some(r => r.method === 'POST'), false);
  });
  await run('production rejects configured test-mode checkout', async ({ page, handle, requests }) => {
    handle(async () => ({ json: quote(1, 'monthly', true, 'test') })); await page.goto(`${origin}/nl/checkout?cycle=monthly`);
    await page.locator('[data-payment-status]').getByText(/Online betalen is nog niet beschikbaar/).waitFor();
    assert.equal(await page.locator('[type=submit]').isDisabled(), true); assert.equal(requests.filter(r => r.method === 'POST').length, 0);
  });
  await run('authoritative gross quote, explicit consent, single submit and token-only storage', async ({ page, handle, requests, external }) => {
    handle(async (url, request) => {
      if (url.pathname.endsWith('/public-quote')) return { json: quote(Number(url.searchParams.get('seats')), 'monthly') };
      if (url.pathname.endsWith('/public-checkout')) return { delay: 100, json: receipt('open', { amount_cents: 590000, seats: 100, pricing: quote(100) }) };
      return { json: receipt('paid', { amount_cents: 590000, seats: 100, pricing: quote(100), payment_confirmed: true, provider_subscription_ready: true }) };
    });
    await page.goto(`${origin}/nl/checkout?cycle=monthly&seats=100`);
    await page.waitForFunction(() => !document.querySelector('[data-checkout-fields]').disabled);
    assert.equal(await page.locator('[name=accepted_terms]').isChecked(), false); assert.equal(await page.locator('[name=accepted_direct_debit]').isChecked(), false);
    await fill(page); await page.locator('[type=submit]').click(); assert.equal(requests.some(r => r.path.endsWith('/public-checkout')), false);
    await page.locator('[name=accepted_business_order]').check(); await page.locator('[name=accepted_terms]').check(); await page.locator('[name=accepted_direct_debit]').check();
    await page.locator('[data-checkout-form]').evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
    await page.waitForURL(/www\.mollie\.com/);
    const posts = requests.filter(r => r.path.endsWith('/public-checkout'));
    assert.equal(posts.length, 1); assert.equal(posts[0].body.expected_total_cents, 590000); assert.equal(posts[0].body.seats, 100); assert.match(posts[0].body.request_key, uuid);
    assert.equal(posts[0].body.accepted_business_order, true); assert.equal(posts[0].body.accepted_legal_version, legal.version); assert.equal(posts[0].body.accepted_legal_digest, legalDigest); assert.equal(posts[0].body.accepted_terms, true); assert.equal(posts[0].body.accepted_direct_debit, true);
    await page.goto(`${origin}/nl/checkout?payment_id=${id}`); await page.getByText('Uw betaling is bevestigd en uw abonnement is ingericht. U kunt inloggen.').waitFor();
    const stored = await page.evaluate(() => Object.entries(sessionStorage)); assert.deepEqual(stored, [[`wip:checkout:${id}`, token]]);
    assert.doesNotMatch(page.url(), /checkout_token|OnlyFixture|buyer/); assert.equal(external.length, 1);
  });
  await run('failed quote never falls back to guessed prices and can recover', async ({ page, handle, requests }) => {
    let count = 0;
    handle(async () => ++count === 1 ? { status: 503, json: { detail: { code: 'BILLING_PRICE_UNAVAILABLE' } } } : { json: quote(1, 'yearly') });
    await page.goto(`${origin}/nl/checkout?cycle=yearly`); await page.getByRole('button', { name: 'Berekening opnieuw ophalen' }).waitFor();
    assert.equal(await page.locator('[data-price-total]').first().innerText(), '—'); assert.equal(await page.locator('[type=submit]').isDisabled(), true);
    await page.getByRole('button', { name: 'Berekening opnieuw ophalen' }).click(); await page.waitForFunction(() => !document.querySelector('[data-checkout-fields]').disabled);
    assert.match(await page.locator('[data-price-total]').first().innerText(), /592,90/); assert.equal(requests.some(r => r.method === 'POST'), false);
  });
  await run('weak passwords are explained before any checkout request', async ({ page, requests }) => {
    await page.goto(`${origin}/nl/checkout?cycle=monthly`); await page.waitForFunction(() => !document.querySelector('[data-checkout-fields]').disabled);
    await fill(page); await page.locator('[name=accepted_business_order]').check(); await page.locator('[name=accepted_terms]').check(); await page.locator('[name=accepted_direct_debit]').check();
    await page.locator('[name=password]').fill('longpasswordwithoutnumber'); await page.locator('[type=submit]').click();
    assert.equal(requests.some(r => r.method === 'POST'), false);
    assert.match(await page.locator('[name=password]').evaluate(input => input.validationMessage), /hoofdletter.*cijfer.*speciaal/);
    await page.locator('[name=password]').fill('StrongFixture9!Alpha'); assert.equal(await page.locator('[name=password]').evaluate(input => input.validity.valid), true);
  });
  await run('uncertain retries retain the exact payload and key, including provider timeout recovery', async ({ page, handle, requests }) => {
    let count = 0;
    handle(async (url, request) => {
      if (url.pathname.endsWith('/public-quote')) return { json: quote() };
      if (url.pathname.endsWith('/public-checkout')) {
        count += 1;
        if (count === 1) return { abort: true };
        if (count === 2) return { status: 502, json: { detail: { code: 'PROVIDER_RESPONSE_UNCONFIRMED', payment_id: id, checkout_token: token } } };
        return { json: receipt() };
      }
      return { json: receipt() };
    });
    await page.goto(`${origin}/nl/checkout?cycle=monthly&lang=en`); await page.waitForFunction(() => !document.querySelector('[data-checkout-fields]').disabled);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await fill(page); await page.locator('[name=accepted_business_order]').check(); await page.locator('[name=accepted_terms]').check(); await page.locator('[name=accepted_direct_debit]').check(); await page.locator('[type=submit]').click();
    await page.getByRole('button', { name: 'Resume the same request' }).click();
    await page.waitForURL(new RegExp(`payment_id=${id}`));
    assert.equal(new URL(page.url()).searchParams.get('lang'), 'en', 'Saved recovery URL retains the selected language across a reload');
    assert.deepEqual([...new URL(page.url()).searchParams.keys()].sort(), ['lang', 'payment_id'], 'A receipt URL never receives draft selection parameters');
    await page.getByRole('button', { name: 'Resume the same request' }).click();
    await page.waitForURL(/www\.mollie\.com/);
    const posts = requests.filter(r => r.path.endsWith('/public-checkout')); assert.equal(posts.length, 3); assert.deepEqual(posts[0].body, posts[1].body); assert.deepEqual(posts[1].body, posts[2].body);
    assert.equal(posts[0].body.language, 'en');
  });
  await run('provider redirect whitelist blocks a malicious URL', async ({ page, handle, external }) => {
    handle(async url => ({ json: url.pathname.endsWith('/public-quote') ? quote() : receipt('open', { checkout_url: 'https://www.mollie.com.evil.invalid/collect' }) }));
    await page.goto(`${origin}/nl/checkout?cycle=monthly`); await page.waitForFunction(() => !document.querySelector('[data-checkout-fields]').disabled);
    await fill(page); await page.locator('[name=accepted_business_order]').check(); await page.locator('[name=accepted_terms]').check(); await page.locator('[name=accepted_direct_debit]').check(); await page.locator('[type=submit]').click();
    await page.getByText(/betaalomgeving kon niet veilig worden geopend/).waitFor(); assert.deepEqual(external, []); assert.match(page.url(), /payment_id=/);
  });
  await run('a paid query parameter is never treated as proof without a receipt token', async ({ page, requests }) => {
    await page.goto(`${origin}/nl/checkout?payment_id=${id}&status=paid&success=true`); await page.getByText(/Open de betaalstatus in dezelfde browser/).waitFor();
    assert.equal(requests.length, 0); assert.equal(await page.locator('[data-payment-status].success').count(), 0);
  });
  await run('verified return polls bounded status and distinguishes payment from subscription readiness', async ({ page, context, handle, requests }) => {
    await context.addInitScript(({ id, token }) => sessionStorage.setItem(`wip:checkout:${id}`, token), { id, token });
    handle(async (_url, request) => ({ json: receipt('paid', { payment_confirmed: true, provider_subscription_ready: request.method === 'GET', login_url: 'https://evil.invalid/login' }) }));
    await page.goto(`${origin}/nl/checkout?payment_id=${id}`); await page.getByText('Uw betaling is bevestigd. Uw abonnement wordt nog ingericht. Betaal niet opnieuw.').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Betaling opnieuw starten' }).count(), 0);
    await page.getByText('Uw betaling is bevestigd en uw abonnement is ingericht. U kunt inloggen.').waitFor();
    const completedLogin = new URL(await page.getByRole('link', { name: 'Naar mijn account' }).getAttribute('href'));
    assert.equal(completedLogin.origin + completedLogin.pathname, 'https://app.weldinspectpro.com/login');
    assert.equal(completedLogin.searchParams.get('next'), '/dashboard?lang=nl');
    assert.equal(requests[0].method, 'POST'); assert.equal(requests[1].method, 'GET'); assert.equal(requests.every(r => r.headers['x-checkout-token'] === token), true);
  });
  await run('canceled payment retry requires fresh consents and uses the private receipt without signup', async ({ page, context, handle, requests }) => {
    await context.addInitScript(({ id, token }) => sessionStorage.setItem(`wip:checkout:${id}`, token), { id, token });
    handle(async url => ({ json: url.pathname.endsWith('/retry') ? receipt('open', { payment_id: secondId, checkout_token: secondToken }) : receipt('canceled') }));
    await page.goto(`${origin}/nl/checkout?payment_id=${id}`); await page.getByRole('button', { name: 'Betaling opnieuw starten' }).waitFor();
    await page.getByRole('button', { name: 'Betaling opnieuw starten' }).click(); assert.equal(requests.some(r => r.path.endsWith('/retry')), false);
    await page.locator('[name=retry_accepted_business_order]').check(); await page.locator('[name=retry_accepted_terms]').check(); await page.locator('[name=retry_accepted_recurring_payment]').check(); await page.getByRole('button', { name: 'Betaling opnieuw starten' }).click(); await page.waitForURL(/www\.mollie\.com/);
    const retry = requests.find(r => r.path.endsWith('/retry')); assert.equal(retry.headers['x-checkout-token'], token); assert.match(retry.body.request_key, uuid); assert.equal(retry.body.expected_total_cents, 5900); assert.equal(retry.body.accepted_recurring_payment, true); assert.equal(retry.body.account, undefined); assert.equal(requests.some(r => r.path.endsWith('/public-checkout')), false);
  });
  await run('an uncertain retry cannot be replaced by a second request after checking the old receipt', async ({ page, context, handle, requests }) => {
    await context.addInitScript(({ id, token }) => sessionStorage.setItem(`wip:checkout:${id}`, token), { id, token });
    let retries = 0;
    handle(async url => {
      if (url.pathname.endsWith('/retry')) return ++retries === 1 ? { abort: true } : { json: receipt('open', { payment_id: secondId, checkout_token: secondToken }) };
      return { json: receipt('canceled') };
    });
    await page.goto(`${origin}/nl/checkout?payment_id=${id}&lang=de`); await page.getByRole('button', { name: 'Zahlung erneut versuchen' }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'de');
    await page.locator('[name=retry_accepted_business_order]').check(); await page.locator('[name=retry_accepted_terms]').check(); await page.locator('[name=retry_accepted_recurring_payment]').check(); await page.getByRole('button', { name: 'Zahlung erneut versuchen' }).click();
    await page.getByRole('button', { name: 'Zahlungsstatus prüfen' }).click();
    await page.getByText('Der Eingang Ihrer Zahlungsanfrage ist noch nicht bestätigt. Setzen Sie dieselbe Anfrage fort und starten Sie keine zweite Zahlung.').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Zahlung erneut versuchen' }).count(), 0);
    await page.getByRole('button', { name: 'Dieselbe Anfrage fortsetzen' }).click(); await page.waitForURL(/www\.mollie\.com/);
    const retryRequests = requests.filter(r => r.path.endsWith('/retry')); assert.equal(retryRequests.length, 2); assert.deepEqual(retryRequests[0].body, retryRequests[1].body);
    assert.equal(retryRequests[0].body.language, 'de');
  });
  await run('restored checkout refreshes its existing receipt without creating another payment', async ({ page, context, handle, requests }) => {
    await context.addInitScript(({ id, token }) => sessionStorage.setItem(`wip:checkout:${id}`, token), { id, token });
    let restored = false;
    handle(async () => ({ json: restored ? receipt('paid', { payment_confirmed: true, provider_subscription_ready: true }) : receipt() }));
    await page.goto(`${origin}/nl/checkout?payment_id=${id}`);
    await page.getByRole('link', { name: 'Ga verder bij Mollie' }).waitFor();
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    restored = true;
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await page.getByText('Uw betaling is bevestigd en uw abonnement is ingericht. U kunt inloggen.').waitFor();
    assert.deepEqual([...new URL(page.url()).searchParams.entries()], [['payment_id', id]], 'Restoring a receipt does not rewrite it as a new checkout choice');
    await page.locator('[data-wip-language]').first().selectOption('de');
    assert.equal(new URL(page.url()).searchParams.get('payment_id'), id);
    assert.deepEqual([...new URL(page.url()).searchParams.keys()].sort(), ['lang', 'payment_id']);
    assert.equal(requests.filter(r => r.path.endsWith('/refresh')).length, 2);
    assert.equal(requests.some(r => r.path.endsWith('/public-checkout') || r.path.endsWith('/retry')), false);
    assert.equal(requests.every(r => r.headers['x-checkout-token'] === token), true);
  });
  await run('restored checkout renews its quote while preserving entered details and resetting consent', async ({ page, requests }) => {
    await page.goto(`${origin}/nl/checkout?cycle=monthly&lang=nl`);
    await assertSelection(page, 1, 'monthly', 'nl');
    await page.locator('[data-seat-3]').click();
    await assertSelection(page, 3, 'monthly', 'nl');
    await page.locator('[data-plan="yearly"]').click();
    await assertSelection(page, 3, 'yearly', 'nl');
    await fill(page); await page.locator('[name=accepted_business_order]').check(); await page.locator('[name=accepted_terms]').check(); await page.locator('[name=accepted_direct_debit]').check();
    const quotesBeforeRestore = requests.filter(r => r.path.endsWith('/public-quote')).length;
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await page.waitForFunction(() => !document.querySelector('[name=accepted_terms]').checked && !document.querySelector('[data-checkout-fields]').disabled);
    assert.equal(await page.locator('[name=email]').inputValue(), 'buyer@example.invalid');
    assert.equal(await page.locator('[name=password]').inputValue(), 'OnlyFixture9!Alpha');
    assert.equal(await page.locator('[name=accepted_direct_debit]').isChecked(), false);
    await assertSelection(page, 3, 'yearly', 'nl');
    assert.equal(requests.filter(r => r.path.endsWith('/public-quote')).length, quotesBeforeRestore + 1);
    assert.equal(requests.some(r => r.method === 'POST'), false);
  });
  await run('restored checkout retains an interrupted request and only resumes on explicit action', async ({ page, handle, requests }) => {
    let posts = 0;
    handle(async url => {
      if (url.pathname.endsWith('/public-quote')) return { json: quote() };
      if (url.pathname.endsWith('/public-checkout')) {
        if (++posts === 1) return { delay: 500, abort: true };
        return { json: receipt('open', { checkout_url: 'https://untrusted.invalid/blocked' }) };
      }
      return { json: receipt() };
    });
    await page.goto(`${origin}/nl/checkout?cycle=monthly`);
    await page.waitForFunction(() => !document.querySelector('[data-checkout-fields]').disabled);
    await fill(page); await page.locator('[name=accepted_business_order]').check(); await page.locator('[name=accepted_terms]').check(); await page.locator('[name=accepted_direct_debit]').check();
    await page.locator('[type=submit]').click();
    await page.waitForFunction(() => document.querySelector('[data-checkout-form]').getAttribute('aria-busy') === 'true');
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await page.getByRole('button', { name: 'Dezelfde aanvraag hervatten' }).waitFor();
    assert.equal(requests.filter(r => r.path.endsWith('/public-checkout')).length, 1);
    assert.equal(await page.locator('[data-checkout-fields]').evaluate(fields => fields.disabled), true);
    await page.getByRole('button', { name: 'Dezelfde aanvraag hervatten' }).click();
    await page.getByText(/betaalomgeving kon niet veilig worden geopend/).waitFor();
    const sent = requests.filter(r => r.path.endsWith('/public-checkout'));
    assert.equal(sent.length, 2); assert.deepEqual(sent[0].body, sent[1].body);
    assert.equal(await page.locator('[name=password]').inputValue(), '');
  });
  await run('contact protects pending details and resumes the same uncertain request with keyboard feedback', async ({ page, handle, requests }) => {
    let count = 0;
    handle(async () => ++count === 1 ? { delay: 500, abort: true } : { json: { ok: true, lead_id: id, status: 'received', email_delivery: 'not_requested' } });
    await page.goto(`${origin}/nl/contact`);
    await page.locator('[name=company_name]').fill('Fixture Company'); await page.locator('[name=contact_name]').fill('Test Fixture'); await page.locator('[name=email]').fill('lead@example.invalid');
    await page.locator('[type=submit]').click();
    assert.equal(await page.locator('[name=email]').isDisabled(), true);
    await page.getByRole('button', { name: 'Dezelfde aanvraag hervatten' }).waitFor();
    assert.equal(await page.locator('[name=email]').isDisabled(), true);
    assert.equal(await page.locator('[data-enterprise-form]').getAttribute('aria-busy'), 'false');
    assert.equal(await page.locator('[data-enterprise-status]').evaluate(el => el === document.activeElement), true);
    // Programmatic edits cannot silently replace an ambiguously received request.
    await page.locator('[name=email]').evaluate(input => { input.value = 'different@example.invalid'; });
    await page.getByRole('button', { name: 'Dezelfde aanvraag hervatten' }).click();
    await page.locator('[data-enterprise-status]').getByText(/Uw aanvraag is ontvangen/).waitFor();
    assert.deepEqual(requests[0].body, requests[1].body);
    assert.equal(await page.locator('[name=email]').isDisabled(), false);
    assert.equal(await page.locator('[name=email]').inputValue(), '');
    assert.equal(await page.locator('[data-enterprise-status]').evaluate(el => el === document.activeElement), true);
  });
  await run('contact unlocks definitively rejected input and gives corrected details a new request key', async ({ page, handle, requests }) => {
    let count = 0;
    handle(async () => ++count === 1 ? { status: 422, json: { detail: [{ loc: ['body', 'company_name'], type: 'string_too_short' }] } } : { json: { ok: true, lead_id: id, status: 'received', email_delivery: 'not_requested' } });
    await page.goto(`${origin}/contact`);
    await page.locator('[name=company_name]').fill('Fixture Company'); await page.locator('[name=contact_name]').fill('Test Fixture'); await page.locator('[name=email]').fill('lead@example.invalid');
    await page.locator('[type=submit]').click(); await page.locator('[data-enterprise-status].error').waitFor();
    assert.equal(await page.locator('[name=email]').isDisabled(), false);
    await page.locator('[name=company_name]').fill('Corrected Fixture'); await page.locator('[type=submit]').click();
    await page.locator('[data-enterprise-status]').getByText(/Your request has been received/).waitFor();
    assert.notEqual(requests[0].body.request_key, requests[1].body.request_key);
    assert.equal(requests[1].body.company_name, 'Corrected Fixture');
  });
  await run('contact is a durable lead, preserves purpose/workflow and never creates a trial', async ({ page, handle, requests }) => {
    handle(async () => ({ json: { ok: true, lead_id: id, status: 'received', purpose: 'contact', email_delivery: 'not_requested' } }));
    await page.goto(`${origin}/nl/contact`); await page.addScriptTag({ content: fs.readFileSync(path.join(root, 'assets/js/enterprise-flow.js'), 'utf8') });
    await page.locator('[name=company_name]').fill('Fixture Company'); await page.locator('[name=contact_name]').fill('Test Fixture'); await page.locator('[name=email]').fill('lead@example.invalid'); await page.locator('[name=teamSize]').fill('3'); await page.locator('[name=message]').fill('Synthetic contact question'); await page.locator('[type=submit]').click();
    await page.locator('[data-enterprise-status]').getByText(/Uw aanvraag is ontvangen/).waitFor();
    assert.equal(requests.length, 1); assert.equal(requests[0].path, '/api/v1/billing/enterprise-leads'); assert.equal(requests[0].body.purpose, 'contact'); assert.equal(requests[0].body.estimated_users, 3); assert.equal(requests[0].body.workflow, 'Lasinspectie'); assert.match(requests[0].body.request_key, uuid); assert.doesNotMatch(await page.locator('[data-enterprise-status]').innerText(), /mail.*verstuurd|bezorgd/);
  });
  await run('English demo errors are localized and retry the same durable lead key', async ({ page, handle, requests }) => {
    let count = 0; handle(async () => ++count === 1 ? { status: 503, json: { detail: { code: 'LEAD_STORAGE_UNAVAILABLE' } } } : { json: { ok: true, lead_id: id, status: 'received', purpose: 'demo', email_delivery: 'not_requested' } });
    await page.goto(`${origin}/demo`); await page.locator('[name=company_name]').fill('Fixture Company'); await page.locator('[name=contact_name]').fill('Test Fixture'); await page.locator('[name=email]').fill('lead@example.invalid'); await page.locator('[type=submit]').click(); await page.getByText(/Receipt could not be confirmed/).waitFor();
    await page.locator('[type=submit]').click(); await page.getByText(/Your request has been received/).waitFor(); assert.equal(requests.length, 2); assert.equal(requests[0].body.purpose, 'demo'); assert.deepEqual(requests[0].body, requests[1].body);
  });
  await run('historic success without a durable receipt marker is not presented as confirmed', async ({ page, handle }) => {
    handle(async () => ({ json: { ok: true, lead_id: id, status: 'received' } })); await page.goto(`${origin}/nl/contact`); await page.locator('[name=company_name]').fill('Fixture Company'); await page.locator('[name=contact_name]').fill('Test Fixture'); await page.locator('[name=email]').fill('lead@example.invalid'); await page.locator('[type=submit]').click(); await page.getByText(/De ontvangst kon niet worden bevestigd/).waitFor();
  });
  await run('legal metadata must be complete and owned before a new order is enabled', async ({ page, handle, requests }) => {
    let response = { ...quote(), legal: null };
    handle(async () => ({ json: response }));
    await page.goto(`${origin}/nl/checkout?cycle=monthly`);
    await page.locator('[data-checkout-status]').getByText('Betaalomgeving nog niet beschikbaar.').waitFor();
    assert.equal(await page.locator('[type=submit]').isDisabled(), true);
    assert.equal(requests.filter(item => item.method === 'POST').length, 0);
    const externalTerms = { ...legal, documents: legal.documents.map(doc => doc.id === 'terms' ? { ...doc, url: 'https://other.invalid/legal/terms.html' } : doc) };
    response = { ...quote(), legal: externalTerms };
    await page.reload();
    await page.locator('[data-checkout-status]').getByText('Betaalomgeving nog niet beschikbaar.').waitFor();
    assert.equal(await page.locator('[type=submit]').isDisabled(), true);
    assert.equal(await page.locator('[data-checkout-legal]').isVisible(), false);
  });
  await run('a stale terms version resets every consent and submits only the freshly reviewed version', async ({ page, handle, requests }) => {
    let stale = false;
    const updatedLegal = { ...legal, version: '2026-12-03.2', manifest_sha256: 'c'.repeat(64), documents: legal.documents.map(doc => ({ ...doc, url: doc.url.replace(legal.version, '2026-12-03.2'), download_url: doc.download_url.replace(legal.version, '2026-12-03.2') })) };
    handle(async (url, request) => {
      if (request.method === 'POST') {
        if (!stale) { stale = true; return { status: 409, json: { detail: { code: 'BILLING_LEGAL_CHANGED' } } }; }
        return { json: receipt() };
      }
      return { json: { ...quote(), legal: stale ? updatedLegal : legal } };
    });
    await page.goto(`${origin}/nl/checkout?cycle=monthly`); await fill(page);
    await page.locator('[name=accepted_terms]').check(); await page.locator('[name=accepted_direct_debit]').check();
    await page.locator('[type=submit]').click();
    assert.equal(requests.filter(item => item.method === 'POST').length, 0, 'B2B authorisation is independently required');
    await page.locator('[name=accepted_business_order]').check(); await page.locator('[type=submit]').click();
    await page.waitForFunction(() => document.querySelector('[data-legal-version]')?.textContent === '2026-12-03.2');
    for (const name of ['accepted_business_order', 'accepted_terms', 'accepted_direct_debit']) assert.equal(await page.locator(`[name=${name}]`).isChecked(), false);
    for (const name of ['accepted_business_order', 'accepted_terms', 'accepted_direct_debit']) await page.locator(`[name=${name}]`).check();
    await page.locator('[type=submit]').click(); await page.waitForURL(/www\.mollie\.com/);
    const posts = requests.filter(item => item.method === 'POST');
    assert.equal(posts[0].body.accepted_legal_version, legal.version); assert.equal(posts[0].body.accepted_legal_digest, legalDigest);
    assert.equal(posts[1].body.accepted_legal_version, updatedLegal.version); assert.equal(posts[1].body.accepted_legal_digest, updatedLegal.manifest_sha256);
    assert.notEqual(posts[0].body.request_key, posts[1].body.request_key);
  });
  await run('historical retry requires the newly offered version without rewriting the original receipt', async ({ page, context, handle, requests }) => {
    await context.addInitScript(({ id, token }) => sessionStorage.setItem(`wip:checkout:${id}`, token), { id, token });
    const retryLegal = { ...legal, manifest_sha256: 'd'.repeat(64) };
    handle(async (url) => url.pathname.endsWith('/retry') ? { json: receipt('open', { payment_id: secondId, checkout_token: secondToken }) } : { json: receipt('failed', { legal: null, retry_legal: retryLegal }) });
    await page.goto(`${origin}/nl/checkout?payment_id=${id}`);
    for (const name of ['retry_accepted_business_order', 'retry_accepted_terms', 'retry_accepted_recurring_payment']) await page.locator(`[name=${name}]`).check();
    await page.getByRole('button', { name: 'Betaling opnieuw starten' }).click(); await page.waitForURL(/www\.mollie\.com/);
    const retry = requests.find(item => item.path.endsWith('/retry'));
    assert.equal(retry.body.accepted_legal_digest, retryLegal.manifest_sha256); assert.equal(retry.body.accepted_business_order, true);
    assert.equal(retry.headers['x-checkout-token'], token);
  });
  await run('optional analytics need explicit choice and withdrawal removes reachable legacy identifiers', async ({ page, context, analytics }) => {
    await context.clearCookies();
    await context.addCookies([{ name: '_ga_76WG0RRTNN', value: 'historical-fixture', domain: '.weldinspectpro.com', path: '/', secure: true }]);
    await page.goto(`${origin}/cookies`);
    await page.waitForTimeout(2000);
    assert.equal(analytics.length, 0);
    assert.equal(await page.evaluate(() => localStorage.getItem('wip_visitor')), null);
    assert.equal((await context.cookies()).some(cookie => cookie.name.startsWith('_ga')), false);
    await page.locator('[data-privacy-choice=accept]').click();
    await page.waitForTimeout(2000);
    assert.equal(analytics.length, 1);
    assert.equal(analytics[0].headers['x-wip-analytics-consent'], 'v1');
    const choice = (await context.cookies()).find(cookie => cookie.name === 'wip_privacy_choice');
    assert.equal(choice.value, 'v1.accept'); assert.equal(choice.secure, true); assert.equal(choice.sameSite, 'Lax');
    assert.ok(choice.expires - Date.now() / 1000 > 179 * 86400 && choice.expires - Date.now() / 1000 <= 180 * 86400);
    await page.locator('[data-privacy-choice=reject]').click();
    assert.equal(await page.evaluate(() => localStorage.getItem('wip_visitor')), null);
    await page.reload(); await page.waitForTimeout(2000);
    assert.equal(analytics.length, 1);
    assert.equal((await context.cookies()).find(cookie => cookie.name === 'wip_privacy_choice').value, 'v1.reject');
  });
  await run('legal documents remain readable on mobile and preserve downloadable version links', async ({ page }) => {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ['/terms', '/dpa', '/cookies', '/legal/versions/2026-12-03.1/terms.html']) {
        await page.goto(origin + path);
        assert.equal(await page.locator('h1').count(), 1, path);
        assert.equal(await page.locator('html').getAttribute('lang'), 'nl', path);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `${path} at ${width}px`);
        const download = page.locator('a[download]').filter({ hasText: /voorwaarden, DPA en bijlagen/ });
        assert.equal(await download.count(), 1, path);
        assert.ok((await download.getAttribute('href')).endsWith('/legal/versions/2026-12-03.1/weldinspectpro-contract-2026-12-03.1.txt'));
      }
    }
  });
  await browser.close();
  const output = process.env.WIP_TEST_RESULTS || path.join(root, 'test-results', 'checkout-flow.json'); fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, JSON.stringify({ transport: 'All HTTP and provider calls mocked; no actual payment or email', designRoot: design, results }, null, 2) + '\n');
  console.log(JSON.stringify({ cases: results.length, passed: results.filter(r => r.result === 'PASS').length, failed: results.filter(r => r.result === 'FAIL').length, output }));
  if (results.some(r => r.result === 'FAIL')) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
