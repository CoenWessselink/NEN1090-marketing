import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { publishedFileReader } from './published-file-readiness.mjs';

const origin = process.env.PRODUCTION_ORIGIN || 'https://weldinspectpro.com';
const expected = process.env.EXPECTED_REVISION;
const report = [];
async function get(path, timeoutMs = 20_000) {
  return fetch(new URL(path, origin), { signal: AbortSignal.timeout(timeoutMs), redirect: 'follow', headers: { 'User-Agent': 'WeldInspectPro-release-verification/1' } });
}
if (expected) {
  let actual;
  for (let attempt = 0; attempt < 18; attempt++) {
    try { actual = await (await get(`/release.json?revision=${expected}&attempt=${attempt}`)).json(); } catch { actual = null; }
    if (actual?.revision === expected) break;
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  assert.equal(actual?.revision, expected, 'Production must serve the exact validated revision');
  report.push({ check: 'release_revision', revision: actual.revision });
}
for (const path of ['/', '/nl/', '/nl/prijzen/', '/nl/contact/', '/nl/demo/', '/nl/trial/', '/nl/checkout/']) {
  const response = await get(path); const html = await response.text();
  assert.equal(response.status, 200, path);
  assert.match(html, /name="viewport"/, path);
  assert.match(html, /rel="canonical"/, path);
  assert.match(html, /https:\/\/app\.weldinspectpro\.com\/login/, path);
  assert.ok(!html.includes('nen1090-marketing-new'), path);
  if (path.includes('checkout')) {
    assert.match(response.headers.get('x-robots-tag') || '', /noindex/);
    assert.match(response.headers.get('cache-control') || '', /no-store/);
  }
  report.push({ path, status: response.status });
}
const missing = await get('/__release-check-missing-page-20261202__');
assert.equal(missing.status, 404, 'Unknown pages must return an actual 404');
for (const path of ['/package.json', '/AGENTS.md', '/scripts/build-release.mjs', '/docs/website-refresh.md']) assert.equal((await get(path)).status, 404, `Source must not be published: ${path}`);
const robots = await get('/robots.txt'); assert.equal(robots.status, 200); assert.match(await robots.text(), /Sitemap: https:\/\/weldinspectpro\.com\/sitemap\.xml/);
const sitemap = await get('/sitemap.xml'); assert.equal(sitemap.status, 200); assert.match(await sitemap.text(), /https:\/\/weldinspectpro\.com\/nl\//);
const quote = await get('/api/v1/billing/public-quote?seats=1&billing_cycle=monthly');
assert.equal(quote.status, 200, 'The same-origin billing quote must reach the API');
const value = await quote.json(); assert.equal(value.ok, true); assert.equal(value.total_cents, value.subtotal_cents + value.vat_cents); assert.equal(typeof value.checkout_configured, 'boolean');
report.push({ check: 'billing_quote', provider_mode: value.provider_mode, checkout_configured: value.checkout_configured, total_cents: value.total_cents });
const legalPath = '/legal/versions/2026-12-03.1/manifest.json';
const expectedLegal = readFileSync(new URL('../legal/versions/2026-12-03.1/manifest.json', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const getPublishedFile = publishedFileReader(get);
const legalResponse = await getPublishedFile(legalPath);
assert.equal(legalResponse.status, 200, 'The versioned legal manifest must be public');
const liveLegalBytes = Buffer.from(await legalResponse.arrayBuffer());
assert.equal(sha256(liveLegalBytes), sha256(expectedLegal), 'Live legal manifest must match the reviewed release byte for byte');
const legal = JSON.parse(liveLegalBytes);
for (const document of [...legal.documents, legal.contract_bundle]) {
  for (const [url, expectedHash] of [[document.url, document.sha256], [document.download_url, document.download_sha256]]) {
    const response = await getPublishedFile(new URL(url).pathname);
    assert.equal(response.status, 200, document.title);
    assert.equal(sha256(Buffer.from(await response.arrayBuffer())), expectedHash, `Published document changed: ${url}`);
  }
}
report.push({ check: 'versioned_legal_documents', version: legal.version, manifest_sha256: sha256(liveLegalBytes), documents: legal.documents.length, bundle_verified: true });
console.log(JSON.stringify({ ok: true, origin, checks: report }, null, 2));
