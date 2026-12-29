import { publishSearchGuides } from './r12.mjs';
import { publishStandardProfiles } from './standard-profiles.mjs';
import { enhanceInspectionGuides } from './r09.mjs';
import { previewLinks } from './preview-links.mjs';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { preparePerformanceAssets } from './prepare-performance-assets.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'dist');
const excluded = new Set(['.git', '.github', 'node_modules', 'dist', 'functions', 'scripts', 'docs']);
const assets = new Set(['.css', '.js', '.svg', '.webp', '.png', '.jpg', '.jpeg', '.gif', '.ico', '.avif', '.webm', '.mp4', '.vtt', '.woff', '.woff2', '.ttf', '.otf', '.pdf']);
const special = new Set(['_headers', '_redirects', '_routes.json', 'favicon.svg', 'robots.txt', 'sitemap.xml', 'sitemap-nl.xml', 'legal-sitemap.xml']);
const files = [];
async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || excluded.has(entry.name)) continue;
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Release does not accept symlinks: ${relative(root, path)}`);
    if (entry.isDirectory()) { await collect(path); continue; }
    const name = relative(root, path).replaceAll('\\', '/');
    const legalEvidence = /^legal\/versions\/\d{4}-\d{2}-\d{2}\.\d+\/[a-z0-9.-]+\.(?:txt|json|sha256)$/.test(name);
    if (extname(name) === '.html' || special.has(name) || legalEvidence || (name.startsWith('assets/') && assets.has(extname(name)))) files.push(name);
  }
}
await collect(root);
for (const name of ['index.html', 'nl/index.html', '404.html', '_headers', '_redirects', '_routes.json', 'robots.txt', 'sitemap.xml', 'assets/css/site.css', 'assets/js/site.js']) {
  if (!files.includes(name)) throw new Error(`Missing public release file: ${name}`);
}
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
// The common footer is added once in the static release. Keep versioned legal
// evidence and every other page without the commercial footer byte-for-byte.
for (const name of files.sort()) {
  const target = join(output, name);
  await cp(join(root, name), target, { recursive: false });
  if (process.env.CF_PAGES_BRANCH === 'qa-910-1312' && name.endsWith('.html')) {
    const source = await readFile(target, 'utf8');
    const qa = previewLinks(source, name, process.env.CF_PAGES_BRANCH);
    if (source !== qa) await writeFile(target, qa, 'utf8');
  }
  if (!name.endsWith('.html') || /(^|\/)(?:legal|privacy|terms|dpa|algemene-voorwaarden|login|inloggen)(?:[./]|$)/.test(name)) continue;
  const html = await readFile(target, 'utf8');
  const published = html.replace('<div class="container copyright"><span>© 2026 WeldInspect Pro</span>',
    '<div class="container copyright"><span>© 2026 WeldInspect Pro · <span translate="no">CWS Projectmanagement &amp; Engineering</span></span>');
  if (published !== html) await writeFile(target, published, 'utf8');
}
const performanceAssets = await preparePerformanceAssets(output, files);
const imageAssets = performanceAssets.filter(asset => asset.target.endsWith('.webp'));
console.log(`Prepared ${performanceAssets.length} content-addressed assets; lossless screenshots ${imageAssets.reduce((sum, asset) => sum + asset.originalBytes, 0)} → ${imageAssets.reduce((sum, asset) => sum + asset.optimizedBytes, 0)} bytes.`);
const revision = process.env.RELEASE_SHA || process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
if (!/^[a-f\d]{40}$/i.test(revision)) throw new Error('Invalid release revision');
await writeFile(join(output, 'release.json'), JSON.stringify({ application: 'weldinspect-marketing', revision, files: files.length }, null, 2) + '\n');
console.log(`Prepared ${files.length} public files in dist for ${revision}. Source, documentation and dependencies are excluded.`);

import { rewrite } from './knowledge.mjs';
import { discover } from './discovery.mjs';
import {growth} from './growth/growth.mjs';
growth(output,2);
rewrite(output);
discover(output);
import {enrich} from './r07.mjs';
enrich(output);
await enhanceInspectionGuides(output, performanceAssets);
publishSearchGuides(output);

publishStandardProfiles(output);
