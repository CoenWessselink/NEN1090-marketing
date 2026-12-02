import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Render the shared navigation into every static page. Search engines and visitors
// receive complete HTML; JavaScript only enhances the mobile menu and product tour.
const root = process.cwd();
const brand = (nl) => `<span class="brand-mark" aria-hidden="true">W</span><span><strong>WELDINSPECT <em>PRO</em></strong><small>${nl ? 'Lasinspectie &amp; dossieropbouw' : 'Weld inspection &amp; documentation'}</small></span>`;
const link = ([href, text]) => `<a href="${href}">${text}</a>`;

function shell(nl, alternate, mainId) {
  const home = nl ? '/nl/' : '/';
  const trial = nl ? '/nl/trial' : '/trial';
  const nav = nl
    ? [['/nl/lasinspectie-software', 'Platform'], ['/nl/en-1090-software', 'Normen &amp; dossier'], ['/nl/prijzen', 'Prijzen'], ['/nl/blog/', 'Kennisbank'], ['/nl/contact', 'Contact']]
    : [['/platform', 'Platform'], ['/standards', 'Standards &amp; dossiers'], ['/pricing', 'Pricing'], ['/resources', 'Resources'], ['/contact', 'Contact']];
  const login = `<a class="btn btn-ghost" href="https://app.weldinspectpro.com/login">${nl ? 'Inloggen' : 'Log in'}</a>`;
  const start = `<a class="btn btn-primary" href="${trial}">${nl ? '14 dagen proberen' : 'Try for 14 days'}</a>`;
  const language = `<a class="btn-lang" href="${alternate}" lang="${nl ? 'en' : 'nl'}" aria-label="${nl ? 'Read this website in English' : 'Lees deze website in het Nederlands'}">${nl ? 'EN' : 'NL'}</a>`;
  const header = `<a class="skip-link" href="#${mainId}">${nl ? 'Direct naar de inhoud' : 'Skip to content'}</a><header class="site-header"><div class="container nav-shell"><a class="brand" href="${home}" aria-label="WeldInspect Pro ${nl ? 'startpagina' : 'home'}">${brand(nl)}</a><nav class="desktop-nav" aria-label="${nl ? 'Hoofdnavigatie' : 'Main navigation'}">${nav.map(link).join('')}</nav><div class="nav-actions">${login}${start}${language}</div><button class="menu-button" type="button" aria-label="${nl ? 'Menu openen' : 'Open menu'}" aria-controls="mobileMenu" aria-expanded="false"><span></span><span></span><span></span></button></div><nav class="mobile-menu" id="mobileMenu" aria-label="${nl ? 'Mobiele navigatie' : 'Mobile navigation'}">${nav.map(link).join('')}<div class="mobile-menu-actions">${login}${start}${language}</div></nav></header>`;
  const columns = nl ? [
    ['Platform', [['/nl/lasinspectie-software', 'Lasinspectie'], ['/nl/wps-wpqr-software', 'WPS &amp; kwalificaties'], ['/nl/materiaaltraceerbaarheid', 'Materiaaltraceerbaarheid'], ['/nl/ce-dossier-software', 'CE-dossier'], ['/nl/lasinspectie-rapportage', 'Rapportage']]],
    ['Meer ontdekken', [['/nl/en-1090-software', 'EN 1090-documentatie'], ['/nl/blog/', 'Kennisbank'], ['/case-studies/tasche-staalbouw', 'Tasche Staalbouw'], ['/nl/demo', 'Productdemo'], ['/nl/prijzen', 'Prijzen']]],
    ['Contact &amp; informatie', [['/nl/contact', 'Contact'], ['/legal', 'Bedrijfsinformatie'], ['/terms', 'Voorwaarden'], ['/privacy', 'Privacy'], ['/dpa', 'Verwerkersovereenkomst']]],
  ] : [
    ['Platform', [['/weld-inspection-software', 'Weld inspection'], ['/wps-wpqr-software', 'WPS &amp; qualifications'], ['/material-traceability-software', 'Material traceability'], ['/ce-dossier-software', 'CE dossier'], ['/reports', 'Reporting']]],
    ['Explore', [['/en-1090-software', 'EN 1090 documentation'], ['/resources', 'Resources'], ['/case-studies/tasche-staalbouw', 'Tasche Staalbouw'], ['/demo', 'Product demo'], ['/pricing', 'Pricing']]],
    ['Contact &amp; information', [['/contact', 'Contact'], ['/legal', 'Company information'], ['/terms', 'Terms'], ['/privacy', 'Privacy'], ['/dpa', 'Data processing agreement']]],
  ];
  const footer = `<footer class="footer" id="footer"><div class="container footer-grid"><div class="footer-brand"><a class="brand" href="${home}">${brand(nl)}</a><p>${nl ? 'Projecten, inspecties en bewijs verbonden. Van werkvloer tot overdracht.' : 'Projects, inspections and evidence, connected. From the shop floor to handover.'}</p><a class="footer-email" href="mailto:info@weldinspectpro.com">info@weldinspectpro.com</a></div>${columns.map(([title, links]) => `<div><h2 class="footer-heading">${title}</h2>${links.map(link).join('')}</div>`).join('')}</div><div class="container copyright"><span>© 2026 WeldInspect Pro</span><span>${nl ? 'Gemaakt voor de praktijk van staalbouw en lasinspectie.' : 'Built for steel construction and weld inspection teams.'}</span></div></footer>`;
  return { header, footer };
}

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (['.git', 'node_modules', 'dist', 'playwright-report', 'test-results'].includes(entry.name)) return [];
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : entry.name.endsWith('.html') ? [path] : [];
  });
}

