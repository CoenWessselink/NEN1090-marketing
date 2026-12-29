/* Shared language preference for the public website and WeldInspect Pro app.
   Only source-controlled labels captured before interactive scripts are bound.
   Form values, inserted customer data and API records are never scanned. */
(() => {
  'use strict';
  const supported = new Set(['nl', 'de', 'en']);
  const names = { nl: 'Nederlands', de: 'Deutsch', en: 'English' };
  const normalise = value => String(value || '').replace(/\s+/g, ' ').trim();
  const valid = value => supported.has(value) ? value : null;
  const sourceLanguage = valid(document.documentElement.lang.slice(0, 2)) || 'en';
  const sourceTitle = document.title;
  const params = new URLSearchParams(location.search);
  const pathLanguage = valid(location.pathname.match(/^\/(nl|de|en)(?:\/|$)/)?.[1]);
  const cookie = () => valid(document.cookie.split('; ').find(item => item.startsWith('wip_language='))?.split('=')[1]);
  const stored = () => { try { return valid(localStorage.getItem('wip_language')); } catch { return null; } };
  // A published language URL wins over a remembered preference. In particular,
  // the English root URL must not silently render Dutch under an English canonical.
  const sourceRoute = location.pathname.replace(/\/index\.html$|\.html$/, '').replace(/\/$/, '') || '/';
  const indexablePage = !/noindex/i.test(document.querySelector('meta[name="robots"]')?.content || '');
  const publishedLanguage = indexablePage && window.WIP_LANGUAGE_ROUTES?.[sourceRoute] ? sourceLanguage : null;
  let language = valid(params.get('lang')) || pathLanguage || publishedLanguage || cookie() || stored() || sourceLanguage;
  const catalog = window.WIP_TEXTS || {};
  const labels = new Map();
  const attributes = [];
  const staticNodes = [];
  const metadataNodes = [];
  const structuredNodes = [];
  const legalPaths = new Set(['/legal', '/terms', '/privacy', '/dpa', '/acceptable-use', '/billing-refund-policy', '/service-availability', '/cookies', '/subprocessors', '/nl/privacy', '/nl/algemene-voorwaarden']);
  const legalPage = legalPaths.has(location.pathname.replace(/\/(?:index\.html)?$/, '').replace(/\.html$/, ''));
  const preview = /^[a-z0-9-]+\.nen1090-marketing\.pages\.dev$/i.test(location.hostname);
  const appHost = preview ? 'qa-910-1312.nen-1090-app.pages.dev' : 'app.weldinspectpro.com';
  const ownedHosts = new Set(['weldinspectpro.com', 'www.weldinspectpro.com', 'app.weldinspectpro.com', appHost]);
  const excluded = 'script,style,textarea,input,option[data-user-value],[translate="no"],[data-payment-status],[data-checkout-status],[data-enterprise-status],[data-price-total],[data-price-net],[data-price-vat],[data-seat-count],[data-seat-label]';
  const keyOf = value => Object.hasOwn(catalog, normalise(value)) ? normalise(value) : null;
  function t(value, substitutions = {}) {
    const key = keyOf(value);
    const translated = key ? catalog[key][language] || value : value;
    return String(translated).replace(/\{([a-zA-Z][\w]*)\}/g, (match, key) => Object.hasOwn(substitutions, key) ? String(substitutions[key]) : match);
  }
  function say(nl, en, de) {
    return language === 'nl' ? nl : language === 'de' ? de || t(en) : en;
  }
  function remember() {
    try { localStorage.setItem('wip_language', language); } catch { /* In-memory preference still works. */ }
    try {
      const domain = location.hostname === 'weldinspectpro.com' || location.hostname.endsWith('.weldinspectpro.com') ? '; Domain=.weldinspectpro.com' : '';
      document.cookie = `wip_language=${language}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}${domain}`;
    } catch { /* URL propagation also supports restricted browser storage. */ }
  }
  function url(raw, selected = language) {
    try {
      const target = new URL(raw, location.href);
      if (!valid(selected) || !['https:', 'http:'].includes(target.protocol) || target.username || target.password) return raw;
      if (target.origin !== location.origin && !ownedHosts.has(target.hostname)) return raw;
      if (/\.(?:pdf|txt|zip|png|jpe?g|webp|svg|mp4|vtt|xml|json)$/i.test(target.pathname) || target.pathname.startsWith('/api/') || target.pathname.startsWith('/legal/versions/')) return raw;
      if (preview && target.origin === 'https://app.weldinspectpro.com') target.hostname = appHost;
      if (target.hostname !== appHost) {
        const key = target.pathname.replace(/\/index\.html$|\.html$/, '').replace(/\/$/, '') || '/';
        const translatedPath = window.WIP_LANGUAGE_ROUTES?.[key]?.[selected];
        if (typeof translatedPath === 'string' && translatedPath.startsWith('/') && !translatedPath.startsWith('//')) target.pathname = translatedPath;
      } else if (target.pathname === '/login') {
        const next = target.searchParams.get('next');
        if (next?.startsWith('/') && !next.startsWith('//')) {
          const destination = new URL(next, target.origin);
          if (destination.origin === target.origin) { destination.searchParams.set('lang', selected); target.searchParams.set('next', destination.pathname + destination.search + destination.hash); }
        }
      }
      target.searchParams.set('lang', selected);
      return target.origin === location.origin ? target.pathname + target.search + target.hash : target.href;
    } catch { return raw; }
  }
  // Only a validated team size travels between commercial pages. Preserve
  // language-specific hrefs and local fragment links (e.g. skip navigation).
  function updateTeamLinks(count) {
    const valid = Number.isInteger(count) && count >= 1 && count <= 1000;
    for (const link of document.querySelectorAll('a[href]')) {
      if (link.getAttribute('href').startsWith('#')) continue;
      const target = new URL(link.href);
      if (target.origin !== location.origin ||
          !/^\/(?:nl\/|de\/)?(?:trial|contact|demo|pricing|prijzen)\/?$/.test(target.pathname)) continue;
      if (valid) target.searchParams.set('seats', String(count));
      else target.searchParams.delete('seats');
      link.href = target.href;
    }
  }
  function bindText(element, value) {
    if (!element) return;
    if (typeof value === 'function') { labels.set(element, value); element.textContent = String(value()); return; }
    const key = keyOf(value);
    if (key) labels.set(element, key);
    else labels.delete(element);
    element.textContent = t(value);
  }
  function protectedContent(element) {
    if (element.closest('[translate="no"]')) return true;
    const marked = element.closest('[data-no-translate]');
    const legalUi = legalPage && element.closest('[data-legal-ui]');
    if (marked && !(legalUi && marked.tagName === 'MAIN')) return true;
    return legalPage && element.closest('main') && !legalUi;
  }
  function prepareStaticLabels() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest(excluded) || protectedContent(parent)) continue;
      const key = keyOf(node.data);
      if (key) staticNodes.push({ node, key, original: node.data, current: node.data });
    }
    document.querySelectorAll('[alt],[title],[aria-label]').forEach(element => {
      if (protectedContent(element)) return;
      for (const name of ['alt', 'title', 'aria-label']) {
        const key = keyOf(element.getAttribute(name));
        if (key) attributes.push({ element, name, key, current: element.getAttribute(name) });
      }
    });
    document.querySelectorAll('meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"],meta[property="og:image:alt"],meta[name="twitter:image:alt"]').forEach(element => {
      const source = element.getAttribute('content') || '';
      metadataNodes.push({ element, source, current: source });
    });
    document.querySelectorAll('script[type="application/ld+json"]').forEach(element => {
      try { structuredNodes.push({ element, source: JSON.parse(element.textContent), current: element.textContent }); } catch { /* Leave invalid pre-existing data unchanged. */ }
    });
  }
  function localiseSchema(value) {
    if (Array.isArray(value)) return value.map(localiseSchema);
    if (!value || typeof value !== 'object') return value;
    const result = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localiseSchema(item)]));
    for (const key of ['name', 'headline', 'description', 'text', 'about']) if (typeof result[key] === 'string') result[key] = t(result[key]);
    if (result['@type'] === 'SoftwareApplication' && result['@id'] === 'https://weldinspectpro.com/#software') {
      result.url = document.querySelector('link[rel="canonical"]')?.href || result.url;
    }
    if (Object.hasOwn(result, 'inLanguage') && !Array.isArray(result.inLanguage)) result.inLanguage = legalPage ? sourceLanguage : language;
    if (result['@type'] === 'WebPage') {
      result.inLanguage = legalPage ? sourceLanguage : language;
      result.name = document.title;
      result.description = document.querySelector('meta[name="description"]')?.content || result.description;
      result.url = document.querySelector('link[rel="canonical"]')?.href || result.url;
    }
    if (result['@type'] === 'ListItem' && typeof result.item === 'string') {
      try {
        const target = new URL(result.item, location.origin);
        if (['weldinspectpro.com', 'www.weldinspectpro.com'].includes(target.hostname)) {
          const route = target.pathname.replace(/\/index\.html$|\.html$/, '').replace(/\/$/, '') || '/';
          const translated = window.WIP_LANGUAGE_ROUTES?.[route]?.[language];
          if (translated) { target.pathname = translated; result.item = target.href; }
        }
      } catch { /* Preserve non-URL schema values. */ }
    }
    return result;
  }
  function updateLinks() {
    document.querySelectorAll('a[href]').forEach(link => {
      const href = link.getAttribute('href');
      if (link.hasAttribute('data-wip-locale-link')) return;
      if (!href || href.startsWith('#') || (link.closest('[data-no-translate]') && !link.closest('[data-legal-ui]'))) return;
      link.href = url(href);
    });
  }
  function apply() {
    document.documentElement.lang = language;
    document.querySelectorAll('[data-legal-ui]').forEach(element => { element.lang = language; });
    document.title = t(sourceTitle);
    for (const item of metadataNodes) {
      if (!item.element.isConnected || item.element.content !== item.current) continue;
      item.current = t(item.source);
      item.element.content = item.current;
    }
    for (const item of structuredNodes) {
      if (!item.element.isConnected || item.element.textContent !== item.current) continue;
      item.current = JSON.stringify(localiseSchema(item.source)).replaceAll('<', '\\u003c');
      item.element.textContent = item.current;
    }
    for (const item of staticNodes) {
      if (!item.node.isConnected || item.node.data !== item.current) continue;
      const prefix = item.original.match(/^\s*/)?.[0] || '';
      const suffix = item.original.match(/\s*$/)?.[0] || '';
      item.current = prefix + t(item.key) + suffix;
      item.node.data = item.current;
    }
    for (const item of attributes) {
      if (!item.element.isConnected || item.element.getAttribute(item.name) !== item.current) continue;
      item.current = t(item.key);
      item.element.setAttribute(item.name, item.current);
    }
    for (const [element, key] of labels) {
      if (!element.isConnected) { labels.delete(element); continue; }
      element.textContent = typeof key === 'function' ? String(key()) : t(key);
    }
    document.querySelectorAll('[data-wip-language]').forEach(select => {
      select.value = language;
      select.setAttribute('aria-label', { nl: 'Taal', en: 'Language', de: 'Sprache' }[language]);
    });
    const note = document.querySelector('[data-original-language-note]');
    if (note) note.textContent = say('Dit document is in de oorspronkelijke taal gepubliceerd. De taalkeuze vertaalt de bediening; de juridische brontekst blijft ongewijzigd.', 'This document is published in its original language. The language setting translates the interface; the legal source text remains unchanged.', 'Dieses Dokument ist in seiner Originalsprache veröffentlicht. Die Sprachauswahl übersetzt die Bedienoberfläche; der rechtliche Originaltext bleibt unverändert.');
    document.querySelectorAll('video').forEach(video => {
      for (const track of Array.from(video.textTracks || [])) track.mode = track.language === language ? 'showing' : 'disabled';
    });
    document.querySelectorAll('[data-wip-locale-link]').forEach(link => {
      if (link.getAttribute('data-wip-locale-link') === language) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    updateLinks();
  }
  function set(value) {
    const next = valid(value);
    if (!next) return;
    language = next;
    remember();
    try {
      const current = new URL(url(location.href, next), location.href);
      history.replaceState(history.state, '', current.pathname + current.search + current.hash);
      if (window.WIP_LANGUAGE_ROUTES?.[current.pathname.replace(/\/$/, '') || '/']) {
        document.querySelector('link[rel="canonical"]')?.setAttribute('href', 'https://weldinspectpro.com' + current.pathname);
        document.querySelector('meta[property="og:url"]')?.setAttribute('content', 'https://weldinspectpro.com' + current.pathname);
      }
    } catch { /* No navigation is needed for language changes. */ }
    apply();
    window.dispatchEvent(new CustomEvent('wip:languagechange', { detail: { language } }));
  }
  function selector() {
    const label = document.createElement('label'); label.className = 'wip-language';
    const icon = document.createElement('span'); icon.textContent = '◎'; icon.setAttribute('aria-hidden', 'true');
    const select = document.createElement('select'); select.dataset.wipLanguage = '';
    for (const code of ['nl', 'de', 'en']) { const option = document.createElement('option'); option.value = code; option.lang = code; option.textContent = names[code]; select.append(option); }
    select.addEventListener('change', () => set(select.value)); label.append(icon, select); return label;
  }
  window.WIPLanguage = Object.freeze({ appHost, preview, get: () => language, set, t, say, url, bindText, updateTeamLinks, locale: () => ({ nl: 'nl-NL', de: 'de-DE', en: 'en-GB' })[language] });
  prepareStaticLabels();
  const hosts = [...document.querySelectorAll('.nav-actions,.mobile-menu-actions')];
  if (!hosts.length) { const header = document.querySelector('.checkout-header,.site-header,.brandbar'); if (header) hosts.push(header); }
  hosts.forEach(host => { host.querySelectorAll('.btn-lang').forEach(link => link.remove()); host.append(selector()); });
  if (!hosts.length) { const bar = document.createElement('div'); bar.className = 'wip-language-bar'; bar.append(selector()); document.body.prepend(bar); }
  if (legalPage) {
    const main = document.querySelector('main');
    if (main) { main.lang = sourceLanguage; main.dataset.noTranslate = ''; const note = document.createElement('p'); note.dataset.originalLanguageNote = ''; note.className = 'container wip-original-language'; main.before(note); }
  }
  remember(); apply();
  window.addEventListener('storage', event => { if (event.key === 'wip_language' && valid(event.newValue) && event.newValue !== language) set(event.newValue); });
})();
