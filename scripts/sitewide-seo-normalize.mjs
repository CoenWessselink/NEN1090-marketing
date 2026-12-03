import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_ORIGIN, attributes, collectPages, decodeHtml, descriptionOf, escapeHtml, headOf, isNoindex, linkTags, metaTags, titleOf } from './seo-utils.mjs';

// Metadata only. This replaces the old normalizer which inserted generic
// keyword paragraphs and changed visible page content during an SEO repair.
const root = process.cwd();
const policy = JSON.parse(readFileSync(join(root, 'scripts/seo-indexing.json'), 'utf8'));
const blocked = new Set([...policy.contentReviewRequired, ...(policy.legalReviewRequired || []), ...policy.transactionRoutes, ...Object.keys(policy.legacyRedirects)]);
const { files, pages } = collectPages(root);
const isSearchPage = (record) => record && !blocked.has(new URL(record.canonical).pathname) && !isNoindex(record.html);
const byPath = new Map([...pages].map(([url]) => [new URL(url).pathname, url]));
let changed = 0;
let removedAlternates = 0;

function canonicalUrl(value) {
  if (typeof value !== 'string' || !value.startsWith(`${SITE_ORIGIN}/`)) return value;
  const url = new URL(value);
  if (byPath.has(url.pathname)) return value;
  const path = url.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
  const canonical = byPath.get(path) || byPath.get(path.replace(/\/$/, ''));
  return canonical ? `${canonical}${url.hash}` : value;
}

for (const record of files) {
  // Versioned legal documents are exact downloadable contract evidence.
  // Their bytes are pinned by the published legal manifest.
  if (record.file.startsWith('legal/versions/')) continue;
  if (!record.canonical) continue;
  const primary = pages.get(record.canonical) || record;
  const path = new URL(record.canonical).pathname;
  let head = headOf(record.html);
  const before = head;
  let alternateMarkup = "";
  const title = titleOf(record.html).replace(/(?:\s*\|\s*WeldInspect Pro){2,}$/i, ' | WeldInspect Pro');
  const description = descriptionOf(record.html);
  head = head.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  head = head.replace(/<meta\b[^>]*>/gi, (tag) => {
    const attrs = attributes(tag);
    if (attrs.property === 'og:title') return `<meta property="og:title" content="${escapeHtml(title)}">`;
    if (attrs.property === 'og:description') return `<meta property="og:description" content="${escapeHtml(description)}">`;
    if (attrs.property === 'og:url') return `<meta property="og:url" content="${escapeHtml(record.canonical)}">`;
    return tag;
  });

  const links = linkTags(primary.html).filter((link) => link.rel === 'alternate' && link.hreflang);
  const alternatives = links.filter((link) => {
    if (link.hreflang === 'x-default') return false;
    if (link.hreflang === primary.lang) return link.href === primary.canonical;
    const target = pages.get(link.href);
    return isSearchPage(primary) && isSearchPage(target) && target.lang === link.hreflang && linkTags(target.html).some((back) => back.rel === 'alternate' && back.hreflang === primary.lang && back.href === primary.canonical);
  });
  if (links.length) {
    if (!alternatives.some((link) => link.hreflang === primary.lang)) alternatives.unshift({ hreflang: primary.lang, href: primary.canonical });
    const declaredDefault = links.find((link) => link.hreflang === 'x-default')?.href;
    const defaultHref = alternatives.some((link) => link.href === declaredDefault) ? declaredDefault : primary.canonical;
    alternatives.push({ hreflang: 'x-default', href: defaultHref });
    removedAlternates += links.filter((link) => !alternatives.some((item) => item.hreflang === link.hreflang && item.href === link.href)).length;
    head = head.replace(/<link\b[^>]*>/gi, (tag) => {
      const attrs = attributes(tag);
      return attrs.rel === 'alternate' && attrs.hreflang ? '' : tag;
    });
    alternateMarkup = alternatives.map((link) => `<link rel="alternate" hreflang="${link.hreflang}" href="${escapeHtml(link.href)}">`).join('');
  }

  if (blocked.has(path)) {
    const robots = '<meta name="robots" content="noindex,follow">';
    let found = false;
    head = head.replace(/<meta\b[^>]*>/gi, (tag) => {
      if (attributes(tag).name?.toLowerCase() !== 'robots') return tag;
      if (found) return '';
      found = true;
      return robots;
    });
    if (!found) head += `\n${robots}\n`;
  }

  head = head.replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi, (tag, text) => {
    let data;
    try { data = JSON.parse(text); } catch { return tag; }
    function update(value) {
      if (Array.isArray(value)) return value.map(update);
      if (!value || typeof value !== 'object') return value;
      const result = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, typeof item === 'object' ? update(item) : ['url', '@id', 'item'].includes(key) ? canonicalUrl(item) : item]));
      if (result['@type'] === 'WebPage') Object.assign(result, { name: title, description, url: record.canonical, inLanguage: record.lang });
      return result;
    }
    return `<script type="application/ld+json">${JSON.stringify(update(data)).replaceAll('<', '\\u003c')}</script>`;
  });

  if (alternateMarkup) head = `${head.trimEnd()}\n${alternateMarkup}\n`;

  // Keep the operation idempotent when alternate links are regenerated.
  head = head.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trimEnd();
  if (head !== before.trimEnd()) {
    writeFileSync(join(root, record.file), record.html.replace(/(<head\b[^>]*>)[\s\S]*?(<\/head>)/i, (_match, open, close) => `${open}${head}\n${close}`), 'utf8');
    changed += 1;
  }
}
console.log(`SEO metadata updated in ${changed} HTML files; ${removedAlternates} incorrect language annotations removed or corrected. Page bodies were preserved.`);
