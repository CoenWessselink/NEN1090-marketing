import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { preparePerformanceAssets } from '../scripts/prepare-performance-assets.mjs';

const sources = ['assets/css/site.css', 'assets/js/site.js', 'assets/js/enterprise-flow.js', 'assets/js/checkout-flow.js',
  'assets/css/language.css', 'assets/js/language.js', 'assets/i18n/catalog.js', 'assets/js/checkout-legacy-return.js',
  'assets/css/team-pricing.css', 'assets/js/team-pricing.js'];
const images = ['r01-projects-demo', 'r01-dashboard-demo', 'r01-reports-demo'].map(name => `assets/images/screenshots/${name}.png`);

test('release assets preserve pixels, scripts, zoom links and private cache rules', async () => {
  const output = await mkdtemp(join(tmpdir(), 'wip-assets-'));
  try {
    const originals = new Map();
    for (const source of [...sources, ...images]) {
      const bytes = await readFile(new URL('../' + source, import.meta.url));
      originals.set(source, bytes);
      await mkdir(dirname(join(output, source)), { recursive: true });
      await writeFile(join(output, source), bytes);
    }
    const headers = await readFile(new URL('../_headers', import.meta.url), 'utf8');
    await writeFile(join(output, '_headers'), headers);
    const html = '<link rel="stylesheet" href="/assets/css/site.css?v=old"><script src="/assets/js/site.js?v=old" defer></script><a data-image-preview href="/assets/images/screenshots/r01-projects-demo.png"><img src="/assets/images/screenshots/r01-projects-demo.png" width="1440" height="960" fetchpriority="high"></a><video controls preload="none" poster="/assets/images/screenshots/r01-dashboard-demo.png"></video>';
    await writeFile(join(output, 'index.html'), html);
    const files = [...sources, ...images, '_headers', 'index.html'];
    const assets = await preparePerformanceAssets(output, files);
    const actualHtml = await readFile(join(output, 'index.html'), 'utf8');
    assert.equal(assets.length, sources.length + images.length);
    assert.equal(files.length, (sources.length + images.length) * 2 + 2);
    for (const asset of assets) {
      const bytes = await readFile(join(output, asset.target));
      assert.match(asset.target, /\.[0-9a-f]{16}\.(?:js|css|webp)$/);
      if (asset.target.endsWith('.webp')) {
        const decode = buffer => sharp(buffer).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        const before = await decode(originals.get(asset.source));
        const after = await decode(bytes);
        assert.deepEqual(after.info, before.info);
        assert.deepEqual(after.data, before.data, `${asset.source}: every decoded pixel preserved`);
        assert.ok(bytes.length < originals.get(asset.source).length);
      } else assert.deepEqual(bytes, originals.get(asset.source));
      assert.deepEqual(await readFile(join(output, asset.source)), originals.get(asset.source), 'source remains available');
    }
    assert.match(actualHtml, /href="\/assets\/images\/screenshots\/r01-projects-demo\.png"/);
    assert.match(actualHtml, /img src="\/assets\/images\/screenshots\/r01-projects-demo\.[a-f0-9]{16}\.webp" width="1440" height="960" fetchpriority="high"/);
    assert.match(actualHtml, /poster="\/assets\/images\/screenshots\/r01-dashboard-demo\.[a-f0-9]{16}\.webp"/);
    const actualHeaders = await readFile(join(output, '_headers'), 'utf8');
    assert.ok(actualHeaders.startsWith(headers.trimEnd() + '\n\n'), 'all existing HTML, checkout, API and legacy cache rules remain intact');
    assert.equal(actualHeaders.match(/immutable/g).length, sources.length + images.length);
    assert.ok(!actualHeaders.includes('/assets/js/*\n'), 'unversioned scripts must never be given immutable caching');
    // Changing a shared script produces a different URL in newly built HTML;
    // an already cached release cannot pin visitors to old application logic.
    const old = assets.find(asset => asset.source === 'assets/js/site.js').target;
    await writeFile(join(output, 'assets/js/site.js'), Buffer.concat([originals.get('assets/js/site.js'), Buffer.from('\n// new release\n')]));
    await writeFile(join(output, 'index.html'), html);
    await writeFile(join(output, '_headers'), headers);
    const next = await preparePerformanceAssets(output, [...sources, ...images, '_headers', 'index.html']);
    const changed = next.find(asset => asset.source === 'assets/js/site.js').target;
    assert.notEqual(changed, old);
    assert.ok((await readFile(join(output, 'index.html'), 'utf8')).includes('/' + changed));
  } finally { await rm(output, { recursive: true, force: true }); }
});

test('raw preview HTML pairs the two QA hosts even before JavaScript, and leaves regular links alone', async () => {
  const { previewLinks } = await import('../scripts/preview-links.mjs');
  const html = '<html lang="de"><link rel="canonical" href="https://weldinspectpro.com/de/"><a href="https://app.weldinspectpro.com/login">Login</a><a href="https://app.weldinspectpro.com/demo/?lang=en">Demo</a><a href="https://app.weldinspectpro.com.example.org/login">Outside</a>';
  for (const branch of [undefined, 'main', 'other']) assert.equal(previewLinks(html, 'de/index.html', branch), html);
  assert.equal(previewLinks(html, 'legal/versions/terms.html', 'qa-910-1312'), html);
  const qa = previewLinks(html, 'de/index.html', 'qa-910-1312');
  assert.equal(previewLinks(html, 'legal/versions/index.html', 'qa-910-1312'), qa);
  assert.match(qa, /https:\/\/qa-910-1312\.nen-1090-app\.pages\.dev\/login\?lang=de"/);
  assert.match(qa, /https:\/\/qa-910-1312\.nen-1090-app\.pages\.dev\/demo\/\?lang=en"/);
  assert.ok(qa.includes('https://weldinspectpro.com/de/'));
  assert.ok(qa.includes('https://app.weldinspectpro.com.example.org/login'));
});


test('homepage translation payload retains matched source keys, aliases and routes', async () => {
  const { homepageCatalog } = await import('../scripts/prepare-performance-assets.mjs');
  const vm = await import('node:vm');
  const routes = { '/': { en: '/', nl: '/nl/', de: '/de/' } };
  const shared = { nl: 'Las & inspectie', en: 'Weld & inspect', de: 'Naht & Prüfung' };
  const all = { 'Weld & inspect': shared, 'Las & inspectie': shared, 'Naht & Prüfung': shared, 'Unrelated checkout message': { nl: 'Ander betaalbericht', en: 'Unrelated checkout message', de: 'Andere Zahlungsnachricht' } };
  const full = 'window.WIP_TEXTS = ' + JSON.stringify(all) + ';window.WIP_LANGUAGE_ROUTES = ' + JSON.stringify(routes) + ';';
  const compact = homepageCatalog(full, ['<h1>Weld &amp; inspect</h1>', '<h1>Naht &amp; Pr&#252;fung</h1>']);
  const sandbox = { window: {} };
  vm.runInNewContext(compact, sandbox);
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.window.WIP_TEXTS)), Object.fromEntries(Object.entries(all).slice(0, 3)));
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.window.WIP_LANGUAGE_ROUTES)), routes);
  assert.ok(!compact.includes('Unrelated checkout message'));
});
