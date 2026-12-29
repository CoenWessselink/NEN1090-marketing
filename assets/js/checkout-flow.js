(() => {
  'use strict';
  const form = document.querySelector('[data-checkout-form]') || document.getElementById('checkoutForm');
  if (!form || form.dataset.checkoutBound === 'true') return;
  form.dataset.checkoutBound = 'true';
  form.method = 'post';
  form.action = '/api/v1/billing/public-checkout';

  const language = () => window.WIPLanguage?.get() || document.documentElement.lang.slice(0, 2);
  const locale = () => window.WIPLanguage?.locale() || (language() === 'nl' ? 'nl-NL' : language() === 'de' ? 'de-DE' : 'en-GB');
  const say = (dutch, english, german) => window.WIPLanguage?.say(dutch, english, german) || (language() === 'nl' ? dutch : language() === 'de' && german ? german : english);
  const label = (element, value) => window.WIPLanguage ? window.WIPLanguage.bindText(element, value) : element && (element.textContent = typeof value === 'function' ? value() : value);
  const fields = form.querySelector('[data-checkout-fields]');
  const submit = form.querySelector('button[type="submit"]');
  const feedback = form.querySelector('[data-checkout-status]') || document.getElementById('checkoutStatus');
  let panel = form.querySelector('[data-payment-status]');
  if (!panel) {
    panel = document.createElement('section');
    panel.dataset.paymentStatus = '';
    panel.className = 'status-box';
    panel.setAttribute('role', 'status');
    panel.setAttribute('aria-live', 'polite');
    form.prepend(panel);
  }
  panel.hidden = true;
  const field = (name) => form.querySelector(`[name="${name}"]`);
  const passwordInput = field('password');
  function validatePassword() {
    if (!passwordInput) return;
    const password = passwordInput.value;
    const length = Array.from(password).length;
    const valid = length >= 10 && length <= 200 && /\p{Uppercase}/u.test(password) && /\p{Lowercase}/u.test(password) && /[\p{Nd}\p{No}]/u.test(password) && /[^A-Za-z0-9]/.test(password);
    passwordInput.setCustomValidity(!password || valid ? '' : say('Gebruik 10 tot 200 tekens, met een hoofdletter, kleine letter, cijfer en speciaal teken.', 'Use 10 to 200 characters, including an uppercase letter, lowercase letter, number and special character.'));
  }
  passwordInput?.addEventListener('input', validatePassword);
  const text = (selector, value) => document.querySelectorAll(selector).forEach((el) => label(el, value));
  const value = (name, fallback = '') => String(field(name)?.value || fallback).trim();
  const money = (cents) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR' }).format(cents / 100);
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const validToken = (token) => typeof token === 'string' && /^[0-9a-f]{64}$/i.test(token);
  const storageKey = (id) => `wip:checkout:${id}`;
  const preview = window.WIPLanguage?.preview === true;
  const production = ['weldinspectpro.com', 'www.weldinspectpro.com'].includes(location.hostname);
  const params = new URLSearchParams(location.search);
  const requestedCycle = params.get('cycle') || params.get('billing_cycle');
  let cycle = requestedCycle === 'monthly' || requestedCycle === 'yearly' ? requestedCycle : (field('billing_cycle')?.value === 'monthly' ? 'monthly' : 'yearly');
  const requestedSeats = Number(params.get('seats') || field('seats')?.value || 1);
  let seats = Number.isInteger(requestedSeats) ? Math.min(1000, Math.max(1, requestedSeats)) : 1;
  let quote = null;
  let previousQuote = null;
  let quoteSequence = 0;
  let quoteController;
  let receipt = null;
  let lastReceipt = null;
  let attempt = null; // Only memory: may contain the initial password until the receipt is known.
  let busy = false;
  let disposed = false;
  let lifecycleSequence = 0;
  const activeRequests = new Set();
  let pollTimer;
  let pollCount = 0;
  let statusSequence = 0;
  const maxPolls = 8;

  function checkoutStage(stage) {
    document.querySelectorAll('[data-checkout-stage]').forEach((item) => {
      const current = Number(item.dataset.checkoutStage) === stage;
      item.classList.toggle('active', current);
      item.classList.toggle('complete', Number(item.dataset.checkoutStage) < stage);
      if (current) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
  }
  form.addEventListener('focusin', (event) => {
    if (!receipt && !busy) checkoutStage(Number(event.target.closest('[data-form-stage]')?.dataset.formStage) || 1);
  });
  const methodsPanel = document.querySelector('[data-payment-panel]');
  const mobileMethodsAnchor = document.querySelector('[data-methods-mobile-anchor]');
  if (methodsPanel && mobileMethodsAnchor) {
    const desktopParent = methodsPanel.parentElement;
    const desktopNext = methodsPanel.nextElementSibling;
    const mobile = matchMedia('(max-width: 820px)');
    const placeMethods = () => {
      if (mobile.matches) mobileMethodsAnchor.append(methodsPanel);
      else desktopParent.insertBefore(methodsPanel, desktopNext);
    };
    mobile.addEventListener('change', placeMethods);
    placeMethods();
  }
  function methodImage(raw, id) {
    // Official Mollie assets are bundled locally; visibility still comes from
    // the profile-specific live Methods API, never from this asset allowlist.
    if (['ideal', 'directdebit', 'creditcard', 'paypal', 'wero'].includes(id)) return `/assets/payments/${id}.svg`;
    try {
      const url = new URL(typeof raw === 'string' ? raw : raw?.svg || raw?.size2x || '');
      return url.protocol === 'https:' && !url.username && !url.password && !url.port && ['mollie.com', 'www.mollie.com', 'assets.mollie.com'].includes(url.hostname) ? url.href : null;
    } catch { return null; }
  }
  let methodState = 'loading';
  const country = () => value('country', 'NL').toUpperCase();
  let checkedCountry = '';
  function canPay() {
    return eligible() && methodState === 'ready' && checkedCountry === country();
  }
  function methodProblem(state) {
    methodState = state;
    checkedCountry = '';
    resetConsent();
    document.querySelector('[data-payment-methods]')?.replaceChildren();
    const explanation = document.querySelector('[data-sepa-explainer]');
    if (explanation) explanation.hidden = true;
    const message = () => state === 'empty'
      ? say('Geen betaalmethode voor dit bedrag en factuurland. Wijzig het aantal gebruikers of de betaalperiode, of neem contact op.',
            'No payment method for this amount and billing country. Change the user count or billing period, or contact us.',
            'Für diesen Betrag und dieses Rechnungsland gibt es keine Zahlungsart. Ändern Sie die Nutzerzahl oder den Zahlungszeitraum oder kontaktieren Sie uns.')
      : say('De betaalmethoden konden niet worden gecontroleerd. Probeer het opnieuw.', 'We could not verify the payment methods. Please try again.', 'Die Zahlungsarten konnten nicht geprüft werden. Bitte versuchen Sie es erneut.');
    clearPanel(message, 'error');
    text('[data-methods-status]', message);
    feedbackText(() => say('Er is geen nieuwe bestelling geplaatst.', 'No new order has been placed.', 'Es wurde keine neue Bestellung aufgegeben.'), 'error');
    if (!receipt && state === 'empty' && cycle === 'yearly') {
      action(() => say('Maandbedrag bekijken', 'View monthly price', 'Monatspreis anzeigen'), () => selection(seats, 'monthly'));
    }
    if (!receipt) action(() => say('Opnieuw controleren', 'Check again', 'Erneut prüfen'), loadQuote);
    else action(() => say('Status controleren', 'Check status', 'Status prüfen'), () => checkStatus(true));
    link(() => say('Neem contact op', 'Contact us', 'Kontakt aufnehmen'), 'mailto:info@weldinspectpro.com');
    lock();
  }
  function resetMethods() {
    methodState = 'loading';
    checkedCountry = '';
    document.querySelector('[data-payment-methods]')?.replaceChildren();
    const explainer = document.querySelector('[data-sepa-explainer]');
    if (explainer) explainer.hidden = true;
    text('[data-methods-status]', () => say('Betaalmethoden controleren…', 'Checking payment methods…', 'Zahlungsarten werden geprüft…'));
  }
  async function loadMethods(pricing, sequence, signal) {
    const target = document.querySelector('[data-payment-methods]');
    if (!eligible()) return;
    if (!target) { methodProblem('error'); return; }
    const selectedCountry = country();
    const current = () => !disposed && sequence === quoteSequence && quote === pricing && selectedCountry === country();
    try {
      const data = await api(`payment-methods?amount_cents=${pricing.total_cents}&currency=EUR&country=${encodeURIComponent(selectedCountry)}`, { signal });
      if (!current()) return;
      if (data.provider_mode !== pricing.provider_mode || data.checked === false || !Array.isArray(data.methods)) {
        methodProblem('error'); return;
      }
      if (data.available !== true || !data.methods.length) { methodProblem('empty'); return; }
      const seen = new Set();
      for (const method of data.methods) {
        if (!method || typeof method.id !== 'string' || !/^[a-z0-9_-]{1,40}$/.test(method.id) || seen.has(method.id) || typeof method.name !== 'string') continue;
        seen.add(method.id);
        const methodLabel = method.id === 'ideal' ? 'iDEAL | Wero' : method.id === 'creditcard' ? say('Creditcard', 'Card', 'Kreditkarte') : method.id === 'directdebit' ? say('SEPA-incasso', 'SEPA direct debit', 'SEPA-Lastschrift') : method.name.slice(0, 100);
        const badge = document.createElement('span');
        badge.className = 'payment-method-badge';
        badge.dataset.paymentMethod = method.id;
        const image = methodImage(method.image, method.id);
        if (image) {
          const icon = document.createElement('img');
          icon.src = image; icon.alt = ''; icon.width = 52; icon.height = 34; icon.decoding = 'async';
          icon.addEventListener('error', () => icon.remove(), { once: true });
          badge.append(icon);
        }
        const name = document.createElement('span'); label(name, methodLabel); badge.append(name); target.append(badge);
      }
      if (!seen.size) { methodProblem('error'); return; }
      methodState = 'ready';
      checkedCountry = selectedCountry;
      text('[data-methods-status]', say('Kies uw betaalmethode in de volgende stap bij Mollie.', 'Choose your payment method in the next step at Mollie.'));
      const sepa = Array.isArray(data.recurring_methods) ? data.recurring_methods.find(method => method?.id === 'directdebit') : null;
      const hasBankFirstPayment = data.methods.some(method => method?.recurring_method === 'directdebit');
      const explainer = document.querySelector('[data-sepa-explainer]');
      if (sepa && hasBankFirstPayment && explainer) {
        const logo = explainer.querySelector('[data-sepa-logo]');
        const image = methodImage(sepa.image, sepa.id);
        if (logo && image) { logo.src = image; logo.hidden = false; logo.onerror = () => { logo.hidden = true; }; }
        explainer.hidden = false;
        label(explainer.querySelector('p'), say('Bij een eerste betaling via een ondersteunde bankmethode geeft u toestemming om volgende termijnen automatisch van dezelfde rekening af te schrijven.', 'With a first payment using a supported bank method, you authorise subsequent instalments to be collected automatically from the same account.'));
      }
    } catch { if (current()) methodProblem('error'); }
    finally { if (current()) lock(); }
  }

  function feedbackText(message, kind = '') {
    if (!feedback) return;
    label(feedback, message);
    feedback.className = `status-box${kind ? ` ${kind}` : ''}`;
  }
  function clearPanel(message, kind = '') {
    panel.replaceChildren();
    panel.hidden = false;
    panel.className = `status-box${kind ? ` ${kind}` : ''}`;
    const paragraph = document.createElement('p');
    label(paragraph, message);
    panel.append(paragraph);
  }
  function action(label, callback) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-primary';
    window.WIPLanguage ? window.WIPLanguage.bindText(button, label) : button.textContent = label;
    button.addEventListener('click', callback);
    panel.append(button);
    return button;
  }
  function link(label, href) {
    const anchor = document.createElement('a');
    anchor.className = 'btn btn-outline';
    window.WIPLanguage ? window.WIPLanguage.bindText(anchor, label) : anchor.textContent = label;
    anchor.href = window.WIPLanguage?.url(href) || href;
    panel.append(anchor);
  }
  function supportLink() { link(say('Neem contact op', 'Contact us'), 'mailto:info@weldinspectpro.com'); }
  function validMollieUrl(raw) {
    try {
      const url = new URL(raw);
      return url.protocol === 'https:' && !url.username && !url.password && !url.port && ['mollie.com', 'www.mollie.com', 'checkout.mollie.com'].includes(url.hostname) ? url.href : null;
    } catch { return null; }
  }
  function checkoutLanguage() {
    const selected = language();
    return ['nl', 'de', 'en'].includes(selected) ? selected : 'nl';
  }
  function loginUrl(_raw, destination = 'billing') {
    // Login is always on our app host. A pre-existing account must continue in
    // authenticated billing, not re-submit the anonymous account checkout.
    const lang = checkoutLanguage();
    const target = new URL(destination === 'account' ? '/dashboard' : '/billing', 'https://app.weldinspectpro.com');
    if (destination !== 'account') {
      target.searchParams.set('billing_cycle', cycle);
      target.searchParams.set('seats', String(seats));
      const paymentId = receipt?.id || params.get('payment_id');
      if (uuidPattern.test(paymentId || '')) target.searchParams.set('payment_id', paymentId);
    }
    target.searchParams.set('lang', lang);
    const login = new URL('/login', target.origin);
    login.searchParams.set('next', target.pathname + target.search);
    login.searchParams.set('lang', lang);
    return window.WIPLanguage?.url(login.href, lang) || login.href;
  }
  function eligible() {
    return quote?.checkout_configured === true && validLegal(quote.legal) && ['live', 'test'].includes(quote.provider_mode) && (!production || quote.provider_mode === 'live') && (!preview || quote.provider_mode === 'test');
  }
  const legalIds = ['terms', 'dpa', 'privacy', 'cookies', 'service', 'subprocessors'];
  function legalUrl(raw, version, id, extension = 'html') {
    try {
      const url = new URL(raw);
      return url.origin === 'https://weldinspectpro.com' && !url.username && !url.password && !url.search && !url.hash && url.pathname === `/legal/versions/${version}/${id}.${extension}` ? url.href : null;
    } catch { return null; }
  }
  function validLegal(legal, requireConfigured = true) {
    return legal && (!requireConfigured || legal.configured === true) && /^\d{4}-\d{2}-\d{2}\.\d+$/.test(legal.version || '') && /^[a-f0-9]{64}$/.test(legal.manifest_sha256 || '') && /^\d{4}-\d{2}-\d{2}$/.test(legal.effective_at || '') && Array.isArray(legal.documents) && legal.documents.length === legalIds.length && legalIds.every(id => {
      const matches = legal.documents.filter(doc => doc?.id === id);
      const doc = matches[0];
      return matches.length === 1 && typeof doc.title === 'string' && doc.title.length > 0 && doc.title.length <= 180 && /^[a-f0-9]{64}$/.test(doc.sha256 || '') && legalUrl(doc.url, legal.version, id) && (!doc.download_url || (legalUrl(doc.download_url, legal.version, id, 'txt') && /^[a-f0-9]{64}$/.test(doc.download_sha256 || '')));
    });
  }
  function legalEvidence(legal) {
    return { accepted_legal_version: legal.version, accepted_legal_digest: legal.manifest_sha256 };
  }
  function renderLegal(legal, target) {
    if (!target) return;
    target.replaceChildren();
    target.hidden = !validLegal(legal, false);
    if (target.hidden) return;
    const heading = document.createElement('strong'); label(heading, () => say(`Afspraken bij deze bestelling · versie ${legal.version}`, `Terms for this order · version ${legal.version}`, `Vereinbarungen zu dieser Bestellung · Version ${legal.version}`));
    const note = document.createElement('p'); label(note, () => say('Nederlands is de contracttaal. Open en bewaar de voorwaarden met de verwerkersovereenkomst vóór u bestelt. Privacy en cookies zijn informatie over de verwerking van gegevens.', 'The contract language is Dutch. Open and save the complete Dutch terms and data processing agreement before ordering. Privacy and cookie notices explain how data is processed.', 'Die Vertragssprache ist Niederländisch. Öffnen und speichern Sie vor der Bestellung die vollständigen niederländischen Bedingungen und den Auftragsverarbeitungsvertrag. Die Datenschutz- und Cookiehinweise erläutern die Datenverarbeitung.'));
    const list = document.createElement('ul');
    for (const id of legalIds) {
      const doc = legal.documents.find(item => item.id === id);
      const item = document.createElement('li'); const anchor = document.createElement('a');
      anchor.href = doc.url; anchor.textContent = doc.title; anchor.dataset.noTranslate = ''; anchor.lang = 'nl'; anchor.target = '_blank'; anchor.rel = 'noopener'; item.append(anchor);
      if (doc.download_url) {
        const download = document.createElement('a'); download.href = doc.download_url; label(download, () => say('Bewaren als tekst', 'Save text', 'Als Text speichern')); download.setAttribute('download', ''); item.append(document.createTextNode(' · '), download);
      }
      list.append(item);
      if (['terms', 'dpa', 'privacy'].includes(id)) document.querySelectorAll(`[data-legal-${id}]`).forEach(link => { link.href = doc.url; });
    }
    text('[data-legal-version]', legal.version);
    target.append(heading, note, list);
  }
  function lock() {
    if (fields) fields.disabled = busy || !eligible() || Boolean(receipt) || Boolean(attempt?.uncertain);
    if (submit) submit.disabled = busy || !canPay() || Boolean(receipt) || Boolean(attempt?.uncertain);
    form.setAttribute('aria-busy', String(busy));
  }
  function resetConsent() {
    for (const name of ['accepted_terms', 'accepted_direct_debit', 'accepted_business_order']) if (field(name)) field(name).checked = false;
  }
  function validPricing(data, wantedSeats, wantedCycle) {
    const amounts = ['unit_amount_cents', 'unit_gross_cents', 'subtotal_cents', 'vat_cents', 'total_cents'];
    return data && data.currency === 'EUR' && Number.isInteger(data.seats) && data.seats >= 1 && data.seats <= 1000 &&
      ['monthly', 'yearly'].includes(data.billing_cycle) && amounts.every((key) => Number.isSafeInteger(data[key]) && data[key] >= 0) &&
      data.total_cents >= 100 && data.subtotal_cents + data.vat_cents === data.total_cents && data.unit_gross_cents * data.seats === data.total_cents &&
      Number.isFinite(data.vat_percent) && data.vat_percent >= 0 && data.vat_percent <= 100 &&
      (wantedSeats === undefined || data.seats === wantedSeats) && (wantedCycle === undefined || data.billing_cycle === wantedCycle);
  }
  function renderSelection(pricing) {
    document.querySelectorAll('a.checkout-login').forEach(anchor => { anchor.href = loginUrl(); });
    text('[data-plan-label]', pricing.billing_cycle === 'monthly' ? say('Maandelijks', 'Monthly') : say('Jaarlijks', 'Yearly'));
    text('[data-recurring-cycle]', pricing.billing_cycle === 'monthly' ? say('maand', 'month') : say('jaar', 'year'));
    text('[data-seat-label]', `${pricing.seats} ${say(pricing.seats === 1 ? 'gebruiker' : 'gebruikers', pricing.seats === 1 ? 'user' : 'users', 'Benutzer')}`);
    text('[data-seat-count]', String(pricing.seats));
    document.querySelectorAll('[data-plan]').forEach((el) => {
      const selected = el.dataset.plan === pricing.billing_cycle;
      el.classList.toggle('active', selected);
      el.setAttribute('aria-pressed', String(selected));
    });
    if (field('seats')) field('seats').value = String(pricing.seats);
    if (field('billing_cycle')) field('billing_cycle').value = pricing.billing_cycle;
  }
  function renderPricing(pricing) {
    renderSelection(pricing);
    for (const [selector, key] of [['unit', 'unit_amount_cents'], ['subtotal', 'subtotal_cents'], ['vat', 'vat_cents'], ['total', 'total_cents']]) text(`[data-price-${selector}]`, money(pricing[key]));
    text('[data-vat-label]', `${new Intl.NumberFormat(locale()).format(pricing.vat_percent)}% ${say('btw', 'VAT')}`);
    text('[data-price-saving]', say('Bedrag bevestigd voor deze selectie', 'Amount confirmed for this selection'));
  }
  function unknownPricing() {
    for (const part of ['unit', 'subtotal', 'vat', 'total']) text(`[data-price-${part}]`, '—');
    text('[data-price-saving]', say('Actuele berekening wordt opgehaald', 'Retrieving the current amount'));
  }
  async function api(path, options = {}) {
    const controller = new AbortController();
    activeRequests.add(controller);
    const timer = setTimeout(() => controller.abort(), 20000);
    const externalSignal = options.signal;
    const abort = () => controller.abort();
    if (externalSignal?.aborted) controller.abort();
    externalSignal?.addEventListener('abort', abort, { once: true });
    try {
      const response = await fetch(`/api/v1/billing/${path}`, { ...options, credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }, signal: controller.signal });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body || body.ok !== true) {
        const detail = body?.detail && typeof body.detail === 'object' && !Array.isArray(body.detail) ? body.detail : body?.error || {};
        throw Object.assign(new Error('Checkout request was not confirmed'), { httpStatus: response.status, detail, code: detail.code || 'INVALID_RESPONSE' });
      }
      return body;
    } finally {
      clearTimeout(timer);
      activeRequests.delete(controller);
      externalSignal?.removeEventListener('abort', abort);
    }
  }
  function messageFor(error) {
    if (preview && error.code === 'API_UNAVAILABLE') return say(
      'Deze testomgeving heeft nog geen eigen testserver. Bestellen en betalen zijn uitgeschakeld.',
      'This preview has no dedicated test server yet. Orders and payments are disabled.',
      'Diese Vorschau hat noch keinen eigenen Testserver. Bestellungen und Zahlungen sind deaktiviert.'
    );
    const messages = {
      ACCOUNT_EXISTS_SIGN_IN: say('Dit e-mailadres heeft al een account. Log in om uw abonnement te beheren.', 'This email already has an account. Log in to manage your subscription.'),
      BILLING_QUOTE_CHANGED: say('Het bedrag is gewijzigd. Controleer de nieuwe berekening en bevestig de voorwaarden opnieuw.', 'The amount has changed. Review the new quote and confirm the terms again.'),
      BILLING_CONSENT_REQUIRED: say('Bevestig de voorwaarden en de terugkerende betaling.', 'Confirm the terms and recurring payment.'),
      BILLING_LEGAL_ACCEPTANCE_REQUIRED: say('Bevestig de getoonde voorwaardenversie en dat u bevoegd zakelijk bestelt.', 'Confirm the displayed terms version and that you are authorised to place a business order.', 'Bestätigen Sie die angezeigte Version der Bedingungen und Ihre Berechtigung zur geschäftlichen Bestellung.'),
      BILLING_LEGAL_CHANGED: say('De voorwaardenversie is gewijzigd. Lees de nieuwe documenten en bevestig uw keuzes opnieuw.', 'The terms version has changed. Read the new documents and confirm your choices again.', 'Die Version der Bedingungen hat sich geändert. Lesen Sie die neuen Dokumente und bestätigen Sie Ihre Auswahl erneut.'),
      BILLING_LEGAL_UNAVAILABLE: say('De voorwaarden bij deze bestelling kunnen nog niet worden bevestigd. Er is geen nieuwe betaalopdracht gestart. Neem contact op.', 'The terms for this order cannot be confirmed yet. No new payment was started. Please contact us.', 'Die Bedingungen für diese Bestellung können noch nicht bestätigt werden. Es wurde keine neue Zahlung gestartet. Bitte kontaktieren Sie uns.'),
      PLAN_SEAT_LIMIT: say('Dit aantal gebruikers past niet binnen het abonnement. Kies een kleiner aantal of neem contact op.', 'This plan does not support that number of users. Choose fewer users or contact us.'),
      BILLING_PROVIDER_UNAVAILABLE: say('Online betalen is nog niet beschikbaar. Neem contact op voor uw abonnement.', 'Online payment is not available yet. Contact us about your subscription.'),
      CHECKOUT_RECONCILIATION_REQUIRED: say('Deze betaalpoging moet eerst worden gecontroleerd. Er wordt geen nieuwe betaling gestart. Neem contact op met uw betaalreferentie.', 'This payment attempt needs review before another payment can be started. Contact us with your payment reference.'),
      CHECKOUT_REQUEST_CONFLICT: say('Dit betaalverzoek bestaat al met andere gegevens. Neem contact op om de bestaande aanvraag te controleren.', 'This payment request already exists with different details. Contact us to review the existing request.'),
      CHECKOUT_ALREADY_PENDING: say('Er staat al een betaalverzoek open. Controleer eerst die betaling.', 'A payment request is already open. Check that payment first.'),
      CHECKOUT_NOT_RETRYABLE: say('Deze betaling kan niet opnieuw worden gestart. Controleer eerst de betaalstatus.', 'This payment cannot be restarted. Check its current status first.'),
      SUBSCRIPTION_ALREADY_MANAGED: say('Er bestaat al een terugkerend abonnement. Log in om het te beheren.', 'A recurring subscription already exists. Log in to manage it.'),
    };
    return messages[error.code] || (error.httpStatus === 422 ? say('Controleer de ingevulde gegevens en de eisen aan het wachtwoord.', 'Check the entered details and password requirements.') : say('De aanvraag kon niet worden bevestigd. Probeer het opnieuw of neem contact op.', 'The request could not be confirmed. Try again or contact us.'));
  }
  function syncSelectionUrl() {
    if (disposed || receipt || attempt) return;
    const url = new URL(location.href);
    if (url.searchParams.has('payment_id')) return;
    url.searchParams.set('cycle', cycle);
    url.searchParams.set('seats', String(seats));
    const back = document.querySelector('a.checkout-back');
    if (back) {
      const pricing = new URL(back.href);
      pricing.searchParams.set('seats', String(seats));
      back.href = pricing.href;
    }
    // Keep a single checkout history entry with the current choice. Reload,
    // browser back and language changes can then restore the same selection.
    if (url.href !== location.href) history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }
  async function loadQuote() {
    syncSelectionUrl();
    renderSelection({ seats, billing_cycle: cycle });
    const sequence = ++quoteSequence;
    quoteController?.abort();
    quoteController = new AbortController();
    quote = null;
    methodState = 'loading';
    lock();
    unknownPricing();
    renderLegal(null, document.querySelector('[data-checkout-legal]'));
    resetMethods();
    feedbackText(say('Het actuele bedrag wordt opgehaald…', 'Retrieving the current amount…'));
    panel.hidden = true;
    resetConsent();
    try {
      const data = await api(`public-quote?seats=${seats}&billing_cycle=${cycle}`, { signal: quoteController.signal });
      if (sequence !== quoteSequence || disposed) return;
      if (!validPricing(data, seats, cycle)) throw new Error('Invalid quote');
      quote = data;
      previousQuote = data;
      renderPricing(data);
      renderLegal(data.legal, document.querySelector('[data-checkout-legal]'));
      if (eligible()) {
        await loadMethods(data, sequence, quoteController.signal);
        if (sequence !== quoteSequence || disposed || !canPay()) return;
      } else {
        text('[data-methods-status]', () => say('Online betalen is niet beschikbaar.', 'Online payment is unavailable.', 'Online-Zahlung ist nicht verfügbar.'));
      }
      if (!eligible()) {
        clearPanel(say('Online betalen is nog niet beschikbaar. Uw gegevens zijn niet verstuurd en er is geen betaalopdracht gestart. Neem contact op om uw abonnement te bespreken.', 'Online payment is not available yet. Your details have not been submitted and no payment has been started. Contact us about your subscription.'));
        supportLink();
        feedbackText(say('Betaalomgeving nog niet beschikbaar.', 'Payment is not available yet.'));
      } else feedbackText(data.provider_mode === 'test' ? say('Testomgeving: dit is geen echte betaling.', 'Test environment: this is not a real payment.') : '');
    } catch (error) {
      if (sequence !== quoteSequence || disposed) return;
      clearPanel(messageFor(error), 'error');
      action(say('Berekening opnieuw ophalen', 'Reload the quote'), loadQuote);
      action(previousQuote ? say('Vorige selectie herstellen', 'Restore the previous selection') : say('Start met één gebruiker', 'Start with one user'), () => { seats = previousQuote?.seats || 1; cycle = previousQuote?.billing_cycle || cycle; loadQuote(); });
      supportLink();
      feedbackText(say('Zonder bevestigde prijs kan geen betaling worden gestart.', 'A payment cannot start without a confirmed quote.'), 'error');
    } finally { if (sequence === quoteSequence) lock(); }
  }
  function saveReceipt(data) {
    if (!uuidPattern.test(String(data.payment_id || '')) || !validToken(data.checkout_token)) return false;
    const next = { id: data.payment_id, token: data.checkout_token };
    try {
      sessionStorage.setItem(storageKey(next.id), next.token);
      if (sessionStorage.getItem(storageKey(next.id)) !== next.token) return false;
    } catch { return false; }
    receipt = next;
    const url = new URL(location.href);
    url.search = new URLSearchParams({ payment_id: next.id, lang: checkoutLanguage() }).toString();
    url.hash = '';
    history.replaceState(null, '', url.href);
    return true;
  }
  function storageReady() {
    try {
      const key = 'wip:checkout:storage-check';
      sessionStorage.setItem(key, '1');
      const ok = sessionStorage.getItem(key) === '1';
      sessionStorage.removeItem(key);
      return ok;
    } catch { return false; }
  }
  function accountPayload() {
    const email = value('email').toLowerCase();
    return {
      account: { first_name: value('first_name'), last_name: value('last_name'), email, password: String(field('password')?.value || ''), phone: value('phone') || null },
      company: { legal_name: value('legal_name'), trade_name: value('trade_name') || null, street: value('street'), house_number: value('house_number'), address_extra: value('address_extra') || null, postal_code: value('postal_code'), city: value('city'), country: value('country', 'NL').toUpperCase(), billing_email: value('billing_email', email).toLowerCase(), kvk_number: value('kvk_number') || null, vat_number: value('vat_number') || null, po_reference: value('po_reference') || null },
      billing_cycle: quote.billing_cycle, seats: quote.seats, language: checkoutLanguage(),
      accepted_terms: field('accepted_terms')?.checked === true,
      accepted_direct_debit: field('accepted_direct_debit')?.checked === true,
      accepted_business_order: field('accepted_business_order')?.checked === true,
      ...legalEvidence(quote.legal),
      request_key: crypto.randomUUID(), expected_total_cents: quote.total_cents,
    };
  }
  function showUncertain(error) {
    clearPanel(error.code === 'CHECKOUT_RECONCILIATION_REQUIRED' ? messageFor(error) : say('De betaalopdracht is nog niet bevestigd. Start geen tweede aanvraag. U kunt dezelfde aanvraag veilig opnieuw controleren.', 'The payment request has not been confirmed yet. Do not start a second request. You can safely check the same request again.'), 'error');
    if (receipt) {
      const paragraph = document.createElement('p');
      label(paragraph, () => `${say('Betaalreferentie', 'Payment reference')}: ${receipt.id}`);
      panel.append(paragraph);
      action(say('Betaalstatus controleren', 'Check payment status'), () => checkStatus(true));
    }
    if (attempt?.uncertain && error.code !== 'CHECKOUT_RECONCILIATION_REQUIRED') action(say('Dezelfde aanvraag hervatten', 'Resume the same request'), () => sendAttempt());
    supportLink();
  }
  async function sendAttempt() {
    if (busy || !attempt || disposed) return;
    busy = true;
    checkoutStage(3);
    lock();
    panel.querySelectorAll('button').forEach((button) => { button.disabled = true; });
    feedbackText(say('Mollie checkout wordt aangemaakt…', 'Creating Mollie checkout…'));
    const currentAttempt = attempt;
    const lifecycle = lifecycleSequence;
    try {
      const data = await api(currentAttempt.path, { method: 'POST', headers: currentAttempt.headers, body: JSON.stringify(currentAttempt.payload) });
      if (lifecycle !== lifecycleSequence || disposed) return;
      if (!saveReceipt(data)) throw Object.assign(new Error('Receipt not retained'), { code: 'RECEIPT_NOT_RETAINED' });
      if (field('password')) field('password').value = '';
      attempt = null;
      if (fields) { fields.hidden = true; fields.disabled = true; }
      const checkout = validMollieUrl(data.checkout_url);
      if (data.payment_confirmed === true || ['failed', 'canceled', 'expired', 'reconciliation_required'].includes(data.status)) { renderReceipt(data); return; }
      if (!checkout) {
        clearPanel(say('De betaalreferentie is bewaard, maar de betaalomgeving kon niet veilig worden geopend. Controleer de status of neem contact op.', 'The payment reference was saved, but the payment page could not be opened safely. Check its status or contact us.'), 'error');
        action(say('Betaalstatus controleren', 'Check payment status'), () => checkStatus(true));
        supportLink();
        return;
      }
      feedbackText(say('U wordt doorgestuurd naar Mollie…', 'Redirecting you to Mollie…'));
      location.assign(checkout);
    } catch (error) {
      if (lifecycle !== lifecycleSequence || disposed) return;
      const hasReceipt = saveReceipt(error.detail || {});
      if (hasReceipt && fields) { fields.hidden = true; fields.disabled = true; }
      const uncertain = hasReceipt || !error.httpStatus || error.httpStatus >= 500 || error.httpStatus === 429;
      if (!hasReceipt && ['BILLING_NO_PAYMENT_METHOD', 'BILLING_METHODS_UNAVAILABLE'].includes(error.code)) {
        attempt = null;
        methodProblem(error.code === 'BILLING_NO_PAYMENT_METHOD' ? 'empty' : 'error');
        panel.scrollIntoView({ block: 'center' });
      } else if (error.code === 'CHECKOUT_RECONCILIATION_REQUIRED') {
        attempt = null;
        if (field('password')) field('password').value = '';
        showUncertain(error);
      } else if (['BILLING_PROVIDER_UNAVAILABLE', 'BILLING_LEGAL_UNAVAILABLE'].includes(error.code)) {
        attempt = null;
        quote = null;
        clearPanel(messageFor(error), 'error'); supportLink();
      } else if (uncertain) {
        currentAttempt.uncertain = true;
        attempt = currentAttempt;
        showUncertain(error);
      } else {
        attempt = null;
        feedbackText(messageFor(error), 'error');
        if (['BILLING_QUOTE_CHANGED', 'BILLING_LEGAL_CHANGED'].includes(error.code)) {
          resetConsent();
          if (receipt) await checkStatus(true);
          else await loadQuote();
          feedbackText(messageFor(error), 'error');
        }
        if (['ACCOUNT_EXISTS_SIGN_IN', 'SUBSCRIPTION_ALREADY_MANAGED'].includes(error.code)) {
          clearPanel(messageFor(error), 'error'); link(say('Inloggen', 'Log in'), loginUrl());
        }
      }
    } finally { if (lifecycle === lifecycleSequence) { busy = false; lock(); } }
  }
  function retryConsent(name, label) {
    const wrapper = document.createElement('label'); wrapper.className = 'check';
    const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.name = name; checkbox.required = true;
    const span = document.createElement('span'); window.WIPLanguage ? window.WIPLanguage.bindText(span, label) : span.textContent = typeof label === 'function' ? label() : label;
    wrapper.append(checkbox, span); panel.append(wrapper); return checkbox;
  }
  function renderReceipt(data) {
    if (!receipt || data.payment_id !== receipt.id || !validPricing(data.pricing) || data.amount_cents !== data.pricing.total_cents) throw new Error('Receipt status could not be verified');
    lastReceipt = data;
    seats = data.pricing.seats;
    cycle = data.pricing.billing_cycle;
    if (fields) { fields.hidden = true; fields.disabled = true; }
    renderPricing(data.pricing);
    const confirmed = data.payment_confirmed === true;
    const ready = confirmed && data.provider_subscription_ready === true;
    const terminal = ['failed', 'canceled', 'expired'].includes(data.status) && !confirmed;
    const uncertain = attempt?.uncertain && !confirmed && data.status !== 'reconciliation_required';
    let message;
    if (ready) message = data.provider_mode === 'test' ? say('Testbetaling bevestigd. Dit is geen echte betaling.', 'Test payment confirmed. This is not a real payment.') : say('Uw betaling is bevestigd en uw abonnement is ingericht. U kunt inloggen.', 'Your payment is confirmed and your subscription is ready. You can log in.');
    else if (confirmed) message = say('Uw betaling is bevestigd. Uw abonnement wordt nog ingericht. Betaal niet opnieuw.', 'Your payment is confirmed. Your subscription is still being set up. Do not pay again.');
    else if (uncertain) message = say('De ontvangst van uw betaalverzoek is nog niet bevestigd. Hervat dezelfde aanvraag; start geen tweede betaling.', 'Receipt of your payment request is not confirmed yet. Resume the same request; do not start a second payment.');
    else if (terminal) message = say('Deze betaalpoging is niet afgerond. U kunt de betaling opnieuw starten nadat u het bedrag en de toestemming heeft gecontroleerd.', 'This payment attempt did not complete. You can retry after reviewing the amount and your consent.');
    else if (data.status === 'reconciliation_required') message = say('Deze betaling moet worden gecontroleerd. Start geen nieuwe betaling en neem contact op met uw betaalreferentie.', 'This payment needs review. Do not start another payment; contact us with your payment reference.');
    else message = say('De betaling is nog niet bevestigd. We controleren de status.', 'The payment is not confirmed yet. We are checking its status.');
    clearPanel(message, ready ? 'success' : terminal || data.status === 'reconciliation_required' ? 'error' : '');
    if (data.provider_mode === 'test' && !ready) {
      const note = document.createElement('p'); label(note, say('Testomgeving: dit is geen echte betaling.', 'Test environment: this is not a real payment.')); panel.append(note);
    }
    const reference = document.createElement('p'); label(reference, () => `${say('Betaalreferentie', 'Payment reference')}: ${data.payment_id} · ${money(data.amount_cents)}`); panel.append(reference);
    if (ready || confirmed) link(say('Naar mijn account', 'Go to my account'), loginUrl(data.login_url, 'account'));
    if (!ready) action(say('Status opnieuw controleren', 'Check status again'), () => checkStatus(true));
    if (!confirmed && ['open', 'pending', 'prepared', 'authorized'].includes(data.status)) {
      const checkout = validMollieUrl(data.checkout_url);
      if (checkout) link(say('Ga verder bij Mollie', 'Continue at Mollie'), checkout);
    }
    const retryLegal = data.retry_legal ?? data.legal;
    if (validLegal(data.legal, false)) {
      const accepted = document.createElement('div'); accepted.className = 'checkout-legal-details'; panel.append(accepted); renderLegal(data.legal, accepted);
    }
    if (terminal && data.can_retry === true && !uncertain && validLegal(retryLegal) && (!production || data.provider_mode === 'live') && (!preview || data.provider_mode === 'test')) {
      if (retryLegal !== data.legal) { const updated = document.createElement('div'); updated.className = 'checkout-legal-details'; panel.append(updated); renderLegal(retryLegal, updated); }
      const business = retryConsent('retry_accepted_business_order', () => say('Ik bestel voor beroep of bedrijf en mag deze organisatie vertegenwoordigen.', 'I am ordering for business purposes and am authorised to represent this organisation.', 'Ich bestelle für berufliche oder geschäftliche Zwecke und bin berechtigt, diese Organisation zu vertreten.'));
      const terms = retryConsent('retry_accepted_terms', () => say(`Ik ga opnieuw akkoord met de Nederlandse voorwaarden en verwerkersovereenkomst, versie ${retryLegal.version}.`, `I agree again to the Dutch terms and data processing agreement, version ${retryLegal.version}.`, `Ich stimme den niederländischen Bedingungen und dem Auftragsverarbeitungsvertrag in der Version ${retryLegal.version} erneut zu.`));
      const recurring = retryConsent('retry_accepted_recurring_payment', () => say(`Ik geef toestemming voor ${money(data.amount_cents)} per ${data.billing_cycle === 'monthly' ? 'maand' : 'jaar'} voor dit abonnement.`, `I authorise ${money(data.amount_cents)} per ${data.billing_cycle === 'monthly' ? 'month' : 'year'} for this subscription.`, `Ich ermächtige die Zahlung von ${money(data.amount_cents)} pro ${data.billing_cycle === 'monthly' ? 'Monat' : 'Jahr'} für dieses Abonnement.`));
      action(say('Betaling opnieuw starten', 'Retry payment'), () => {
        if (busy || !business.reportValidity() || !terms.reportValidity() || !recurring.reportValidity()) return;
        attempt = { path: `public-payment-status/${receipt.id}/retry`, headers: { 'X-Checkout-Token': receipt.token }, payload: { request_key: crypto.randomUUID(), language: checkoutLanguage(), expected_total_cents: data.amount_cents, accepted_terms: terms.checked, accepted_recurring_payment: recurring.checked, accepted_business_order: business.checked, ...legalEvidence(retryLegal) }, uncertain: false };
        sendAttempt();
      });
    }
    if (uncertain) action(say('Dezelfde aanvraag hervatten', 'Resume the same request'), () => sendAttempt());
    if (confirmed) { attempt = null; if (field('password')) field('password').value = ''; }
    if (!ready && !terminal && data.status !== 'reconciliation_required' && pollCount < maxPolls) {
      pollTimer = setTimeout(() => checkStatus(false), 2500);
    } else if (!ready && !terminal && data.status !== 'reconciliation_required') {
      const note = document.createElement('p'); label(note, say('Er is nog geen definitieve bevestiging. Controleer de status later opnieuw of neem contact op.', 'There is no final confirmation yet. Check the status again later or contact us.')); panel.append(note);
    }
    if (!ready) supportLink();
  }
  async function checkStatus(refresh) {
    if (!receipt || busy || disposed) return;
    clearTimeout(pollTimer);
    const sequence = ++statusSequence;
    const current = receipt;
    if (refresh) pollCount = 0;
    else pollCount += 1;
    panel.querySelectorAll('button').forEach((button) => { button.disabled = true; });
    try {
      let data;
      if (refresh) {
        try { data = await api(`public-payment-status/${current.id}/refresh`, { method: 'POST', headers: { 'X-Checkout-Token': current.token } }); }
        catch (error) { if ([401, 403, 404].includes(error.httpStatus)) throw error; }
      }
      if (!data) data = await api(`public-payment-status/${current.id}`, { headers: { 'X-Checkout-Token': current.token } });
      if (sequence !== statusSequence || receipt?.id !== current.id || disposed) return;
      renderReceipt(data);
    } catch (error) {
      if (sequence !== statusSequence || receipt?.id !== current.id || disposed) return;
      clearPanel([401, 403, 404].includes(error.httpStatus) ? say('Deze betaalreferentie kon in deze browser niet worden gecontroleerd. Log in of neem contact op; de betaling is hier niet bevestigd.', 'This browser could not verify the payment reference. Log in or contact us; payment has not been confirmed here.') : say('De betaalstatus kon niet worden opgehaald. Start geen tweede betaling; controleer de status opnieuw.', 'The payment status could not be retrieved. Do not start a second payment; check the status again.'), 'error');
      action(say('Status opnieuw controleren', 'Check status again'), () => checkStatus(true));
      link(say('Inloggen', 'Log in'), loginUrl()); supportLink();
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (disposed || busy || receipt || attempt?.uncertain || !canPay()) return;
    validatePassword();
    if (!form.reportValidity() || !field('accepted_business_order')?.checked || !field('accepted_terms')?.checked || !field('accepted_direct_debit')?.checked) return;
    if (!storageReady() || !crypto.randomUUID) {
      clearPanel(say('Uw browser kan de betaalreferentie niet veilig bewaren. Sta sessieopslag toe of neem contact op voordat u betaalt.', 'Your browser cannot safely retain the payment reference. Allow session storage or contact us before paying.'), 'error'); supportLink(); return;
    }
    attempt = { path: 'public-checkout', payload: accountPayload(), headers: {}, uncertain: false };
    sendAttempt();
  });
  field('country')?.addEventListener('change', () => {
    if (!disposed && !busy && !receipt && !attempt) loadQuote();
  });
  function selection(nextSeats, nextCycle) {
    if (disposed || busy || receipt || attempt) return;
    seats = Math.max(1, Math.min(1000, nextSeats)); cycle = nextCycle; loadQuote();
  }
  document.querySelectorAll('[data-plan]').forEach((button) => button.addEventListener('click', () => selection(seats, button.dataset.plan === 'monthly' ? 'monthly' : 'yearly')));
  for (const [selector, getSeats] of [['[data-seat-minus]', () => seats - 1], ['[data-seat-plus]', () => seats + 1], ['[data-seat-3]', () => 3], ['[data-seat-5]', () => 5]]) document.querySelector(selector)?.addEventListener('click', () => selection(getSeats(), cycle));
  window.addEventListener('pagehide', () => {
    disposed = true;
    lifecycleSequence += 1;
    quoteSequence += 1;
    statusSequence += 1;
    quoteController?.abort();
    activeRequests.forEach(controller => controller.abort());
    clearTimeout(pollTimer);
    // Aborting a browser request does not prove that the server rejected it.
    // Keep the exact key and payload in memory for an explicit, safe retry.
    if (attempt) attempt.uncertain = true;
    busy = false;
    lock();
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted || !disposed) return;
    disposed = false;
    if (!fields || !field('accepted_terms') || !field('accepted_direct_debit') || !field('accepted_business_order')) return;
    if (receipt) {
      clearPanel(say('De betaalstatus wordt opnieuw gecontroleerd…', 'Rechecking payment status…'));
      checkStatus(true);
    } else if (attempt?.uncertain) {
      showUncertain({});
    } else if (!params.get('payment_id')) {
      // Preserve the draft, but renew the authoritative quote and its consents.
      loadQuote();
    }
    lock();
  });
  document.querySelectorAll('a.checkout-login').forEach(anchor => { anchor.href = loginUrl(); });
  window.addEventListener('wip:languagechange', () => {
    // Language changes never submit or restart a request. Preserve the exact
    // pending idempotency payload and all entered fields, including passwords.
    validatePassword();
    document.querySelectorAll('a.checkout-login').forEach(anchor => { anchor.href = loginUrl(); });
    if (lastReceipt) renderPricing(lastReceipt.pricing);
    else if (quote) renderPricing(quote);
    else if (!params.get('payment_id')) renderSelection({ seats, billing_cycle: cycle });
    document.querySelectorAll('a[href*="app.weldinspectpro.com/login"],a[href*=".nen-1090-app.pages.dev/login"]').forEach(anchor => {
      const target = new URL(anchor.href);
      const next = new URL(target.searchParams.get('next') || '/billing', target.origin);
      anchor.href = loginUrl(undefined, next.pathname === '/dashboard' ? 'account' : 'billing');
    });
    lock();
  });
  lock(); unknownPricing();
  if (!fields || !field('accepted_terms') || !field('accepted_direct_debit') || !field('accepted_business_order')) {
    clearPanel(say('Deze betaalpagina is nog niet gereed. Neem contact op om uw abonnement te bespreken.', 'This checkout page is not ready yet. Contact us about your subscription.'), 'error'); supportLink(); return;
  }
  const paymentId = params.get('payment_id');
  if (paymentId) {
    checkoutStage(3);
    let token;
    try { token = sessionStorage.getItem(storageKey(paymentId)); } catch { /* Handled below. */ }
    fields.hidden = true;
    if (!uuidPattern.test(paymentId) || !validToken(token)) {
      clearPanel(say('Open de betaalstatus in dezelfde browser waarin u de betaling begon. Zonder de bijbehorende betaalreferentie kunnen we de status hier niet bevestigen. U kunt ook inloggen of contact opnemen.', 'Open the payment status in the same browser where you started payment. Without its private receipt we cannot confirm the status here. You can also log in or contact us.'), 'error');
      link(say('Inloggen', 'Log in'), loginUrl()); supportLink(); return;
    }
    receipt = { id: paymentId, token };
    clearPanel(say('De betaalstatus wordt gecontroleerd…', 'Checking payment status…'));
    checkStatus(true);
  } else loadQuote();
})();
