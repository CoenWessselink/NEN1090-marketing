/* Language and checkout continuity against the integrated, unmodified runtime.
   Every HTTP request is fulfilled by this harness: no real account, payment,
   email, provider request or Cloudflare authentication is performed.
   WIP_DESIGN_ROOT may point at an integrated release directory. */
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
const paymentId = 'c3b625bd-9bea-4e29-aa58-36c87e7f2812';
const checkoutToken = 'a'.repeat(64);
const fixturePassword = 'OnlyFixture9!Alpha';
const supported = ['nl', 'de', 'en'];
const text = {
  nl: { heading: 'Uw abonnement afronden.', first: 'Voornaam', password: 'Wachtwoord', plan: 'Jaarlijks', period: 'jaar', seats: '3 gebruikers', card: 'Creditcard', resume: 'Dezelfde aanvraag hervatten', retry: 'Betaling opnieuw starten', account: 'Naar mijn account', status: 'Controleer je betaalstatus', noReceipt: /Open de betaalstatus in dezelfde browser/, noConfirmation: /Deze pagina bevestigt geen betaling/, passwordError: /hoofdletter.*kleine letter.*cijfer.*speciaal/, pending: /Uw betaling is bevestigd\. Uw abonnement wordt nog ingericht/, ready: /Uw betaling is bevestigd en uw abonnement is ingericht/, canceled: /Deze betaalpoging is niet afgerond/, exists: /Dit e-mailadres heeft al een account/, uncertain: /De betaalopdracht is nog niet bevestigd/ },
  de: { heading: 'Ihr Abonnement abschließen.', first: 'Vorname', password: 'Passwort', plan: 'Jährlich', period: 'Jahr', seats: '3 Benutzer', card: 'Kreditkarte', resume: 'Dieselbe Anfrage fortsetzen', retry: 'Zahlung erneut versuchen', account: 'Zu meinem Konto', status: 'Prüfen Sie Ihren Zahlungsstatus', noReceipt: /Öffnen Sie den Zahlungsstatus in demselben Browser/, noConfirmation: /Diese Seite bestätigt keine Zahlung/, passwordError: /Großbuchstaben.*Kleinbuchstaben.*Zahl.*Sonderzeichen/, pending: /Ihre Zahlung ist bestätigt\. Ihr Abonnement wird noch eingerichtet/, ready: /Ihre Zahlung ist bestätigt und Ihr Abonnement ist eingerichtet/, canceled: /Dieser Zahlungsversuch wurde nicht abgeschlossen/, exists: /Zu dieser E-Mail-Adresse besteht bereits ein Konto/, uncertain: /Die Zahlungsanfrage wurde noch nicht bestätigt/ },
  en: { heading: 'Complete your subscription.', first: 'First name', password: 'Password', plan: 'Yearly', period: 'year', seats: '3 users', card: 'Card', resume: 'Resume the same request', retry: 'Retry payment', account: 'Go to my account', status: 'Check your payment status', noReceipt: /Open the payment status in the same browser/, noConfirmation: /This page does not confirm a payment/, passwordError: /uppercase letter.*lowercase letter.*number.*special character/, pending: /Your payment is confirmed\. Your subscription is still being set up/, ready: /Your payment is confirmed and your subscription is ready/, canceled: /This payment attempt did not complete/, exists: /This email already has an account/, uncertain: /The payment request has not been confirmed yet/ },
};
const normalise = value => String(value).replace(/\s+/g, ' ').trim();
const money = (language, cents) => normalise(new Intl.NumberFormat({ nl: 'nl-NL', de: 'de-DE', en: 'en-GB' }[language], { style: 'currency', currency: 'EUR' }).format(cents / 100));
function quote(seats = 3, cycle = 'yearly') {
  const unit = cycle === 'monthly' ? 5900 : 59290, total = unit * seats, net = Math.round(total / 1.21);
  return { ok: true, seats, billing_cycle: cycle, plan_code: 'professional', plan_name: 'Professional', unit_amount_cents: Math.round(unit / 1.21), unit_gross_cents: unit, subtotal_cents: net, vat_percent: 21, vat_cents: total - net, total_cents: total, currency: 'EUR', terms_url: legal.documents.find(document => document.id === 'terms').url, legal, checkout_configured: true, provider_mode: 'live' };
}
function receipt(status = 'canceled', extra = {}) {
  return { ok: true, payment_id: paymentId, checkout_token: checkoutToken, status, amount_cents: 177870, currency: 'EUR', seats: 3, billing_cycle: 'yearly', checkout_url: 'https://www.mollie.com/checkout/select-method/fixture', payment_confirmed: false, provider_subscription_ready: false, provider_mode: 'live', can_retry: ['canceled', 'failed', 'expired'].includes(status), legal, pricing: quote(), login_url: 'https://app.weldinspectpro.com/login', ...extra };
}
function methods() {
  return { ok: true, available: true, provider_mode: 'live', methods: [{ id: 'ideal', name: 'iDEAL', recurring_method: 'directdebit' }, { id: 'creditcard', name: 'Creditcard', recurring_method: 'creditcard' }], recurring_methods: [{ id: 'directdebit', name: 'SEPA-incasso' }] };
}

