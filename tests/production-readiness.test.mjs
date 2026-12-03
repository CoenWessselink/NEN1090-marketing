import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { publishedFileReader } from '../scripts/published-file-readiness.mjs';

test('all published files share one propagation deadline', async () => {
  let time = 0;
  const calls = [];
  const read = publishedFileReader(async path => {
    calls.push(path);
    return { status: path === '/manifest' && calls.length === 2 ? 200 : 404 };
  }, { budgetMs: 6, intervalMs: 3, now: () => time, sleep: async ms => { time += ms; } });
  assert.equal((await read('/manifest')).status, 200);
  assert.equal((await read('/document')).status, 404);
  assert.deepEqual(calls, ['/manifest', '/manifest', '/document']);
  assert.equal(time, 6, 'The next document must not receive a new retry window');
});

test('non-404 responses and transport failures are not concealed by a retry', async () => {
  const response = { status: 403 };
  let calls = 0;
  const read = publishedFileReader(async () => { calls++; return response; });
  assert.equal(await read('/document'), response);
  assert.equal(calls, 1);
  const failed = publishedFileReader(async () => { throw new Error('transport failed'); });
  await assert.rejects(() => failed('/document'), /transport failed/);
});

// Execute the actual production verifier with complete public-route fixtures.
// Timers are virtual; there is no HTTP request, deployment or customer action.
function verify(mode) {
  const script = `
    import { readFileSync } from 'node:fs';
    let elapsed = 0;
    Date.now = () => elapsed;
    globalThis.setTimeout = (fn, ms) => { elapsed += ms; queueMicrotask(fn); return 0; };
    const mode = ${JSON.stringify(mode)};
    const counts = {};
    const manifest = '/legal/versions/2026-12-03.1/manifest.json';
    globalThis.fetch = async input => {
      const path = new URL(input).pathname;
      counts[path] = (counts[path] || 0) + 1;
      if (path === manifest && (mode === 'permanent404' || (mode === 'transient404' && counts[path] < 3))) return new Response('Not ready', { status: 404 });
      if (path.startsWith('/legal/versions/')) {
        const bytes = readFileSync(new URL('../' + path.slice(1), new URL('scripts/verify-production.mjs', 'file://' + process.cwd() + '/')));
        const body = mode === 'changedBytes' && path.endsWith('/terms.html') ? Buffer.concat([bytes, Buffer.from(' changed')]) : bytes;
        return new Response(body);
      }
      if (path === '/release.json') return Response.json({ revision: '6d10cd254484103fa3107358013b4f6a87e35749' });
      if (path.startsWith('/__release-check') || ['/package.json', '/AGENTS.md', '/scripts/build-release.mjs', '/docs/website-refresh.md'].includes(path)) return new Response('Missing', { status: 404 });
      if (path === '/robots.txt') return new Response('Sitemap: https://weldinspectpro.com/sitemap.xml');
      if (path === '/sitemap.xml') return new Response('<loc>https://weldinspectpro.com/nl/</loc>');
      if (path.startsWith('/api/')) return Response.json({ ok: true, total_cents: 5900, subtotal_cents: 4876, vat_cents: 1024, checkout_configured: false });
      return new Response('<meta name="viewport"><link rel="canonical"><a href="https://app.weldinspectpro.com/login">Login</a>', { headers: { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' } });
    };
    process.on('exit', () => console.log('PROBE_FIXTURE ' + JSON.stringify({ elapsed, counts })));
    process.env.EXPECTED_REVISION = '6d10cd254484103fa3107358013b4f6a87e35749';
    await import('./scripts/verify-production.mjs');
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '--eval', script], {
    cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8', timeout: 10_000,
  });
  assert.ifError(result.error);
  const evidence = JSON.parse(result.stdout.split('\n').find(line => line.startsWith('PROBE_FIXTURE ')).slice(14));
  return { ...result, evidence };
}

test('the production verifier waits for a new manifest then validates every original document hash', () => {
  const result = verify('transient404');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /versioned_legal_documents/);
  assert.match(result.stdout, /"bundle_verified": true/);
  assert.equal(result.evidence.elapsed, 6_000);
  const paths = Object.keys(result.evidence.counts).filter(path => path.startsWith('/legal/versions/'));
  assert.equal(paths.length, 15, 'Manifest plus all fourteen HTML/TXT documents must actually be fetched');
});

test('a permanently missing manifest still fails after the single sixty-second budget', () => {
  const result = verify('permanent404');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /The versioned legal manifest must be public/);
  assert.equal(result.evidence.elapsed, 60_000);
  assert.equal(result.evidence.counts['/legal/versions/2026-12-03.1/manifest.json'], 20);
});

test('a published document with different bytes fails immediately without propagation retries', () => {
  const result = verify('changedBytes');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Published document changed:/);
  assert.equal(result.evidence.elapsed, 0);
  assert.equal(result.evidence.counts['/legal/versions/2026-12-03.1/terms.html'], 1);
});