let updated = 0;
for (const path of files(root)) {
  let html = readFileSync(path, 'utf8');
  if (!/<html\b/i.test(html)) continue;
  const nl = /<html[^>]+lang=["']nl(?:-|["'])/i.test(html);
  const alternateLink = (html.match(/<link\b[^>]+>/gi) || []).find((tag) => new RegExp(`hreflang=["']${nl ? 'en' : 'nl'}["']`, 'i').test(tag));
  const alternate = alternateLink?.match(/\bhref=["']([^"']+)["']/i)?.[1]?.replace('https://weldinspectpro.com', '') || (nl ? '/' : '/nl/');
  const mainId = html.match(/<main\b[^>]*\bid=["']([^"']+)["']/i)?.[1] || 'main-content';
  const { header, footer } = shell(nl, alternate, mainId);
  // Checkout keeps a focused header and its working data hooks.
  if (/<header\b[^>]*class=["'][^"']*site-header/.test(html)) {
    html = html.replace(/(?:<a class="skip-link"[^>]*>[\s\S]*?<\/a>)?<header\b[^>]*class=["'][^"']*site-header[^>]*>[\s\S]*?<\/header>/i, header);
  }
  if (/<footer\b/.test(html)) html = html.replace(/<footer\b[\s\S]*?<\/footer>/i, footer);
  html = html.replace(/<main\b([^>]*)>/i, (match, attrs) => `<main${/\bid=/.test(attrs) ? '' : ' id="main-content"'}${/\btabindex=/.test(attrs) ? '' : ' tabindex="-1"'}${attrs}>`);
  // One explicit stylesheet avoids runtime style injection and repeated overrides.
  html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>\s*/gi, '');
  html = html.replace(/<\/head>/i, '<link rel="stylesheet" href="/assets/css/site.css?v=20261202">\n</head>');
  html = html.replace(/<script\b[^>]*src=["']\/assets\/js\/(?:enterprise|mobile-menu-fix|global-header)\.js[^"']*["'][^>]*>\s*<\/script>/gi, '');
  html = html.replace(/src=["']\/assets\/js\/site\.js[^"']*["']/g, 'src="/assets/js/site.js?v=20261202"');
  // Below-the-fold imagery never competes with the first product view.
  const mainStart = html.indexOf('<main');
  const firstSectionEnd = html.indexOf('</section>', mainStart);
  if (firstSectionEnd >= 0) {
    html = html.slice(0, firstSectionEnd) + html.slice(firstSectionEnd).replace(/<img\b([^>]+)>/gi, (full, attrs) => {
      attrs = attrs.replace(/\sloading=["'][^"']*["']/g, '').replace(/\sfetchpriority=["']high["']/g, '').replace(/\s*\/\s*$/, '');
      return `<img${attrs} loading="lazy">`;
    });
  }
  html = html.replace(/<img\b([^>]+)>/gi, (full, attrs) => {
    // Both HTML and XHTML-style source images occur in the legacy pages.
    attrs = attrs.replace(/\/\s+(?=loading=)/g, ' ').replace(/\s*\/\s*$/, '');
    if (/src=["']\/assets\/images\/screenshots\/real-app-(?:dashboard|projects|reports|settings|billing)-clean\.webp["']/.test(attrs)) {
      if (!/\bwidth=/.test(attrs)) attrs += ' width="1160"';
      if (!/\bheight=/.test(attrs)) attrs += ' height="806"';
    }
    if (/src=["']\/assets\/images\/screenshots\/r01-(?:projects|dashboard|reports)-demo\.png["']/.test(attrs)) {
      if (!/\bwidth=/.test(attrs)) attrs += ' width="1440"';
      if (!/\bheight=/.test(attrs)) attrs += ' height="960"';
    }
    if (!/\bdecoding=/.test(attrs)) attrs += ' decoding="async"';
    return `<img${attrs}>`;
  });
  if (html !== readFileSync(path, 'utf8')) { writeFileSync(path, html); updated += 1; }
}
console.log(`Refreshed shared shell and styles on ${updated} static pages.`);