(async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || (fs.existsSync('/tmp/chromium') ? '/tmp/chromium' : undefined);
  const browser = await playwright.chromium.launch({ headless: true, executablePath, args: ['--no-sandbox'] });
  const results = [];
  async function run(name, fn) {
    if (process.env.WIP_TEST_FILTER && !name.includes(process.env.WIP_TEST_FILTER)) return;
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
    await context.addCookies([{ name: 'wip_privacy_choice', value: 'v1.reject', domain: 'weldinspectpro.com', path: '/', secure: true, sameSite: 'Lax' }]);
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const requests = [], errors = [], external = [], analytics = [], unexpectedApis = [], missingResources = [];
    page.on('pageerror', error => errors.push(error.message));
    const fallback = async (url) => {
      if (url.pathname.endsWith('/public-quote')) return { json: quote(Number(url.searchParams.get('seats') || 3), url.searchParams.get('billing_cycle') || 'yearly') };
      if (url.pathname.endsWith('/payment-methods')) return { json: methods() };
      unexpectedApis.push(url.pathname);
      return { status: 501, json: { ok: false, detail: { code: 'UNEXPECTED_FIXTURE_REQUEST' } } };
    };
    let handler = fallback;
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      if (url.origin !== origin) {
        external.push(url.href);
        return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Intercepted external fixture</title><h1>Intercepted external fixture</h1>' });
      }
      if (url.pathname.startsWith('/api/')) {
        if (url.pathname === '/api/v1/analytics/events') { analytics.push({ headers: request.headers(), body: request.postDataJSON() }); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
        const record = { method: request.method(), path: url.pathname, url, headers: request.headers(), body: request.postDataJSON() };
        requests.push(record);
        const response = await handler(url, record);
        if (response.abort) return route.abort('failed');
        return route.fulfill({ status: response.status || 200, contentType: 'application/json', body: JSON.stringify(response.json) });
      }
      const pathname = decodeURIComponent(url.pathname).replace(/^\//, '') || 'index.html';
      const file = [pathname, pathname + '.html', pathname.replace(/\/$/, '') + '/index.html'].map(candidate => path.resolve(design, candidate)).find(candidate => candidate.startsWith(design + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile());
      if (!file) { missingResources.push(url.pathname); return route.fulfill({ status: 404, body: 'Fixture resource not found' }); }
      const type = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2' }[path.extname(file)] || 'application/octet-stream';
      return route.fulfill({ status: 200, contentType: type, body: fs.readFileSync(file) });
    });
    try {
      await fn({ page, context, requests, external, analytics, fallback, handle: value => { handler = value; } });
      assert.deepEqual(errors, [], 'Browser runtime errors');
      assert.deepEqual(unexpectedApis, [], 'Every transactional API request must be explicitly understood by its fixture');
      assert.deepEqual(missingResources, [], 'Integrated pages must not request missing owned assets');
      results.push({ name, result: 'PASS' });
      console.log('PASS', name);
    } catch (error) {
      results.push({ name, result: 'FAIL', message: error.message, errors, unexpectedApis, missingResources });
      console.error('FAIL', name, error.message);
    } finally { await context.close(); }
  }
  async function openCheckout(page, route = '/nl/checkout', query = 'cycle=yearly&seats=3') {
    await page.goto(`${origin}${route}?${query}`);
    await page.waitForFunction(() => window.WIPLanguage && document.querySelector('[data-checkout-fields]')?.disabled === false);
    await page.locator('[data-payment-method="creditcard"]').waitFor();
  }
  async function switchTo(page, language) {
    const control = page.locator('[data-wip-language]:visible').first();
    const needsMenu = !(await control.isVisible());
    if (needsMenu) await page.locator('.menu-button').click();
    await control.selectOption(language);
    await page.waitForFunction(language => document.documentElement.lang === language, language);
    if (needsMenu) await page.locator('.menu-button').click();
  }
  async function assertLocale(page, language) {
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    assert.equal(await page.locator('[data-wip-language]').first().inputValue(), language);
    assert.equal(await page.locator('h1').innerText(), text[language].heading);
    assert.equal(await page.locator('[name=first_name]').getAttribute('aria-label'), text[language].first);
    assert.equal(await page.locator('[name=password]').getAttribute('aria-label'), text[language].password);
    assert.equal(await page.locator('[data-plan-label]').first().innerText(), text[language].plan);
    assert.equal(await page.locator('[data-recurring-cycle]').first().innerText(), text[language].period);
    assert.equal(await page.locator('[data-seat-label]').first().innerText(), text[language].seats);
    for (const price of await page.locator('[data-price-total]').allTextContents()) assert.equal(normalise(price), money(language, 177870));
  }
  async function assertLegalDisplay(page, language) {
    const details = page.locator('[data-checkout-legal]');
    assert.equal(await details.isVisible(), true);
    assert.match(await details.locator('strong').innerText(), { nl: /^Afspraken bij deze bestelling/, en: /^Terms for this order/, de: /^Vereinbarungen zu dieser Bestellung/ }[language]);
    assert.ok((await details.locator('strong').innerText()).includes(legal.version));
    for (const document of legal.documents) {
      const link = details.locator(`a[href="${document.url}"]`);
      assert.equal(await link.count(), 1, 'The immutable document URL stays exact');
      assert.equal(await link.innerText(), document.title, 'The original contract title is retained');
      assert.equal(await details.locator(`a[download][href="${document.download_url}"]`).count(), 1);
    }
    assert.match(await page.locator('[name=accepted_business_order]').locator('..').innerText(), { nl: /Ik bestel voor beroep of bedrijf/, en: /I am ordering for business purposes/, de: /Ich bestelle für berufliche oder geschäftliche Zwecke/ }[language]);
  }
  async function fill(page) {
    // Values intentionally equal translated UI labels: customer input must stay verbatim.
    const values = { first_name: 'Opslaan', last_name: 'Übersicht', email: 'language-buyer@example.invalid', password: fixturePassword, legal_name: 'Overzicht', street: 'Planning', house_number: '3', postal_code: '1000AA', city: 'Inspecties' };
    for (const [name, value] of Object.entries(values)) await page.locator(`[name="${name}"]`).fill(value);
    await page.locator('[name=country]').selectOption('DE');
    await page.locator('[name=accepted_business_order]').check();
    await page.locator('[name=accepted_terms]').check();
    await page.locator('[name=accepted_direct_debit]').check();
    return values;
  }
  async function formState(page) {
    return page.locator('[data-checkout-form]').evaluate(form => [...form.querySelectorAll('input,select,textarea')].map(element => ({ name: element.name, value: element.value, checked: element.checked, disabled: element.disabled })));
  }
  function assertLogin(raw, language, destination = 'billing', expectedPayment = null, expectedCycle = 'yearly') {
    const url = new URL(raw, origin);
    assert.equal(url.origin + url.pathname, 'https://app.weldinspectpro.com/login');
    assert.equal(url.searchParams.get('lang'), language);
    const next = new URL(url.searchParams.get('next'), url.origin);
    assert.equal(next.origin, url.origin);
    assert.equal(next.pathname, '/' + destination);
    assert.equal(next.searchParams.get('lang'), language);
    if (destination === 'billing') {
      assert.equal(next.searchParams.get('billing_cycle'), expectedCycle);
      assert.equal(next.searchParams.get('seats'), '3');
      if (expectedPayment) assert.equal(next.searchParams.get('payment_id'), expectedPayment);
    }
    assert.doesNotMatch(url.href, /checkout_token|OnlyFixture|language-buyer|%40/);
  }
  async function seedReceipt(context) {
    await context.addInitScript(({ paymentId, checkoutToken }) => sessionStorage.setItem(`wip:checkout:${paymentId}`, checkoutToken), { paymentId, checkoutToken });
  }

  for (const language of supported) await run(`${language}: three yearly seats show translated prices, methods and login intent`, async ({ page, requests }) => {
    await openCheckout(page, `/${language}/checkout`);
    await assertLocale(page, language);
    await assertLegalDisplay(page, language);
    assert.equal(await page.locator('[data-plan=yearly]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('[name=seats]').inputValue(), '3');
    assert.equal(await page.locator('[name=billing_cycle]').inputValue(), 'yearly');
    assert.equal(await page.locator('[data-payment-method=creditcard] span').innerText(), text[language].card);
    assertLogin(await page.locator('.checkout-login').getAttribute('href'), language);
    const pricing = requests.find(request => request.path.endsWith('/public-quote'));
    assert.equal(pricing.url.searchParams.get('seats'), '3');
    assert.equal(pricing.url.searchParams.get('billing_cycle'), 'yearly');
    assert.equal(requests.find(request => request.path.endsWith('/payment-methods')).url.searchParams.get('amount_cents'), '177870');
    assert.equal(requests.some(request => request.method === 'POST'), false);
    assert.equal(await page.locator('[name=accepted_business_order]').isChecked(), false);
    assert.equal(await page.locator('[name=accepted_terms]').isChecked(), false);
    assert.equal(await page.locator('[name=accepted_direct_debit]').isChecked(), false);
  });

  for (const source of supported) await run(`${source}: in-place language changes preserve all fields, password, consents and selection`, async ({ page, requests }) => {
    await openCheckout(page, `/${source}/checkout`);
    const values = await fill(page), before = await formState(page), initialRequestCount = requests.length;
    const navigationMarker = await page.evaluate(() => (window.__languageDocumentMarker = crypto.randomUUID()));
    for (const language of supported) {
      await switchTo(page, language);
      await assertLocale(page, language);
      await assertLegalDisplay(page, language);
      assert.deepEqual(await formState(page), before, 'All customer values, password and consents must survive an in-place switch');
      assert.equal(await page.evaluate(() => window.__languageDocumentMarker), navigationMarker, 'A language switch must not reload the checkout document');
      assert.equal(await page.locator('[data-payment-method=creditcard] span').innerText(), text[language].card);
      assert.equal(await page.locator('[name=legal_name]').inputValue(), values.legal_name);
      assertLogin(await page.locator('.checkout-login').getAttribute('href'), language);
      const url = new URL(page.url());
      assert.equal(url.searchParams.get('lang'), language);
      assert.equal(url.searchParams.get('cycle'), 'yearly');
      assert.equal(url.searchParams.get('seats'), '3');
      assert.equal(await page.evaluate(() => localStorage.getItem('wip_language')), language);
      assert.equal(requests.length, initialRequestCount, 'A language switch must not re-quote or reset consent');
    }
  });

  const precedence = [
    { name: 'query overrides route, cookie and local storage', route: '/nl/checkout', query: 'lang=de&cycle=yearly&seats=3', cookie: 'en', stored: 'nl', selected: 'de' },
    { name: 'explicit language route overrides stored preference', route: '/de/checkout', cookie: 'en', stored: 'nl', selected: 'de' },
    { name: 'shared domain cookie restores a language on the unprefixed checkout', route: '/checkout', cookie: 'de', stored: 'en', selected: 'de' },
    { name: 'local storage restores a language without a cookie', route: '/checkout', stored: 'nl', selected: 'nl' },
    { name: 'invalid language cannot replace the saved preference', route: '/checkout', query: 'lang=invalid&cycle=yearly&seats=3', stored: 'de', selected: 'de' },
  ];
  for (const example of precedence) await run(example.name, async ({ page, context }) => {
    if (example.cookie) await context.addCookies([{ name: 'wip_language', value: example.cookie, domain: '.weldinspectpro.com', path: '/', secure: true, sameSite: 'Lax' }]);
    if (example.stored) await context.addInitScript(language => localStorage.setItem('wip_language', language), example.stored);
    await openCheckout(page, example.route, example.query);
    await assertLocale(page, example.selected);
    assertLogin(await page.locator('.checkout-login').getAttribute('href'), example.selected);
    assert.equal(await page.evaluate(() => localStorage.getItem('wip_language')), example.selected);
    const appCookie = (await context.cookies('https://app.weldinspectpro.com')).find(cookie => cookie.name === 'wip_language');
    assert.equal(appCookie?.value, example.selected);
    assert.equal(appCookie?.domain, '.weldinspectpro.com');
  });

  await run('password validation follows each in-place language without sending checkout', async ({ page, requests }) => {
    await openCheckout(page);
    await fill(page);
    await page.locator('[name=password]').fill('longpasswordwithoutnumber');
    for (const language of supported) {
      await switchTo(page, language);
      await page.locator('[type=submit]').click();
      assert.match(await page.locator('[name=password]').evaluate(input => input.validationMessage), text[language].passwordError);
      assert.equal(await page.locator('[name=password]').inputValue(), 'longpasswordwithoutnumber');
      assert.equal(requests.some(request => request.method === 'POST'), false);
    }
  });

  await run('existing-account response and login next update together after switching language', async ({ page, requests, handle, fallback }) => {
    handle(async (url, request) => url.pathname.endsWith('/public-checkout') ? { status: 409, json: { detail: { code: 'ACCOUNT_EXISTS_SIGN_IN' } } } : fallback(url, request));
    await openCheckout(page, '/de/checkout');
    await fill(page);
    await switchTo(page, 'en');
    await page.locator('[type=submit]').click();
    await page.locator('[data-payment-status] a[href*="/login"]').waitFor();
    for (const language of ['en', 'nl', 'de']) {
      await switchTo(page, language);
      assert.match(await page.locator('[data-payment-status]').innerText(), text[language].exists);
      assertLogin(await page.locator('[data-payment-status] a[href*="/login"]').getAttribute('href'), language);
      assertLogin(await page.locator('.checkout-login').getAttribute('href'), language);
    }
    const posts = requests.filter(request => request.path.endsWith('/public-checkout'));
    assert.equal(posts.length, 1);
    assert.equal(posts[0].body.language, 'en');
    assert.equal(posts[0].body.seats, 3);
    assert.equal(posts[0].body.billing_cycle, 'yearly');
    assert.equal(posts[0].body.account.password, fixturePassword);
    assert.equal(posts[0].body.company.legal_name, 'Overzicht');
    assert.equal(posts[0].body.accepted_business_order, true);
    assert.equal(posts[0].body.accepted_legal_version, legal.version);
    assert.equal(posts[0].body.accepted_legal_digest, legalDigest);
  });

  await run('uncertain checkout language changes retain the exact request and idempotency key', async ({ page, requests, handle, fallback, external }) => {
    let posts = 0;
    handle(async (url, request) => {
      if (!url.pathname.endsWith('/public-checkout')) return fallback(url, request);
      if (++posts === 1) return { abort: true };
      if (posts === 2) return { status: 502, json: { detail: { code: 'PROVIDER_RESPONSE_UNCONFIRMED', payment_id: paymentId, checkout_token: checkoutToken } } };
      return { json: receipt() };
    });
    await openCheckout(page, '/de/checkout');
    await fill(page);
    await page.locator('[type=submit]').click();
    await page.getByRole('button', { name: text.de.resume, exact: true }).waitFor();
    assert.match(await page.locator('[data-payment-status]').innerText(), text.de.uncertain);
    await switchTo(page, 'en');
    assert.equal(requests.filter(request => request.path.endsWith('/public-checkout')).length, 1);
    assert.match(await page.locator('[data-payment-status]').innerText(), text.en.uncertain);
    await page.getByRole('button', { name: text.en.resume, exact: true }).click();
    await page.waitForURL(new RegExp(`payment_id=${paymentId}`));
    await page.getByRole('button', { name: text.en.resume, exact: true }).waitFor();
    const referenceLabels = { nl: 'Betaalreferentie', en: 'Payment reference', de: 'Zahlungsreferenz' };
    for (const language of ['en', 'de', 'nl']) {
      await switchTo(page, language);
      assert.equal(await page.locator('[data-payment-status] p').filter({ hasText: paymentId }).innerText(), `${referenceLabels[language]}: ${paymentId}`);
      assert.equal(await page.evaluate(id => sessionStorage.getItem(`wip:checkout:${id}`), paymentId), checkoutToken, 'The same private receipt is retained across language changes');
      assert.equal(requests.filter(request => request.path.endsWith('/public-checkout')).length, 2);
      assert.doesNotMatch(page.url(), /checkout_token|OnlyFixture|language-buyer/);
    }
    await page.getByRole('button', { name: text.nl.resume, exact: true }).click();
    await page.getByRole('button', { name: text.nl.retry, exact: true }).waitFor();
    const sent = requests.filter(request => request.path.endsWith('/public-checkout'));
    assert.equal(sent.length, 3);
    assert.deepEqual(sent[0].body, sent[1].body);
    assert.deepEqual(sent[1].body, sent[2].body);
    assert.equal(sent[0].body.language, 'de');
    assert.equal(sent[0].body.seats, 3);
    assert.equal(sent[0].body.billing_cycle, 'yearly');
    assert.equal(sent[0].body.expected_total_cents, 177870);
    assert.equal(sent[0].body.accepted_legal_version, legal.version);
    assert.equal(sent[0].body.accepted_legal_digest, legalDigest);
    assert.equal(await page.locator('[name=password]').inputValue(), '');
    assert.deepEqual(external, []);
  });

  await run('saving and reloading a receipt preserves explicit language over an older route prefix', async ({ page, requests, handle, fallback }) => {
    handle(async (url, request) => url.pathname.endsWith('/public-checkout') || url.pathname.includes('/public-payment-status/') ? { json: receipt() } : fallback(url, request));
    await openCheckout(page, '/nl/checkout', 'cycle=yearly&seats=3&lang=de');
    await fill(page);
    await page.locator('[type=submit]').click();
    await page.getByRole('button', { name: text.de.retry, exact: true }).waitFor();
    assert.doesNotMatch(page.url(), /checkout_token|OnlyFixture|language-buyer/);
    await page.reload();
    await page.locator('[name=retry_accepted_terms]').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'de', 'Saving a receipt must not discard an explicit lang in favour of an older URL prefix');
    assert.match(await page.locator('[data-payment-status]').innerText(), text.de.canceled);
    assert.equal(requests.filter(request => request.path.endsWith('/public-checkout')).length, 1);
  });

  await run('restored canceled receipt uses its authoritative seats and cycle in the login next', async ({ page, context, handle }) => {
    await seedReceipt(context);
    handle(async () => ({ json: receipt() }));
    await page.goto(`${origin}/de/checkout?payment_id=${paymentId}&lang=de`);
    await page.locator('[name=retry_accepted_terms]').waitFor();
    await assertLocale(page, 'de');
    assertLogin(await page.locator('.checkout-login').getAttribute('href'), 'de', 'billing', paymentId);
  });

  await run('restored monthly receipt replaces the default yearly cycle in the login next', async ({ page, context, handle }) => {
    await seedReceipt(context);
    handle(async () => ({ json: receipt('canceled', { billing_cycle: 'monthly', amount_cents: 17700, pricing: quote(3, 'monthly') }) }));
    await page.goto(`${origin}/de/checkout?payment_id=${paymentId}&lang=de`);
    await page.locator('[name=retry_accepted_terms]').waitFor();
    assert.equal(await page.locator('[data-plan-label]').first().innerText(), 'Monatlich');
    assert.equal(normalise(await page.locator('[data-price-total]').first().innerText()), money('de', 17700));
    assertLogin(await page.locator('.checkout-login').getAttribute('href'), 'de', 'billing', paymentId, 'monthly');
  });

  await run('canceled-payment consent and retry amount survive language changes without a new signup', async ({ page, context, requests, handle }) => {
    await seedReceipt(context);
    handle(async url => ({ json: url.pathname.endsWith('/retry') ? receipt('open') : receipt() }));
    await page.goto(`${origin}/de/checkout?payment_id=${paymentId}&lang=de&seats=3&cycle=yearly`);
    await page.locator('[name=retry_accepted_terms]').waitFor();
    await page.getByRole('button', { name: text.de.retry, exact: true }).click();
    assert.equal(requests.some(request => request.path.endsWith('/retry')), false);
    await page.locator('[name=retry_accepted_terms]').check();
    await page.locator('[name=retry_accepted_recurring_payment]').check();
    await page.getByRole('button', { name: text.de.retry, exact: true }).click();
    assert.equal(requests.some(request => request.path.endsWith('/retry')), false, 'Business authorisation is independently required on a retry');
    await page.locator('[name=retry_accepted_business_order]').check();
    for (const language of ['en', 'nl', 'de']) {
      await switchTo(page, language);
      assert.match(await page.locator('[data-payment-status]').innerText(), text[language].canceled);
      assert.equal(await page.locator('[name=retry_accepted_terms]').isChecked(), true);
      assert.equal(await page.locator('[name=retry_accepted_recurring_payment]').isChecked(), true);
      assert.equal(await page.locator('[name=retry_accepted_business_order]').isChecked(), true);
      const consent = normalise(await page.locator('[name=retry_accepted_recurring_payment]').locator('..').innerText());
      assert.ok(consent.includes(money(language, 177870)), 'Consent follows the locale without changing the amount');
      assert.ok(consent.includes(text[language].period));
    }
    await page.getByRole('button', { name: text.de.retry, exact: true }).click();
    await page.waitForURL(/www\.mollie\.com/);
    const retry = requests.find(request => request.path.endsWith('/retry'));
    assert.equal(retry.headers['x-checkout-token'], checkoutToken);
    assert.equal(retry.body.language, 'de');
    assert.equal(retry.body.expected_total_cents, 177870);
    assert.equal(retry.body.accepted_terms, true);
    assert.equal(retry.body.accepted_recurring_payment, true);
    assert.equal(retry.body.accepted_business_order, true);
    assert.equal(retry.body.accepted_legal_version, legal.version);
    assert.equal(retry.body.accepted_legal_digest, legalDigest);
    assert.equal(retry.body.account, undefined);
    assert.equal(requests.some(request => request.path.endsWith('/public-checkout')), false);
  });

  await run('confirmed payment and pending subscription stay distinct and localized', async ({ page, context, requests, handle }) => {
    await seedReceipt(context);
    handle(async () => ({ json: receipt('paid', { payment_confirmed: true, provider_subscription_ready: false, can_retry: false }) }));
    await page.goto(`${origin}/de/checkout?payment_id=${paymentId}&lang=de`);
    await page.locator('[data-payment-status] a[href*="/login"]').waitFor();
    for (const language of supported) {
      await switchTo(page, language);
      assert.match(await page.locator('[data-payment-status]').innerText(), text[language].pending);
      assert.doesNotMatch(await page.locator('[data-payment-status]').innerText(), text[language].ready);
      assertLogin(await page.locator('[data-payment-status] a[href*="/login"]').getAttribute('href'), language, 'dashboard');
      assert.equal(await page.locator('[name=retry_accepted_terms]').count(), 0);
    }
    assert.equal(requests.some(request => request.path.endsWith('/retry') || request.path.endsWith('/public-checkout')), false);
  });

  await run('ready subscription returns to the owned account with the selected language', async ({ page, context, requests, handle }) => {
    await seedReceipt(context);
    handle(async () => ({ json: receipt('paid', { payment_confirmed: true, provider_subscription_ready: true, login_url: 'https://evil.invalid/login', can_retry: false }) }));
    await page.goto(`${origin}/de/checkout?payment_id=${paymentId}&lang=de`);
    await page.locator('[data-payment-status].success').waitFor();
    for (const language of supported) {
      await switchTo(page, language);
      assert.match(await page.locator('[data-payment-status]').innerText(), text[language].ready);
      assertLogin(await page.locator('[data-payment-status] a[href*="/login"]').getAttribute('href'), language, 'dashboard');
      assert.equal(await page.locator('[name=retry_accepted_terms]').count(), 0);
    }
    assert.equal(requests.some(request => request.path.endsWith('/retry') || request.path.endsWith('/public-checkout')), false);
  });

  for (const language of supported) await run(`${language}: legacy success URL alone never confirms a payment`, async ({ page, requests }) => {
    await page.goto(`${origin}/nl/betaling-gelukt?lang=${language}&success=true&status=paid`);
    await page.locator('[data-wip-language]').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    assert.equal(await page.locator('h1').innerText(), text[language].status);
    assert.match(await page.locator('main').innerText(), text[language].noConfirmation);
    assert.doesNotMatch(await page.locator('main').innerText(), /Betaling gelukt|Payment successful|Zahlung erfolgreich|Your payment is confirmed|Ihre Zahlung ist bestätigt/);
    const login = new URL(await page.locator('main a[href*="app.weldinspectpro.com/login"]').getAttribute('href'));
    assert.equal(login.searchParams.get('lang'), language);
    assert.equal(requests.length, 0);
  });

  for (const language of supported) await run(`${language}: legacy receipt return preserves language and never trusts a paid query`, async ({ page, requests }) => {
    await page.goto(`${origin}/nl/betaling-gelukt?lang=${language}&payment_id=${paymentId}&success=true&status=paid`);
    await page.waitForURL(new RegExp(`/${language}/checkout/\\?`));
    await page.locator('[data-payment-status] a[href*="/login"]').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    assert.equal(new URL(page.url()).searchParams.get('lang'), language);
    assert.match(await page.locator('[data-payment-status]').innerText(), text[language].noReceipt);
    assert.equal(await page.locator('[data-payment-status].success').count(), 0);
    assert.equal(requests.length, 0, 'No private receipt token means no status lookup or paid confirmation');
  });

  await run('all checkout languages fit 390px and retain usable controls while switching', async ({ page, requests }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openCheckout(page);
    await fill(page);
    const state = await formState(page);
    for (const language of supported) {
      await switchTo(page, language);
      await assertLocale(page, language);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${language}: no horizontal page overflow at 390px`);
      for (const selector of ['[data-wip-language]', '[name=password]', '[name=legal_name]', '.checkout-pay', '[data-seat-plus]']) {
        const bounds = await page.locator(selector).first().boundingBox();
        assert.ok(bounds && bounds.x >= -1 && bounds.x + bounds.width <= 391, `${language}: ${selector} remains within the viewport`);
      }
      assert.deepEqual(await formState(page), state);
    }
    assert.equal(requests.some(request => request.method === 'POST'), false);
  });

  const pages = {
    nl: ['/nl/', '/nl/prijzen', 'Start de interactieve demo', 'Demo zonder account'],
    de: ['/de/', '/de/pricing', 'Interaktive Demo starten', 'Demo ohne Konto'],
    en: ['/', '/pricing', 'Start the interactive demo', 'No account needed for the demo']
  };
  for (const language of supported) {
    await run(`${language}: product demo and trial are distinct in the home hero`, async ({ page, requests }) => {
      await page.goto(origin + pages[language][0]);
      const demo = page.locator('.hero-actions [data-interactive-demo]');
      for (const width of [320, 390, 930, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        const bounds = await demo.boundingBox();
        assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width && bounds.y + bounds.height < 844);
      }
      for (const selected of [language, ...supported.filter(item => item !== language)]) {
        if (selected !== language) await switchTo(page, selected);
        assert.equal(await demo.innerText(), pages[selected][2]);
        assert.equal(await demo.getAttribute('href'), `https://app.weldinspectpro.com/demo/?lang=${selected}`);
        assert.equal(await page.locator('[data-demo-note]').innerText(), pages[selected][3]);
        assert.equal(new URL(await page.locator('.hero-actions a[href*="trial"]').getAttribute('href'), origin).searchParams.get('lang'), selected);
      }
      await page.locator('.hero-links [href="#product-film"]').click();
      assert.equal(await page.locator('details.product-video').evaluate(node => node.open), true);
      assert.equal(requests.length, 0);
    });

    await run(`${language}: team estimate matches the selected checkout without submitting`, async ({ page, requests }) => {
      await page.goto(origin + pages[language][1]);
      const seats = page.locator('#team-size');
      const cards = page.locator('.pricing-card a[href*="checkout"]');
      const totals = page.locator('.team-prices dd');
      assert.equal(await seats.inputValue(), '1');
      assert.ok(await page.locator('[data-less]').isDisabled());
      for (const invalid of ['', '0', '1.5', '1001']) {
        await seats.fill(invalid);
        assert.equal(await seats.getAttribute('aria-invalid'), 'true');
        assert.equal(await cards.count(), 0, 'Invalid input cannot leave an older checkout link active');
        assert.deepEqual(await totals.allTextContents(), ['—', '—', '—']);
      }
      await seats.fill('1000');
      assert.ok(await page.locator('[data-more]').isDisabled());
      // Exercise the default stack and the wider Linux fallback used in CI.
      // Let responsive media queries and fonts settle after each resize.
      for (const font of ['', '"DejaVu Sans", sans-serif']) {
        await page.evaluate(font => { document.documentElement.style.fontFamily = font; }, font);
        for (const width of [320, 390, 820, 930, 1440]) {
          await page.setViewportSize({ width, height: 844 });
          const measured = await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            return { viewport: innerWidth, content: document.documentElement.scrollWidth };
          });
          assert.equal(measured.viewport, width);
          assert.ok(measured.content <= measured.viewport + 1,
            `${language}: ${font || 'default'} pricing content is ${measured.content}px wide at ${width}px`);
        }
      }
      await page.evaluate(() => document.documentElement.style.removeProperty('font-family'));
      await seats.fill('4');
      await page.reload();
      assert.equal(await seats.inputValue(), '4');
      await page.locator('[data-more]').click();
      for (const selected of [...supported.filter(item => item !== language), language]) {
        await switchTo(page, selected);
        assert.equal(await seats.inputValue(), '5');
        assert.deepEqual((await totals.allTextContents()).map(normalise),
          [29500, 296450, 57550].map(cents => money(selected, cents)));
        assert.equal(await cards.count(), 2);
        for (const [index, cycle] of ['monthly', 'yearly'].entries()) {
          const url = new URL(await cards.nth(index).getAttribute('href'), origin);
          assert.equal(url.origin, origin);
          assert.equal(url.searchParams.get('cycle'), cycle);
          assert.equal(url.searchParams.get('seats'), '5');
          assert.equal(url.searchParams.get('lang'), selected);
          assert.ok(!url.searchParams.has('amount'));
        }
      }
      assert.equal(requests.length, 0);
      await cards.nth(1).click();
      await page.locator('[data-payment-method="creditcard"]').waitFor();
      assert.equal(await page.locator('[name=seats]').inputValue(), '5');
      assert.equal(normalise(await page.locator('[data-price-total]').first().innerText()), money(language, 296450));
      await page.locator('[data-seat-3]').click();
      await page.locator('.checkout-back').click();
      await page.locator('#team-size').waitFor();
      assert.equal(await seats.inputValue(), '3');
      assert.equal(new URL(page.url()).searchParams.get('lang'), language);
      assert.ok(requests.every(request => request.method === 'GET'));
    });
  }

  await run('language changes update visible copy, metadata and source-controlled structured data together', async ({ page }) => {
    await page.goto(`${origin}/nl/`);
    await page.locator('[data-wip-language]').first().waitFor();
    const original = fs.readFileSync(path.join(design, 'nl/index.html'), 'utf8');
    const source = await page.evaluate(html => {
      const tree = new DOMParser().parseFromString(html, 'text/html');
      return { title: tree.title, description: tree.querySelector('meta[name=description]').content };
    }, original);
    for (const language of supported) {
      await switchTo(page, language);
      const result = await page.evaluate(source => {
        const schemas = [...document.querySelectorAll('script[type="application/ld+json"]')].map(script => JSON.parse(script.textContent));
        const pages = [];
        const collect = value => { if (Array.isArray(value)) value.forEach(collect); else if (value && typeof value === 'object') { if (value['@type'] === 'WebPage') pages.push(value); Object.values(value).forEach(collect); } };
        schemas.forEach(collect);
        return { title: document.title, expectedTitle: WIPLanguage.t(source.title), description: document.querySelector('meta[name=description]').content, expectedDescription: WIPLanguage.t(source.description), ogTitle: document.querySelector('meta[property="og:title"]').content, ogDescription: document.querySelector('meta[property="og:description"]').content, canonical: document.querySelector('link[rel=canonical]').href, pages };
      }, source);
      assert.equal(result.title, result.expectedTitle);
      assert.equal(result.description, result.expectedDescription);
      assert.equal(result.ogTitle, result.title);
      assert.equal(result.ogDescription, result.description);
      for (const item of result.pages) {
        assert.equal(item.name, result.title);
        assert.equal(item.description, result.description);
        assert.equal(item.inLanguage, language);
        assert.equal(item.url, result.canonical);
      }
    }
  });

  for (const route of ['/terms', '/nl/privacy', '/nl/algemene-voorwaarden']) await run(`${route}: language controls preserve the normative source text`, async ({ page }) => {
    const file = [route.slice(1) + '.html', route.slice(1) + '/index.html'].map(value => path.join(design, value)).find(value => fs.existsSync(value));
    const original = fs.readFileSync(file, 'utf8');
    await page.goto(origin + route + '?lang=de');
    await page.locator('[data-wip-language]').first().waitFor();
    const source = await page.evaluate(html => {
      const tree = new DOMParser().parseFromString(html, 'text/html');
      return { language: tree.documentElement.lang.slice(0, 2), text: tree.querySelector('main').textContent };
    }, original);
    for (const language of supported) {
      await switchTo(page, language);
      assert.equal(await page.locator('main').textContent(), source.text);
      assert.equal(await page.locator('main').getAttribute('lang'), source.language);
      assert.equal(await page.locator('html').getAttribute('lang'), language);
      assert.equal(await page.locator('[data-original-language-note]').isVisible(), true);
    }
  });

  await run('privacy choices and withdrawal remain explicit while all consent controls follow the language', async ({ page, context, analytics }) => {
    await context.clearCookies();
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(`${origin}/nl/?lang=de`);
    const titles = { nl: 'Uw privacykeuze', en: 'Your privacy choice', de: 'Ihre Datenschutzauswahl' };
    const accept = { nl: 'Optionele analyse toestaan', en: 'Allow optional analytics', de: 'Optionale Analysen zulassen' };
    const reject = { nl: 'Optionele analyse weigeren', en: 'Decline optional analytics', de: 'Optionale Analysen ablehnen' };
    const banner = page.locator('[data-privacy-banner]');
    await banner.waitFor();
    for (const language of supported) {
      await switchTo(page, language);
      assert.equal(await banner.locator('h2').innerText(), titles[language]);
      assert.equal(await banner.locator('[data-privacy-choice=accept]').innerText(), accept[language]);
      assert.equal(await banner.locator('[data-privacy-choice=reject]').innerText(), reject[language]);
      assert.equal(await banner.locator('p a').count(), 1, 'Translating the explanation retains its preference link');
      assert.equal(new URL(await banner.locator('p a').getAttribute('href'), origin).searchParams.get('lang'), language);
      assert.equal((await context.cookies()).some(cookie => cookie.name === 'wip_privacy_choice'), false, 'Language choice never grants analytics consent');
      assert.equal(await page.evaluate(() => localStorage.getItem('wip_visitor')), null);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    }
    await page.waitForTimeout(2000); assert.equal(analytics.length, 0);
    await banner.locator('[data-privacy-choice=reject]').click();
    assert.equal((await context.cookies()).find(cookie => cookie.name === 'wip_privacy_choice').value, 'v1.reject');
    await page.goto(`${origin}/cookies?lang=de`);
    const controls = page.locator('[data-privacy-controls]');
    await controls.locator('[data-privacy-choice=accept]').click();
    await page.waitForTimeout(2000);
    assert.equal(analytics.length, 1); assert.equal(analytics[0].headers['x-wip-analytics-consent'], 'v1');
    assert.match(await controls.locator('[data-privacy-state]').innerText(), /Optionale Analysen sind aktiviert/);
    await switchTo(page, 'en');
    assert.match(await controls.locator('[data-privacy-state]').innerText(), /Optional analytics are enabled/);
    await controls.locator('[data-privacy-choice=reject]').click();
    assert.match(await controls.locator('[data-privacy-state]').innerText(), /Optional analytics are disabled/);
    assert.equal(await page.evaluate(() => localStorage.getItem('wip_visitor')), null);
    assert.equal((await context.cookies()).find(cookie => cookie.name === 'wip_privacy_choice').value, 'v1.reject');
  });

  await browser.close();
  const output = process.env.WIP_TEST_RESULTS || path.join(root, 'test-results', 'marketing-languages.json');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify({ transport: 'Every HTTP request intercepted; no real payment, email or authentication', designRoot: design, results }, null, 2) + '\n');
  console.log(JSON.stringify({ cases: results.length, passed: results.filter(result => result.result === 'PASS').length, failed: results.filter(result => result.result === 'FAIL').length, output }));
  if (results.some(result => result.result === 'FAIL')) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
