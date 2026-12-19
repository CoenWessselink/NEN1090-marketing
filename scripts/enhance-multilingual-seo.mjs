import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_ORIGIN, attributes, collectPages, descriptionOf, escapeHtml, isNoindex, linkTags, localRouteFile, titleOf } from './seo-utils.mjs';

const root = process.cwd();
const routeMap = JSON.parse(readFileSync(join(root, 'scripts/i18n/route-map.json'), 'utf8'));
const metadata = JSON.parse(readFileSync(join(root, 'scripts/seo-metadata.json'), 'utf8'));
const source = JSON.parse(readFileSync(join(root, 'scripts/i18n/source.json'), 'utf8'));
const translationsFile = join(root, 'scripts/i18n/translations-seo.json');
const translations = existsSync(translationsFile) ? JSON.parse(readFileSync(translationsFile, 'utf8')) : {};
const examples = JSON.parse(readFileSync(join(root, 'scripts/i18n/landing-examples.json'), 'utf8'));
const examplesByRoute = new Map(examples.flatMap(example =>
  Object.values(routeMap[example.route]).map(route => [route, example])
));
const metadataByRoute = new Map();
for (const item of metadata) {
  const group = routeMap[item.route];
  if (!group) throw new Error(`Unknown metadata route ${item.route}`);
  for (const [language, route] of Object.entries(group)) metadataByRoute.set(route, { item, language });
}
const labels = { nl: 'Taal', en: 'Language', de: 'Sprache' };
const names = { nl: 'Nederlands', en: 'English', de: 'Deutsch' };
const locales = { nl: 'nl_NL', en: 'en_GB', de: 'de_DE' };
const keyOf = pathname => pathname.replace(/\/index\.html$|\.html$/, '').replace(/\/$/, '') || '/';
const siblingFile = join(root, 'scripts/seo-route-siblings.json');
const generatedSiblings = new Set(existsSync(siblingFile) ? JSON.parse(readFileSync(siblingFile, 'utf8')) : []);
const { files } = collectPages(root);
let changed = 0, localisedLinks = 0, routeSiblings = 0;

