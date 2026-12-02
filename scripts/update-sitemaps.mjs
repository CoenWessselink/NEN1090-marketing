import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_ORIGIN, collectPages, escapeHtml, isNoindex } from './seo-utils.mjs';

const root = process.cwd();
const { pages } = collectPages(root);
const policy = JSON.parse(readFileSync(join(root, 'scripts/seo-indexing.json'), 'utf8'));
const excluded = new Set([...policy.contentReviewRequired, ...policy.transactionRoutes, ...Object.keys(policy.legacyRedirects)]);
const redirects = readFileSync(join(root, '_redirects'), 'utf8').split(/\r?\n/).map((line) => line.trim().split(/\s+/)).filter((parts) => parts.length >= 2 && !parts[0].startsWith('#') && /^30[1278]$/.test(parts[2] || '302'));
for (const [source] of redirects) if (!source.includes('*') && !source.includes(':')) excluded.add(source);
const legalPaths = new Set(['/legal', '/terms', '/privacy', '/dpa', '/acceptable-use', '/billing-refund-policy', '/service-availability']);
const urls = [...pages.entries()].filter(([url, record]) => !excluded.has(new URL(url).pathname) && !isNoindex(record.html)).map(([url]) => url).sort();
const dutch = urls.filter((url) => new URL(url).pathname.startsWith('/nl/'));
const legal = urls.filter((url) => legalPaths.has(new URL(url).pathname));
const xml = (list) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`).join('\n')}\n</urlset>\n`;
// No invented freshness dates: lastmod may be added when backed by the
// substantive content revision, not the current build date.
for (const [file, list] of [['sitemap.xml', urls], ['sitemap-nl.xml', dutch], ['legal-sitemap.xml', legal]]) writeFileSync(join(root, file), xml(list));
writeFileSync(join(root, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\nSitemap: ${SITE_ORIGIN}/sitemap-nl.xml\nSitemap: ${SITE_ORIGIN}/legal-sitemap.xml\n`);
console.log(`Sitemaps contain ${urls.length} indexable canonical URLs, ${dutch.length} Dutch URLs and ${legal.length} legal URLs. Checkout, payment outcomes, redirects and unreviewed duplicate pages are excluded.`);
