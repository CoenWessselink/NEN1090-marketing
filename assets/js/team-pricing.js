/* Compare published gross prices in cents. Checkout still requests the final
   quote from the billing service and receives only the cycle and seat count. */
(() => {
  'use strict';
  const cards = document.querySelector('.pricing-cards[data-monthly-cents][data-yearly-cents]');
  const intro = document.querySelector('.pricing-intro .container');
  const language = window.WIPLanguage;
  if (!cards || !intro || !language) return;

  const plans = ['monthly', 'yearly'].map(cycle => {
    const link = cards.querySelector(`a[href*="checkout?cycle=${cycle}"]`);
    return { cycle, link, href: link?.href, unit: Number(cards.dataset[cycle + 'Cents']) };
  });
  if (plans.some(plan => !plan.link || !Number.isSafeInteger(plan.unit) || plan.unit <= 0)) return;

  const panel = document.createElement('div');
  panel.className = 'team-prices';
  panel.innerHTML = `
    <div class="team-count">
      <label for="team-size"></label>
      <div>
        <button type="button" data-less>−</button>
        <input id="team-size" type="number" inputmode="numeric" min="1" max="1000" step="1" value="1" required aria-describedby="team-help">
        <button type="button" data-more>+</button>
      </div>
    </div>
    <dl aria-live="polite" aria-atomic="true">
      <div><dt></dt><dd data-monthly></dd></div>
      <div><dt></dt><dd data-yearly></dd></div>
      <div><dt></dt><dd data-saving></dd></div>
    </dl>
    <p role="status" id="team-help"></p>`;
  const input = panel.querySelector('input');
  const selected = Number(new URLSearchParams(location.search).get('seats'));
  if (Number.isInteger(selected) && selected >= Number(input.min) && selected <= Number(input.max)) input.valueAsNumber = selected;
  const less = panel.querySelector('[data-less]');
  const more = panel.querySelector('[data-more]');
  const help = panel.querySelector('#team-help');
  const { say } = language;
  const labels = [
    () => say('Aantal gebruikers', 'Number of users', 'Benutzeranzahl'),
    () => say('Per maand', 'Per month', 'Pro Monat'),
    () => say('Per jaar', 'Per year', 'Pro Jahr'),
    () => say('Jaarbesparing', 'Annual savings', 'Ersparnis pro Jahr')
  ];
  for (const plan of plans) {
    plan.summary = document.createElement('small');
    plan.summary.className = 'team-summary';
    plan.link.before(plan.summary);
    plan.link.addEventListener('click', event => {
      if (!input.validity.valid) {
        event.preventDefault();
        input.focus();
      }
    });
  }
  intro.append(panel);

  function render() {
    const valid = input.validity.valid;
    const count = input.valueAsNumber;
    const formatter = new Intl.NumberFormat(language.locale(), { style: 'currency', currency: 'EUR' });
    const money = cents => valid ? formatter.format(count * cents / 100) : '—';
    less.disabled = valid && count === Number(input.min);
    more.disabled = valid && count === Number(input.max);
    input.setAttribute('aria-invalid', String(!valid));
    const message = valid
      ? say('Teamprijzen inclusief btw. De jaarbesparing is het verschil met twaalf maandbetalingen.',
        'Team totals include VAT. Annual savings are compared with twelve monthly payments.',
        'Teampreise inkl. MwSt. Die Ersparnis bezieht sich auf zwölf Monatszahlungen.')
      : say('Kies een heel aantal gebruikers tussen 1 en 1000.', 'Choose a whole number of users between 1 and 1000.',
        'Wählen Sie eine ganze Zahl zwischen 1 und 1000.');
    if (help.textContent !== message) help.textContent = message;
    const users = say('gebruikers', 'users', 'Benutzer');
    for (const plan of plans) {
      panel.querySelector(`[data-${plan.cycle}]`).textContent = money(plan.unit);
      plan.summary.hidden = valid && count === 1;
      if (valid) {
        const url = new URL(plan.href);
        url.searchParams.set('seats', String(count));
        plan.link.href = language.url(url.href);
        plan.link.removeAttribute('aria-disabled');
        plan.summary.textContent = `${count} ${users} · ${money(plan.unit)}`;
      } else {
        plan.link.removeAttribute('href');
        plan.link.setAttribute('aria-disabled', 'true');
        plan.summary.textContent = help.textContent;
      }
    }
    language.updateTeamLinks(valid ? count : null);
    panel.querySelector('[data-saving]').textContent = money(12 * plans[0].unit - plans[1].unit);
  }

  function localise() {
    panel.querySelectorAll('label,dt').forEach((el, index) => { el.textContent = labels[index](); });
    less.setAttribute('aria-label', say('Eén gebruiker minder', 'Remove one user', 'Einen Benutzer weniger'));
    more.setAttribute('aria-label', say('Eén gebruiker meer', 'Add one user', 'Einen Benutzer mehr'));
    render();
  }

  function changeCount() {
    render();
    // A refresh or browser Back restores only the validated count. Never put
    // calculated amounts in the URL or add one history entry per keystroke.
    const url = new URL(location.href);
    if (input.validity.valid) url.searchParams.set('seats', String(input.valueAsNumber));
    else url.searchParams.delete('seats');
    try { history.replaceState(history.state, '', url.href); } catch { /* Restricted browsing still supports the calculator. */ }
  }

  input.addEventListener('input', changeCount);
  less.addEventListener('click', () => { input.stepDown(); changeCount(); });
  more.addEventListener('click', () => { input.stepUp(); changeCount(); });
  window.addEventListener('wip:languagechange', localise);
  window.addEventListener('pageshow', render);
  localise();
})();
