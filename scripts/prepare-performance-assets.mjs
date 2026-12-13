import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import sharp from 'sharp';

const shared = ['assets/css/site.css', 'assets/js/site.js', 'assets/js/enterprise-flow.js', 'assets/js/checkout-flow.js',
  'assets/css/language.css', 'assets/js/language.js', 'assets/i18n/catalog.js', 'assets/js/checkout-legacy-return.js',
  'assets/css/team-pricing.css', 'assets/js/team-pricing.js'];
const screenshots = ['r01-projects-demo', 'r01-dashboard-demo', 'r01-reports-demo'].map(name => `assets/images/screenshots/${name}.png`);
const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);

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
  for (const name of releaseFiles.filter(name => name.endsWith('.html'))) {
    const original = await readFile(join(output, name), 'utf8');
    const updated = original.replace(/<(script|link|img|video)\b[^>]*>/gi, (tag, kind) => {
      const attribute = kind.toLowerCase() === 'link' ? 'href' : kind.toLowerCase() === 'video' ? 'poster' : 'src';
      return tag.replace(new RegExp(`(\\b${attribute}\\s*=\\s*)(["'])([^"']+)\\2`, 'i'), (match, prefix, quote, url) => {
        const replacement = assetMap.get(url.split('?')[0]);
        return replacement ? prefix + quote + replacement + quote : match;
      });
    });
    if (updated !== original) await writeFile(join(output, name), updated);
  }
  const headerPath = join(output, '_headers');
  const originalHeaders = await readFile(headerPath, 'utf8');
  const immutable = manifest.map(asset => `/${asset.target}\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n`).join('\n');
  await writeFile(headerPath, originalHeaders.trimEnd() + '\n\n# Built, content-addressed assets: each byte change produces a new URL.\n' + immutable);
  return manifest;
}
