/* WeldInspect Pro: progressive navigation, product views and trial onboarding. */
(() => {
  'use strict';
  const APP_LOGIN_URL = 'https://app.weldinspectpro.com/login';
  const TRIAL_ENDPOINT = '/api/v1/onboarding/trial-signup';
  const isDutch = () => document.documentElement.lang.toLowerCase().startsWith('nl');
  const text = (nl, en) => isDutch() ? nl : en;

  function visitorId() {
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
    const payload = JSON.stringify({ event_name: event, metadata });
    const send = () => {
      if (navigator.sendBeacon) {
        const body = new Blob([payload], { type: 'application/json' });
        if (navigator.sendBeacon('/api/v1/analytics/events', body)) return;
      }
      fetch('/api/v1/analytics/events', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-wip-visitor': visitorId() },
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
    document.querySelectorAll('a[href*="nen-1090-app.pages.dev/login"]').forEach((link) => { link.href = APP_LOGIN_URL; });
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
        close.textContent = text('Sluiten', 'Close'); close.addEventListener('click', () => dialog.close());
        heading.append(title, close);
        const image = document.createElement('img');
        const caption = document.createElement('p'); caption.className = 'image-dialog-caption';
        caption.textContent = text('Productvoorbeeld uit de demo-omgeving. Druk op Escape om te sluiten.', 'Product example from the demo environment. Press Escape to close.');
        dialog.append(heading, image, caption); document.body.append(dialog);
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
      dialog.showModal();
      track('product_screen_opened', { screen: url.pathname, source: location.pathname });
    });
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
    return { company_name: company, contact_name: contact, email, seat_count: seats, notes: [standard ? `Evaluation focus: ${standard}` : '', message].filter(Boolean).join('\n') };
  }

  function setFormStatus(form, state, message, login = false) {
    const success = form.querySelector('.success-box');
    const error = form.querySelector('.error-box');
    for (const [box, active] of [[success, state === 'success'], [error, state === 'error']]) {
      if (!box) continue;
      box.style.display = active ? 'block' : 'none'; box.textContent = active ? message : '';
    }
    if (state === 'error' && error) {
      if (login) {
        const link = document.createElement('a'); link.href = APP_LOGIN_URL; link.textContent = text('Ga naar inloggen', 'Go to login');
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
        if (submit) { submit.disabled = true; submit.textContent = text('Aanvraag versturen…', 'Sending request…'); }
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
          if (submit) { submit.disabled = false; submit.textContent = original; }
        }
      });
    });
  }

  const initialise = () => { bindMobileMenu(); markActiveNavigation(); bindProductTabs(); bindImagePreview(); bindTrialForms(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise, { once: true });
  else initialise();
  window.addEventListener('load', () => track('page_view', { path: location.pathname }), { once: true });
})();
