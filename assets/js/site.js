/* WeldInspect Pro: progressive navigation, product views and trial onboarding. */
(() => {
  'use strict';
  const APP_LOGIN_URL = 'https://app.weldinspectpro.com/login';
  const TRIAL_ENDPOINT = '/api/v1/onboarding/trial-signup';
  const isDutch = () => document.documentElement.lang.toLowerCase().startsWith('nl');
  const text = (nl, en, de) => window.WIPLanguage?.say(nl, en, de) || (isDutch() ? nl : en);
  const label = (element, value) => window.WIPLanguage ? window.WIPLanguage.bindText(element, value) : element && (element.textContent = typeof value === 'function' ? value() : value);
  const languageUrl = value => window.WIPLanguage?.url(value) || value;
  const consentCookie = 'wip_privacy_choice';
  const productionDomain = location.hostname === 'weldinspectpro.com' || location.hostname.endsWith('.weldinspectpro.com');
  function privacyChoice() {
    const values = document.cookie.split(';').map(part => part.trim()).filter(part => part.startsWith(`${consentCookie}=`)).map(part => part.slice(consentCookie.length + 1));
    if (!values.length) return null;
    if (values.every(value => value === 'v1.accept')) return 'accept';
    return values.every(value => value === 'v1.reject') ? 'reject' : null;
  }
  function clearOptionalIdentifiers() {
    try { localStorage.removeItem('wip_visitor'); } catch { /* Optional storage may be disabled. */ }
    const names = new Set(['wip_visitor', '_ga', ...document.cookie.split(';').map(part => part.trim().split('=')[0]).filter(name => /^_ga_[A-Za-z0-9_]+$/.test(name))]);
    for (const name of names) {
      document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax; Secure`;
      if (productionDomain) document.cookie = `${name}=; Max-Age=0; Path=/; Domain=weldinspectpro.com; SameSite=Lax; Secure`;
    }
  }
  function setPrivacyChoice(choice) {
    if (!['accept', 'reject'].includes(choice)) return;
    // Remove a previous host-only choice before setting the shared production
    // choice. Conflicting or malformed cookies always keep analysis disabled.
    document.cookie = `${consentCookie}=; Max-Age=0; Path=/; SameSite=Lax; Secure`;
    document.cookie = `${consentCookie}=v1.${choice}; Max-Age=15552000; Path=/; SameSite=Lax; Secure${productionDomain ? '; Domain=weldinspectpro.com' : ''}`;
    if (privacyChoice() !== 'accept') clearOptionalIdentifiers();
    updatePrivacyControls();
    if (privacyChoice() === 'accept') track('page_view', { path: location.pathname });
  }
  function updatePrivacyControls() {
    const choice = privacyChoice();
    document.querySelectorAll('[data-privacy-state]').forEach(node => label(node, () => privacyChoice() === 'accept' ? text('Optionele analyse staat aan. U kunt uw toestemming hieronder intrekken.', 'Optional analytics are enabled. You can withdraw permission below.', 'Optionale Analysen sind aktiviert. Sie können Ihre Einwilligung unten widerrufen.') : text('Optionele analyse staat uit. Noodzakelijke functies blijven beschikbaar.', 'Optional analytics are disabled. Necessary functions remain available.', 'Optionale Analysen sind deaktiviert. Erforderliche Funktionen bleiben verfügbar.')));
    document.querySelectorAll('[data-privacy-choice]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.privacyChoice === choice)));
    const banner = document.querySelector('[data-privacy-banner]');
    if (banner) banner.hidden = choice !== null;
  }
  function bindPrivacyChoices() {
    if (privacyChoice() !== 'accept') clearOptionalIdentifiers();
    if (!document.querySelector('link[href^="/assets/css/legal.css"]')) {
      const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = '/assets/css/legal.css?v=20261203-legal'; document.head.append(style);
    }
    const cookieUrl = languageUrl('/cookies');
    const footer = document.querySelector('.footer .copyright, .checkout-footer nav, footer');
    if (footer && !footer.querySelector('[data-privacy-link]')) {
      const link = document.createElement('a'); link.href = cookieUrl; link.dataset.privacyLink = ''; label(link, () => text('Cookievoorkeuren', 'Cookie preferences', 'Cookie-Einstellungen')); footer.append(link);
    }
    if (!document.querySelector('[data-privacy-controls]') && privacyChoice() === null) {
      const banner = document.createElement('section'); banner.className = 'privacy-banner'; banner.dataset.privacyBanner = ''; banner.setAttribute('role', 'region'); banner.setAttribute('aria-labelledby', 'privacy-banner-title');
      const title = document.createElement('h2'); title.id = 'privacy-banner-title'; label(title, () => text('Uw privacykeuze', 'Your privacy choice', 'Ihre Datenschutzauswahl'));
      const explanation = document.createElement('p'), explanationText = document.createElement('span'); label(explanationText, () => text('Noodzakelijke opslag houdt de website en betaling werkend. Mogen wij daarnaast uw gebruik van website en app meten om deze te verbeteren? Weigeren verandert de dienstverlening niet.', 'Necessary storage keeps the website and payment working. May we also measure website and app usage to improve them? Declining does not affect the service.', 'Erforderliche Speicherung ermöglicht die Nutzung der Website und die Zahlung. Dürfen wir zusätzlich Ihre Nutzung von Website und App messen, um diese zu verbessern? Eine Ablehnung hat keine Auswirkungen auf den Dienst.'));
      const link = document.createElement('a'); link.href = cookieUrl; label(link, () => text('Uitleg en keuze wijzigen', 'Details and changing your choice', 'Erläuterungen und Auswahl ändern')); explanation.append(explanationText, document.createTextNode(' '), link);
      const actions = document.createElement('div'); actions.className = 'privacy-banner-actions';
      for (const choice of ['reject', 'accept']) {
        const button = document.createElement('button'); button.type = 'button'; button.dataset.privacyChoice = choice; label(button, () => choice === 'reject' ? text('Optionele analyse weigeren', 'Decline optional analytics', 'Optionale Analysen ablehnen') : text('Optionele analyse toestaan', 'Allow optional analytics', 'Optionale Analysen zulassen')); actions.append(button);
      }
      banner.append(title, explanation, actions);
      const checkout = document.querySelector('.checkout-main');
      if (checkout) checkout.prepend(banner);
      else document.body.append(banner);
    }
    document.querySelectorAll('[data-privacy-choice]').forEach(button => {
      label(button, () => button.dataset.privacyChoice === 'reject' ? text('Optionele analyse weigeren', 'Decline optional analytics', 'Optionale Analysen ablehnen') : text('Optionele analyse toestaan', 'Allow optional analytics', 'Optionale Analysen zulassen'));
      button.addEventListener('click', () => setPrivacyChoice(button.dataset.privacyChoice));
    });
    updatePrivacyControls();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (privacyChoice() !== 'accept') clearOptionalIdentifiers(); updatePrivacyControls(); } });
  }

  function visitorId() {
    if (privacyChoice() !== 'accept') return '';
    try {
      let id = localStorage.getItem('wip_visitor');
      if (!id) {
        id = crypto.randomUUID ? crypto.randomUUID() : `visitor-${Date.now()}-${Math.random().toString(16).slice(2)}`;
        localStorage.setItem('wip_visitor', id);
      }
      return id;
    } catch { return ''; }
  }

  function track(event, metadata = {}) {
    if (privacyChoice() !== 'accept') return;
    const payload = JSON.stringify({ event_name: event, metadata });
    const send = () => {
      // Re-read consent after the idle delay: withdrawal in another tab must
      // stop a queued event. A beacon cannot carry the explicit consent header.
      if (privacyChoice() !== 'accept') { clearOptionalIdentifiers(); return; }
      fetch('/api/v1/analytics/events', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'x-wip-visitor': visitorId(), 'X-WIP-Analytics-Consent': 'v1' },
        body: payload, keepalive: true,
      }).catch(() => {});
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(send, { timeout: 3500 });
    else window.setTimeout(send, 1800);
  }

  function bindMobileMenu() {
    const button = document.querySelector('.menu-button');
    const menu = document.getElementById('mobileMenu');
    if (!button || !menu || button.dataset.bound === 'true') return;
    button.dataset.bound = 'true';
    document.documentElement.classList.add('menu-enhanced');
    const setState = (open, restoreFocus = false) => {
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? text('Menu sluiten', 'Close menu') : text('Menu openen', 'Open menu'));
      menu.hidden = !open;
      menu.classList.toggle('is-open', open);
      if (restoreFocus) button.focus();
    };
    setState(false);
    button.addEventListener('click', () => setState(button.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (event) => { if (event.target.closest('a')) setState(false); });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') setState(false, true);
    });
    document.addEventListener('pointerdown', (event) => {
      if (!event.target.closest('.site-header')) setState(false);
    });
    document.addEventListener('focusin', (event) => {
      if (!event.target.closest('.site-header')) setState(false);
    });
    const desktop = window.matchMedia('(min-width: 1081px)');
    desktop.addEventListener('change', () => { if (desktop.matches) setState(false); });
  }

  function markActiveNavigation() {
    const normalise = (value) => value.replace(/\/index\.html$/, '').replace(/\.html$/, '').replace(/\/+$/, '') || '/';
    const path = normalise(location.pathname);
    document.querySelectorAll('.desktop-nav a,.mobile-menu>a').forEach((link) => {
      if (normalise(new URL(link.href).pathname) === path) link.setAttribute('aria-current', 'page');
    });
    if (!window.WIPLanguage?.preview) document.querySelectorAll('a[href*="nen-1090-app.pages.dev/login"]').forEach((link) => { link.href = languageUrl(APP_LOGIN_URL); });
  }

  function bindProductTabs() {
    const list = document.querySelector('.product-tabs');
    if (!list) return;
    const tabs = Array.from(list.querySelectorAll('[data-product-tab]'));
    const panels = Array.from(document.querySelectorAll('[data-product-panel]'));
    if (!tabs.length || tabs.length !== panels.length) return;
    list.setAttribute('role', 'tablist');
    const select = (index, focus = false) => {
      tabs.forEach((tab, i) => {
        tab.setAttribute('aria-selected', String(i === index));
        tab.tabIndex = i === index ? 0 : -1;
        panels[i].hidden = i !== index;
      });
      if (focus) tabs[index].focus();
    };
    tabs.forEach((tab, index) => {
      tab.id = `product-tab-${tab.dataset.productTab}`;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', panels[index].id);
      panels[index].setAttribute('role', 'tabpanel');
      panels[index].setAttribute('aria-labelledby', tab.id);
      panels[index].tabIndex = 0;
      tab.addEventListener('click', (event) => { event.preventDefault(); select(index); });
      tab.addEventListener('keydown', (event) => {
        let next;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        if (next === undefined) return;
        event.preventDefault(); select(next, true);
      });
    });
    const requested = panels.findIndex((panel) => `#${panel.id}` === location.hash);
    select(requested >= 0 ? requested : 0);
  }

  function bindImagePreview() {
    if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
    let dialog;
    let trigger;
    document.addEventListener('click', (event) => {
      const link = event.target.closest('a[data-image-preview]');
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin || !url.pathname.startsWith('/assets/images/')) return;
      event.preventDefault();
      trigger = link;
      if (!dialog) {
        dialog = document.createElement('dialog');
        dialog.className = 'image-dialog';
        dialog.setAttribute('aria-labelledby', 'image-dialog-title');
        const heading = document.createElement('div'); heading.className = 'image-dialog-heading';
        const title = document.createElement('h2'); title.id = 'image-dialog-title';
        const close = document.createElement('button'); close.type = 'button'; close.className = 'image-dialog-close'; close.autofocus = true;
        label(close, text('Sluiten', 'Close')); close.addEventListener('click', () => dialog.close());
        const zoom = document.createElement('button');
        zoom.type = 'button';
        zoom.className = 'image-dialog-close';
        zoom.setAttribute('aria-pressed', 'false');
        label(zoom, text('Ware grootte', 'Actual size', 'Originalgröße'));
        zoom.addEventListener('click', () => {
          const expanded = zoom.getAttribute('aria-pressed') !== 'true';
          zoom.setAttribute('aria-pressed', String(expanded));
          dialog.classList.toggle('actual-size', expanded);
        });
        heading.append(title, zoom, close);
        const image = document.createElement('img');
        const caption = document.createElement('p'); caption.className = 'image-dialog-caption';
        label(caption, text('Productvoorbeeld uit de demo-omgeving. Druk op Escape om te sluiten.', 'Product example from the demo environment. Press Escape to close.'));
        const viewport = document.createElement('div');
        viewport.className = 'image-dialog-viewport';
        viewport.tabIndex = 0;
        viewport.setAttribute('role', 'region');
        viewport.setAttribute('aria-labelledby', 'image-dialog-title');
        viewport.append(image);
        dialog.append(heading, viewport, caption); document.body.append(dialog);
        dialog.addEventListener('close', () => { if (trigger?.isConnected) trigger.focus(); });
        dialog.addEventListener('click', (click) => {
          if (click.target !== dialog) return;
          const box = dialog.getBoundingClientRect();
          if (click.clientX < box.left || click.clientX > box.right || click.clientY < box.top || click.clientY > box.bottom) dialog.close();
        });
      }
      const description = link.querySelector('img')?.alt || link.closest('figure')?.querySelector('img')?.alt || 'WeldInspect Pro';
      dialog.querySelector('h2').textContent = description;
      const image = dialog.querySelector('img'); image.src = url.href; image.alt = description;
      dialog.classList.remove('actual-size');
      dialog.querySelector('[aria-pressed]').setAttribute('aria-pressed','false');
      dialog.showModal();
      dialog.querySelector('.image-dialog-viewport').scrollTo(0,0);
      track('product_screen_opened', { screen: url.pathname, source: location.pathname });
    });
  }

  function prepareTeamForm() {
    const form = document.querySelector('form[data-trial-form], form[data-enterprise-form]');
    const count = form?.querySelector('[name="teamSize"]');
    if (!count) return;
    const requested = Number(new URLSearchParams(location.search).get('seats'));
    if (Number.isInteger(requested) && requested >= 1 && requested <= 1000) count.valueAsNumber = requested;

    const updateLinks = () => window.WIPLanguage?.updateTeamLinks(count.valueAsNumber);
    updateLinks();
    count.addEventListener('input', updateLinks);
    form.addEventListener('reset', () => queueMicrotask(updateLinks));
    window.addEventListener('wip:languagechange', updateLinks);
    window.addEventListener('pageshow', updateLinks);
    const topic = form.querySelector('select[name="standard"]');
    if (topic && form.dataset.formPurpose === 'contact') {
      // The workflow is stored as descriptive text by the existing lead handler.
      // Keep the original options and the default selection intact.
      const heading = document.createElement('span');
      label(heading, () => text('Onderwerp', 'Subject', 'Thema'));
      topic.parentElement.firstChild.replaceWith(heading);
      for (const item of [
        ['Abonnement en factuur', 'Subscription and billing', 'Abonnement und Rechnung'],
        ['Inloggen en toegang', 'Login and access', 'Anmeldung und Zugriff'],
        ['Technische ondersteuning', 'Technical support', 'Technische Hilfe'],
        ['Andere vraag', 'Other question', 'Andere Frage']
      ]) {
        const option = document.createElement('option');
        topic.append(option);
        label(option, () => text(...item));
      }
    }
    for (const field of form.querySelectorAll('input:not([required]),textarea:not([required]),select:not([required])')) {
      if (!field.closest('label')) continue;
      const note = document.createElement('small');
      const title = document.createElement('span');
      title.append(field.closest('label').firstChild, note);
      field.before(title);
      label(note, () => text(' (optioneel)', ' (optional)', ' (optional)'));
    }
    if (form.hasAttribute('data-trial-form')) {
      const note = document.createElement('p');
      note.className = 'form-note form-wide';
      form.querySelector('button[type=submit]').before(note);
      label(note, () => text('Na 14 dagen stopt de proef. U betaalt alleen als u zelf een abonnement bestelt.',
        'The trial ends after 14 days. You only pay if you order a subscription.',
        'Der Test endet nach 14 Tagen. Sie zahlen nur, wenn Sie ein Abonnement bestellen.'));
    }
  }

  function trialPayload(form) {
    const data = new FormData(form);
    const rawSeats = String(data.get('teamSize') || data.get('seat_count') || '1').trim();
    const seats = Number(rawSeats);
    if (!Number.isInteger(seats) || seats < 1 || seats > 1000) throw new Error(text('Kies een heel aantal gebruikers tussen 1 en 1000.', 'Choose a whole number of users between 1 and 1000.'));
    const company = String(data.get('company_name') || '').trim();
    const contact = String(data.get('contact_name') || '').trim();
    const email = String(data.get('email') || '').trim().toLowerCase();
    if (company.length < 2 || contact.length < 2 || !email) throw new Error(text('Vul uw bedrijfsnaam, contactpersoon en e-mailadres volledig in.', 'Enter your company name, contact person and email address.'));
    const standard = String(data.get('standard') || '').trim();
    const message = String(data.get('message') || '').trim();
    return { company_name: company, contact_name: contact, email, seat_count: seats, language: window.WIPLanguage?.get() || document.documentElement.lang.slice(0, 2), notes: [standard ? `Evaluation focus: ${standard}` : '', message].filter(Boolean).join('\n') };
  }

  function setFormStatus(form, state, message, login = false) {
    const success = form.querySelector('.success-box');
    const error = form.querySelector('.error-box');
    for (const [box, active] of [[success, state === 'success'], [error, state === 'error']]) {
      if (!box) continue;
      box.style.display = active ? 'block' : 'none'; label(box, '');
      if (active && message) { const content = document.createElement('span'); label(content, message); box.append(content); }
    }
    if (state === 'error' && error) {
      if (login) {
        const link = document.createElement('a'); link.href = languageUrl(APP_LOGIN_URL); label(link, text('Ga naar inloggen', 'Go to login'));
        error.append(document.createTextNode(' '), link);
      }
      error.focus();
    }
  }

  function trialError(body, status) {
    const detail = body?.detail;
    const code = body?.code || body?.error?.code || detail?.code;
    if (status === 409 || code === 'ACCOUNT_EXISTS_SIGN_IN') return { message: text('Dit e-mailadres hoort al bij een account. Log in of gebruik de bestaande activatiemail.', 'This email address already belongs to an account. Log in or use the existing activation email.'), login: true };
    if (status === 429) return { message: text('Er zijn kort achter elkaar meerdere aanvragen gedaan. Wacht even voordat u opnieuw probeert.', 'Several requests were made in a short time. Please wait before trying again.') };
    if (status === 422) return { message: text('Controleer de ingevulde gegevens, het e-mailadres en het aantal gebruikers.', 'Check your details, email address and number of users.') };
    return { message: text('De aanvraag kon niet worden bevestigd. Controleer uw e-mail voordat u opnieuw probeert, of neem contact op via info@weldinspectpro.com.', 'The request could not be confirmed. Check your email before trying again, or contact info@weldinspectpro.com.') };
  }

  function bindTrialForms() {
    // Contact and demo forms have their own enterprise lead handler. A submission
    // must never both create a trial account and send an enterprise lead.
    document.querySelectorAll('form[data-trial-form]').forEach((form) => {
      if (form.dataset.trialBound === 'true') return;
      form.dataset.trialBound = 'true';
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (form.dataset.submitting === 'true' || !form.reportValidity()) return;
        const submit = form.querySelector('button[type="submit"]');
        const original = submit?.textContent;
        let timeout;
        form.dataset.submitting = 'true'; form.setAttribute('aria-busy', 'true');
        setFormStatus(form, 'idle', '');
        if (submit) { submit.disabled = true; label(submit, text('Aanvraag versturen…', 'Sending request…')); }
        try {
          const payload = trialPayload(form);
          const controller = new AbortController();
          timeout = window.setTimeout(() => controller.abort(), 25000);
          const response = await fetch(TRIAL_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'x-wip-visitor': visitorId() }, body: JSON.stringify(payload), signal: controller.signal });
          const body = await response.json().catch(() => null);
          if (!response.ok || body?.success !== true || body?.next_step !== 'check_email') {
            const problem = trialError(body, response.status);
            setFormStatus(form, 'error', problem.message, problem.login);
            track('trial_signup_failed', { source: location.pathname, status: response.status });
            return;
          }
          setFormStatus(form, 'success', text('Uw aanvraag is ontvangen. Controleer uw e-mail en activeer uw account binnen 24 uur. Kijk ook bij ongewenste e-mail; uw proefperiode duurt 14 dagen.', 'Your request has been received. Check your email and activate your account within 24 hours. Check your spam folder too; your trial lasts 14 days.'));
          form.reset();
          track('trial_signup_submitted', { source: location.pathname, status: response.status });
        } catch (error) {
          const message = error?.name === 'AbortError' ? text('De aanvraag duurde langer dan verwacht. Controleer eerst uw e-mail voordat u opnieuw aanvraagt.', 'The request took longer than expected. Check your email before requesting access again.') : error?.message;
          setFormStatus(form, 'error', message && error?.name !== 'TypeError' ? message : trialError(null, 0).message);
        } finally {
          clearTimeout(timeout); form.dataset.submitting = 'false'; form.removeAttribute('aria-busy');
          if (submit) { submit.disabled = false; label(submit, original); }
        }
      });
    });
  }

  const initialise = () => {
    const demoNote = document.querySelector('[data-demo-note]');
    if (demoNote && window.WIPLanguage) label(demoNote, () => text('Demo zonder account', 'No account needed for the demo', 'Demo ohne Konto'));
    const film = document.querySelector('details.product-video');
    document.querySelector('.hero-links [href="#product-film"]')?.addEventListener('click', () => {
      if (film) film.open = true;
    });
    bindPrivacyChoices(); bindMobileMenu(); markActiveNavigation(); bindProductTabs(); bindImagePreview(); prepareTeamForm(); bindTrialForms();
  };
  window.addEventListener('wip:languagechange', () => {
    updatePrivacyControls();
    const menu = document.querySelector('.menu-button');
    if (menu) menu.setAttribute('aria-label', menu.getAttribute('aria-expanded') === 'true' ? text('Menu sluiten', 'Close menu') : text('Menu openen', 'Open menu'));
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise, { once: true });
  else initialise();
  window.addEventListener('load', () => track('page_view', { path: location.pathname }), { once: true });
})();
