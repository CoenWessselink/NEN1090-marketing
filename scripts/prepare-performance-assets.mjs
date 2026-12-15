import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import sharp from 'sharp';
import { runInNewContext } from 'node:vm';

const shared = ['assets/css/site.css', 'assets/js/site.js', 'assets/js/enterprise-flow.js', 'assets/js/checkout-flow.js',
  'assets/css/language.css', 'assets/js/language.js', 'assets/i18n/catalog.js', 'assets/js/checkout-legacy-return.js',
  'assets/css/team-pricing.css', 'assets/js/team-pricing.js'];
const screenshots = ['r01-projects-demo', 'r01-dashboard-demo', 'r01-reports-demo'].map(name => `assets/images/screenshots/${name}.png`);
const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);


const homepages = ['index.html', 'nl/index.html', 'de/index.html'];
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', copy: '©', hellip: '…', middot: '·', euro: '€' };
const normalise = text => String(text).replace(/\s+/g, ' ').trim();
const decode = text => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity) => {
  if (entity[0] !== '#') return entities[entity] ?? whole;
  const n = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
});

// Every published home page is pretranslated. It only needs the keys that can
// occur on those pages, plus shared UI messages from the two runtime scripts.
export function homepageCatalog(full, sources) {
  const sandbox = { window: {} };
  runInNewContext(full, sandbox, { timeout: 5000 });
  const { WIP_TEXTS: all, WIP_LANGUAGE_ROUTES: routes } = sandbox.window;
  if (!all || !routes) throw new Error('Invalid full language catalog');
  const searchable = sources.map(source => normalise(decode(source))).join('\n');
  const selected = Object.fromEntries(Object.entries(all).filter(([key, values]) =>
    [key, ...Object.values(values)].some(value => value && searchable.includes(normalise(value)))));
  if (!Object.keys(selected).length) throw new Error('Empty home language catalog');
  const json = value => JSON.stringify(value).replaceAll('<', '\\u003c');
  return '/* Generated homepage translations; other pages retain the full catalog. */\nwindow.WIP_TEXTS = ' + json(selected) + ';\nwindow.WIP_LANGUAGE_ROUTES = ' + json(routes) + ';\n';
}

/**
 * Derive immutable, content-addressed assets in the built release only.
 * Source URLs and original PNGs stay available, including full-size zoom links.
 * HTML remains revalidated and transactional/API cache policies are untouched.
 */
export async function preparePerformanceAssets(output, releaseFiles) {
  const assetMap = new Map();
  const manifest = [];
  for (const source of [...shared, ...screenshots]) {
    if (!releaseFiles.includes(source)) throw new Error(`Missing performance source: ${source}`);
    const bytes = await readFile(join(output, source));
    const image = screenshots.includes(source);
    const encoded = image ? await sharp(bytes).webp({ lossless: true, effort: 6 }).toBuffer() : bytes;
    const stem = source.slice(0, -extname(source).length);
    const target = `${stem}.${fingerprint(encoded)}${image ? '.webp' : extname(source)}`;
    await writeFile(join(output, target), encoded);
    releaseFiles.push(target);
    assetMap.set('/' + source, '/' + target);
    manifest.push({ source, target, originalBytes: bytes.length, optimizedBytes: encoded.length, lossless: true });
  }
  let compactHome;
  if (homepages.every(name => releaseFiles.includes(name))) {
    const source = 'assets/i18n/catalog.js';
    const original = await readFile(join(output, source), 'utf8');
    const inputs = await Promise.all([...homepages, 'assets/js/language.js', 'assets/js/site.js'].map(name => readFile(join(output, name), 'utf8')));
    const encoded = Buffer.from(homepageCatalog(original, inputs), 'utf8');
    const target = 'assets/i18n/home-catalog.' + fingerprint(encoded) + '.js';
    await writeFile(join(output, target), encoded);
    releaseFiles.push(target);
    compactHome = '/' + target;
    manifest.push({ source, target, originalBytes: Buffer.byteLength(original), optimizedBytes: encoded.length, scope: 'homepages' });
  }
  for (const name of releaseFiles.filter(name => name.endsWith('.html'))) {
    const original = await readFile(join(output, name), 'utf8');
    const updated = original.replace(/<(script|link|img|video)\b[^>]*>/gi, (tag, kind) => {
      const attribute = kind.toLowerCase() === 'link' ? 'href' : kind.toLowerCase() === 'video' ? 'poster' : 'src';
      const rewritten = tag.replace(new RegExp(`(\\b${attribute}\\s*=\\s*)(["'])([^"']+)\\2`, 'i'), (match, prefix, quote, url) => {
        const base = url.split('?')[0];
        const replacement = compactHome && homepages.includes(name) && base === '/assets/i18n/catalog.js' ? compactHome : assetMap.get(base);
        return replacement ? prefix + quote + replacement + quote : match;
      });
      // These scripts are ordered and have no downstream inline consumer.
      // Let the browser render the already-localized HTML before hydration.
      if (compactHome && homepages.includes(name) && kind.toLowerCase() === 'script' &&
          /src=["']\/assets\/(?:i18n\/home-catalog|js\/(?:language|site))\.[a-f0-9]{16}\.js["']/i.test(rewritten) &&
          !/\bdefer\b/i.test(rewritten)) return rewritten.replace(/^<script\b/i, '<script defer');
      return rewritten;
    });
    if (updated !== original) await writeFile(join(output, name), updated);
  }
  const headerPath = join(output, '_headers');
  const originalHeaders = await readFile(headerPath, 'utf8');
  const immutable = manifest.map(asset => `/${asset.target}\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n`).join('\n');
  await writeFile(headerPath, originalHeaders.trimEnd() + '\n\n# Built, content-addressed assets: each byte change produces a new URL.\n' + immutable);
  return manifest;
}
