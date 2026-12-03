(() => {
  'use strict';
  const say = (dutch, english, german) => window.WIPLanguage?.say(dutch, english, german) || (document.documentElement.lang.startsWith('nl') ? dutch : english);
  const label = (element, value) => window.WIPLanguage ? window.WIPLanguage.bindText(element, value) : element && (element.textContent = typeof value === 'function' ? value() : value);
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  document.querySelectorAll('[data-enterprise-form]').forEach((form) => {
    if (form.dataset.enterpriseBound === 'true') return;
    form.dataset.enterpriseBound = 'true';
    form.method = 'post';
    form.action = '/api/v1/billing/enterprise-leads';
    const feedback = form.querySelector('[data-enterprise-status]') || document.querySelector('[data-enterprise-status]');
    const button = form.querySelector('[type="submit"]');
    let pending = null;
    let sending = false;
    let uncertain = false;
    const buttonLabel = button?.textContent;
    const controls = new Map(Array.from(form.querySelectorAll('input, select, textarea, button')).map(control => [control, control.disabled]));
    function lock() {
      form.setAttribute('aria-busy', String(sending));
      controls.forEach((disabled, control) => { control.disabled = disabled || (control === button ? sending : sending || uncertain); });
      if (button) label(button, sending ? say('Aanvraag versturen…', 'Sending request…') : uncertain ? say('Dezelfde aanvraag hervatten', 'Resume the same request') : buttonLabel);
    }
    function status(message, kind = '') {
      if (!feedback) return;
      feedback.className = `status-box${kind ? ` ${kind}` : ''}`;
      label(feedback, message);
      feedback.hidden = false;
      feedback.setAttribute('role', kind === 'error' ? 'alert' : 'status');
      feedback.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');
      feedback.tabIndex = -1;
      if (kind) feedback.focus();
    }
    function payload() {
      const data = Object.fromEntries(new FormData(form).entries());
      const clean = (key) => String(data[key] || '').trim();
      const team = clean('estimated_users') || clean('teamSize');
      const count = team ? Number(team) : null;
      const purpose = ['contact', 'demo', 'enterprise'].includes(form.dataset.formPurpose) ? form.dataset.formPurpose : /(?:^|\/)demo(?:\/|\.|$)/.test(location.pathname) ? 'demo' : 'contact';
      return { language: window.WIPLanguage?.get() || document.documentElement.lang.slice(0, 2), company_name: clean('company_name'), contact_name: clean('contact_name'), email: clean('email').toLowerCase(), phone: clean('phone') || null, estimated_users: Number.isInteger(count) && count >= 1 && count <= 10000 ? count : null, locations: clean('locations') || null, message: [team && !(Number.isInteger(count) && count >= 1 && count <= 10000) ? `${say('Teamgrootte', 'Team size')}: ${team}` : '', clean('message')].filter(Boolean).join('\n').slice(0, 4000) || null, purpose, workflow: (clean('workflow') || clean('standard')).slice(0, 200) || null };
    }
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (sending || !form.reportValidity()) return;
      if (!globalThis.crypto?.randomUUID) { status(say('Het formulier kan in deze browser niet veilig worden verstuurd. Mail naar info@weldinspectpro.com.', 'This browser cannot safely submit the form. Email info@weldinspectpro.com.'), 'error'); return; }
      if (!uncertain) {
        const data = payload();
        const fingerprint = JSON.stringify(data);
        if (!pending || pending.fingerprint !== fingerprint) pending = { fingerprint, body: { ...data, request_key: crypto.randomUUID() } };
      }
      sending = true;
      lock();
      status(say('Uw aanvraag wordt vastgelegd…', 'Saving your request…'));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await fetch('/api/v1/billing/enterprise-leads', { method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(pending.body) });
        const body = await response.json().catch(() => null);
        // email_delivery is part of the durable receipt contract. Its presence
        // distinguishes the new persisted receipt from the historic unverified response.
        if (!response.ok || body?.ok !== true || body.status !== 'received' || !uuid.test(String(body.lead_id || '')) || !Object.hasOwn(body, 'email_delivery')) throw Object.assign(new Error('Request receipt not confirmed'), { rejected: response.status === 422, validation: response.status === 422 });
        status(() => say(`Uw aanvraag is ontvangen. Referentie: ${body.lead_id}.`, `Your request has been received. Reference: ${body.lead_id}.`, `Ihre Anfrage ist eingegangen. Referenz: ${body.lead_id}.`), 'success');
        pending = null;
        uncertain = false;
        form.reset();
      } catch (error) {
        uncertain = !error.rejected;
        if (!uncertain) pending = null;
        status(error.validation ? say('Controleer de ingevulde gegevens en verstuur uw aanvraag opnieuw.', 'Check the entered details and submit your request again.') : say('De ontvangst kon niet worden bevestigd. Probeer dezelfde aanvraag opnieuw of mail naar info@weldinspectpro.com.', 'Receipt could not be confirmed. Retry the same request or email info@weldinspectpro.com.'), 'error');
      } finally {
        clearTimeout(timer);
        sending = false;
        lock();
      }
    });
  });
})();
