import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const SITE_ORIGIN = 'https://weldinspectpro.com';
const ignoredDirectories = new Set(['.git', '.github', '.wrangler', 'node_modules', 'dist', 'test-results', 'playwright-report']);

export function htmlFiles(root = process.cwd(), directory = root) {
  return readdirSync(directory).sort().flatMap((entry) => {
    if (ignoredDirectories.has(entry)) return [];
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return htmlFiles(root, path);
    return entry.endsWith('.html') ? [path.slice(root.length + 1).replaceAll('\\', '/')] : [];
  });
}

export function decodeHtml(value = '') {
  const named = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', copy: '©' };
  let result = String(value);
  for (let pass = 0; pass < 4; pass += 1) {
    const next = result.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp|copy);/gi, (whole, entity) => {
      if (entity[0] !== '#') return named[entity.toLowerCase()] ?? whole;
      const point = parseInt(entity.slice(entity[1].toLowerCase() === 'x' ? 2 : 1), entity[1].toLowerCase() === 'x' ? 16 : 10);
      return Number.isFinite(point) && point <= 0x10ffff ? String.fromCodePoint(point) : whole;
    });
    if (next === result) break;
    result = next;
  }
  return result;
}

export const escapeHtml = (value) => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/gs)].map((match) => [match[1].toLowerCase(), decodeHtml(match[3])]));
export const headOf = (html) => html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] || '';
export const linkTags = (html) => [...headOf(html).matchAll(/<link\b[^>]*>/gi)].map((match) => ({ tag: match[0], ...attributes(match[0]) }));
export const metaTags = (html) => [...headOf(html).matchAll(/<meta\b[^>]*>/gi)].map((match) => ({ tag: match[0], ...attributes(match[0]) }));
export const canonicalOf = (html) => linkTags(html).find((link) => link.rel === 'canonical')?.href;
export const languageOf = (html) => attributes(html.match(/<html\b[^>]*>/i)?.[0] || '').lang?.toLowerCase() || 'en';
export const isNoindex = (html) => metaTags(html).some((meta) => meta.name?.toLowerCase() === 'robots' && /(?:^|[,\s])noindex(?:$|[,\s])/i.test(meta.content || ''));
export const titleOf = (html) => decodeHtml(headOf(html).match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').trim();
export const descriptionOf = (html) => metaTags(html).find((meta) => meta.name?.toLowerCase() === 'description')?.content || '';

export function collectPages(root = process.cwd()) {
  const files = htmlFiles(root).map((file) => {
    const html = readFileSync(join(root, file), 'utf8');
    return { file, html, canonical: canonicalOf(html), lang: languageOf(html) };
  });
  const pages = new Map();
  for (const record of files) {
    if (!record.canonical?.startsWith(`${SITE_ORIGIN}/`)) continue;
    const current = pages.get(record.canonical);
    // The .html source and clean-route index may contain different presentation.
    // Prefer the editable .html source for metadata without copying its body.
    if (!current || (current.file.endsWith('/index.html') && !record.file.endsWith('/index.html'))) pages.set(record.canonical, record);
  }
  return { files, pages };
}

export function localRouteFile(pathname, root = process.cwd()) {
  const clean = decodeURIComponent(pathname).replace(/^\//, '');
  if (clean.split('/').includes('..')) return null;
  const candidates = pathname === '/' ? ['index.html'] : [clean, `${clean}.html`, `${clean.replace(/\/$/, '')}/index.html`];
  return candidates.find((candidate) => existsSync(join(root, candidate)) && statSync(join(root, candidate)).isFile()) || null;
}
