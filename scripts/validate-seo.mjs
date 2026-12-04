import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_ORIGIN, attributes, collectPages, decodeHtml, descriptionOf, headOf, isNoindex, linkTags, localRouteFile, titleOf } from './seo-utils.mjs';

const root = process.cwd();
const errors = [];
const { files, pages } = collectPages(root);
const policy = JSON.parse(readFileSync(join(root, 'scripts/seo-indexing.json'), 'utf8'));
const intentionallyExcluded = new Set([...policy.contentReviewRequired, ...(policy.legalReviewRequired || []), ...policy.transactionRoutes, ...Object.keys(policy.legacyRedirects)]);
const redirects = readFileSync(join(root, '_redirects'), 'utf8').split(/\r?\n/).map((line) => line.trim().split(/\s+/)).filter((parts) => parts.length >= 2 && !parts[0].startsWith('#'));
const redirectSources = new Set(redirects.map(([source]) => source));
const sitemapUrls = new Set();
const allSitemapUrls = new Map();

if (!existsSync(join(root, '404.html'))) errors.push('Missing top-level 404.html: Cloudflare would return the home page for nonexistent routes.');
else if (!isNoindex(readFileSync(join(root, '404.html'), 'utf8'))) errors.push('404.html must be noindex.');
for (const [source, destination, status] of redirects) {
  if (source === destination) errors.push(`_redirects: ${source} points to itself.`);
  if (source === '/*' && status === '200') errors.push('_redirects: catch-all 200 masks missing pages.');
  if (destination.startsWith('/') && !destination.includes(':') && !localRouteFile(destination.split(/[?#]/)[0], root) && !redirectSources.has(destination)) errors.push(`_redirects: destination ${destination} does not exist.`);
}

const sitemapNames = ['sitemap.xml', 'sitemap-nl.xml'];
if (existsSync(join(root, 'legal-sitemap.xml'))) sitemapNames.push('legal-sitemap.xml');
for (const name of sitemapNames) {
  const xml = readFileSync(join(root, name), 'utf8');
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => decodeHtml(match[1]));
  allSitemapUrls.set(name, urls);
  if (!urls.length) errors.push(`${name}: empty sitemaps must not be published.`);
  if (new Set(urls).size !== urls.length) errors.push(`${name}: duplicate URLs.`);
  if (!xml.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"')) errors.push(`${name}: missing sitemap namespace.`);
  for (const url of urls) {
    const record = pages.get(url);
    if (!record) { errors.push(`${name}: ${url} is not an existing canonical page.`); continue; }
    const path = new URL(url).pathname;
    if (isNoindex(record.html) || intentionallyExcluded.has(path) || redirectSources.has(path)) errors.push(`${name}: ${url} must not be indexed.`);
    if (!localRouteFile(path, root)) errors.push(`${name}: ${url} does not resolve to a file.`);
    if (path.endsWith('.html')) errors.push(`${name}: ${url} should use the clean canonical route.`);
    if (name === 'sitemap.xml') sitemapUrls.add(url);
  }
}

for (const { file, html, canonical, lang } of files) {
  const head = headOf(html);
  if (!head) { errors.push(`${file}: missing head.`); continue; }
  if (/<title>[^<]*&amp;(?:amp;)+/i.test(head)) errors.push(`${file}: repeated HTML escaping in title.`);
  if ((html.match(/<h1(?:\s|>)/gi) || []).length !== 1) errors.push(`${file}: expected one primary heading.`);
  if (file !== '404.html' && !canonical) errors.push(`${file}: missing canonical URL.`);
  if (canonical && intentionallyExcluded.has(new URL(canonical).pathname) && !isNoindex(html)) errors.push(`${file}: known duplicate or transaction route must remain noindex.`);
  if (!canonical) continue;
  if (!localRouteFile(new URL(canonical).pathname, root)) errors.push(`${file}: canonical target does not exist.`);
  const links = linkTags(html).filter((link) => link.rel === 'alternate' && link.hreflang);
  if (links.length && !links.some((link) => link.hreflang === lang && link.href === canonical)) errors.push(`${file}: hreflang must include its own language and URL.`);
  for (const alternate of links) {
    if (alternate.hreflang === 'x-default') {
      if (!links.some((link) => link.hreflang !== 'x-default' && link.href === alternate.href)) errors.push(`${file}: x-default is not one of this page's language versions.`);
      continue;
    }
    const target = pages.get(alternate.href);
    if (!target || target.lang !== alternate.hreflang) { errors.push(`${file}: invalid ${alternate.hreflang} alternate ${alternate.href}.`); continue; }
    if (alternate.href === canonical) continue;
    if (isNoindex(target.html)) errors.push(`${file}: hreflang links to a noindex page.`);
    if (!linkTags(target.html).some((back) => back.rel === 'alternate' && back.hreflang === lang && back.href === canonical)) errors.push(`${file}: missing return hreflang from ${alternate.href}.`);
  }
  for (const match of head.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { JSON.parse(match[1]); } catch { errors.push(`${file}: invalid structured data JSON.`); }
  }
}

const titles = new Map();
const descriptions = new Map();
for (const [url, record] of pages) {
  if (isNoindex(record.html) || redirectSources.has(new URL(url).pathname)) continue;
  if (!sitemapUrls.has(url)) errors.push(`${record.file}: indexable canonical page missing from the primary sitemap.`);
  for (const [label, value, seen] of [['title', titleOf(record.html), titles], ['description', descriptionOf(record.html), descriptions]]) {
    if (!value) errors.push(`${record.file}: missing ${label}.`);
    else if (seen.has(value)) errors.push(`${record.file}: duplicate ${label} with ${seen.get(value)}.`);
    else seen.set(value, url);
  }
}

const headers = readFileSync(join(root, '_headers'), 'utf8').replaceAll('\r\n', '\n');
for (const route of policy.transactionRoutes) {
  for (const path of [route, `${route}/`, `${route}.html`, `${route}/index.html`]) {
    const block = headers.split(/\n\s*\n/).find((item) => item.trim().startsWith(`${path}\n`));
    if (!block || !/X-Robots-Tag:\s*noindex/i.test(block) || !/Cache-Control:\s*no-store/i.test(block)) errors.push(`_headers: ${path} must have noindex and no-store.`);
  }
}
const robots = readFileSync(join(root, 'robots.txt'), 'utf8');
for (const name of allSitemapUrls.keys()) if (!robots.includes(`Sitemap: ${SITE_ORIGIN}/${name}`)) errors.push(`robots.txt: missing ${name}.`);
for (const [, url] of robots.matchAll(/^Sitemap:\s*(\S+)/gm)) {
  if (!sitemapNames.some((name) => url === `${SITE_ORIGIN}/${name}`)) errors.push(`robots.txt: ${url} is not an available sitemap.`);
}
if (/Disallow:\s*\/(?:nl\/)?checkout/i.test(robots)) errors.push('robots.txt must allow checkout crawling so noindex can be seen.');
if (errors.length) {
  console.error(`SEO validation failed (${errors.length} findings):\n${errors.join('\n')}`);
  process.exitCode = 1;
} else console.log(`SEO validated: ${pages.size} canonical routes; ${sitemapUrls.size} indexable pages; real 404, crawl rules, reciprocal languages, structured data and private checkout headers.`);