for (const record of files) {
  // Published legal evidence and payment screens do not belong in this SEO pass.
  if (record.file.startsWith('legal/') || !record.canonical || isNoindex(record.html)) continue;
  const pathname = new URL(record.canonical).pathname;
  // Use one newline convention before inserting head tags so Windows and CI
  // produce identical whitespace around generated metadata.
  let html = record.html.replaceAll('\r\n', '\n');
  const example = examplesByRoute.get(pathname);
  if (example) {
    // Replace the generic introduction in both physical versions of this route.
    const intro = /(<div class="search-intro"><span class="kicker">[^<]*<\/span>)<h2>[^<]*<\/h2><p>[^<]*<\/p><\/div>/;
    if (!intro.test(html)) throw new Error(`Missing landing introduction in ${record.file}`);
    const title = escapeHtml(example.title[record.lang]);
    const body = escapeHtml(example.body[record.lang]);
    html = html.replace(intro, (_, prefix) => `${prefix}<h2>${title}</h2><p>${body}</p></div>`);
  }
  const spec = metadataByRoute.get(pathname);
  if (spec) {
    const values = spec.item[record.lang];
    if (!values) throw new Error(`Missing metadata language ${record.lang} for ${pathname}`);
    for (const [index, oldValue] of [titleOf(html), descriptionOf(html)].entries()) {
      const translated = Object.fromEntries(['nl', 'en', 'de'].map(lang => [lang, spec.item[lang][index]]));
      for (const entry of source.filter(entry => [entry.key, entry.en, entry.nl].includes(oldValue))) translations[entry.id] = translated;
    }
    html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, `<title>${escapeHtml(values[0])}</title>`);
    html = html.replace(/<meta\b[^>]*>/gi, tag => {
      const attrs = attributes(tag);
      if (attrs.name === 'description') return `<meta name="description" content="${escapeHtml(values[1])}">`;
      if (attrs.property === 'og:title' || attrs.name === 'twitter:title') return tag.replace(/content=(["'])(.*?)\1/i, `content="${escapeHtml(values[0])}"`);
      if (attrs.property === 'og:description' || attrs.name === 'twitter:description') return tag.replace(/content=(["'])(.*?)\1/i, `content="${escapeHtml(values[1])}"`);
      return tag;
    });
  }
  const alternatives = linkTags(html).filter(link => ['nl', 'en', 'de'].includes(link.hreflang));
  html = html.replace(/<meta\b[^>]*>/gi, tag => /^og:locale(?::alternate)?$/.test(attributes(tag).property || '') ? '' : tag);
  const ogLocale = [`<meta property="og:locale" content="${locales[record.lang]}">`, ...alternatives.filter(link => link.hreflang !== record.lang).map(link => `<meta property="og:locale:alternate" content="${locales[link.hreflang]}">`)].join('');
  html = html.replace(/<\/head>/i, `${ogLocale}</head>`);
  html = html.replace(/<a\b[^>]*>/gi, tag => {
    const attrs = attributes(tag);
    if (!attrs.href || attrs.href.startsWith('#') || attrs['data-wip-locale-link'] !== undefined || /btn-lang/.test(attrs.class || '')) return tag;
    let target;
    try { target = new URL(attrs.href, record.canonical); } catch { return tag; }
    if (target.origin !== SITE_ORIGIN || target.pathname.startsWith('/legal/versions/')) return tag;
    const translated = routeMap[keyOf(target.pathname)]?.[record.lang];
    if (!translated || !localRouteFile(translated, root)) return tag;
    const desired = translated + target.search + target.hash;
    if (desired === attrs.href) return tag;
    localisedLinks++;
    return tag.replace(/href=(["'])(.*?)\1/i, `href="${escapeHtml(desired)}"`);
  });
  html = html.replace(/<nav\b[^>]*data-wip-language-links[^>]*>[\s\S]*?<\/nav>/gi, '');
  if (alternatives.length === 3 && /<\/footer>/i.test(html)) {
    const nav = `<nav class="container wip-language-links" data-wip-language-links="" aria-label="${labels[record.lang]}">${['nl', 'en', 'de'].map(language => {
      const target = alternatives.find(link => link.hreflang === language);
      return `<a href="${escapeHtml(new URL(target.href).pathname)}" hreflang="${language}" lang="${language}" translate="no" data-wip-locale-link="${language}"${language === record.lang ? ' aria-current="page"' : ''}>${names[language]}</a>`;
    }).join('')}</nav>`;
    html = html.replace(/<\/footer>/i, `${nav}</footer>`);
  }
  if (html !== record.html) { writeFileSync(join(root, record.file), html, 'utf8'); changed++; }
}

// Cloudflare Pages redirects directory-only routes to a trailing slash. A
// sibling HTML source keeps the existing clean canonical URL directly served,
// matching original EN/NL pages without changing established language URLs.
for (const record of files) {
  if (!record.file.endsWith('/index.html') || !record.canonical || record.file.startsWith('legal/')) continue;
  const pathname = new URL(record.canonical).pathname;
  if (pathname.endsWith('/')) continue;
  const name = pathname.slice(1) + '.html';
  const sibling = join(root, name);
  if (generatedSiblings.has(name)) copyFileSync(join(root, record.file), sibling);
  else if (!existsSync(sibling) && !isNoindex(record.html)) {
    copyFileSync(join(root, record.file), sibling); generatedSiblings.add(name); routeSiblings++;
  }
}
writeFileSync(siblingFile, JSON.stringify([...generatedSiblings].sort(), null, 2) + '\n');
writeFileSync(translationsFile, JSON.stringify(Object.fromEntries(Object.entries(translations).sort(([a], [b]) => a.localeCompare(b))), null, 2) + '\n');
console.log(`Multilingual SEO: updated ${changed} HTML files, localised ${localisedLinks} source links, created ${routeSiblings} direct canonical routes.`);
