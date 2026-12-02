/**
 * Reproducible browser measurements for the public marketing pages.
 * Uses an immutable built release, real Chromium, gzip/ETag responses, and the
 * release's own _headers. API requests are blocked; no lead/email/payment writes.
 * This is a lab comparison, not a Lighthouse score or real-user percentile.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(project, 'package.json'));
const { chromium } = require('@playwright/test');
const root = resolve(process.env.PERF_SITE_ROOT || join(project, 'dist'));
const out = resolve(process.env.PERF_OUTPUT || '/tmp/weldinspect-website-performance');
const label = process.env.PERF_LABEL || 'candidate';
const repeats = Number(process.env.PERF_REPEATS || 3);
const paths = (process.env.PERF_PATHS || '/nl/,/,/nl/prijzen/').split(',');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webm': 'video/webm', '.json': 'application/json' };
const headerRules = [];
let current;
for (const raw of (await readFile(join(root, '_headers'), 'utf8')).split(/\r?\n/)) {
  if (!raw.trim() || raw.trimStart().startsWith('#')) continue;
  if (!/^\s/.test(raw)) {
    current = { pattern: raw.trim(), entries: [] };
    headerRules.push(current);
  } else if (current) current.entries.push(raw.trim());
}
function pageHeaders(path) {
  const headers = {};
  for (const rule of headerRules) {
    if (!rule.pattern.startsWith('/')) continue;
    const pattern = new RegExp('^' + rule.pattern.split('*').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    if (!pattern.test(path)) continue;
    for (const entry of rule.entries) {
      if (entry.startsWith('! ')) delete headers[entry.slice(2).toLowerCase()];
      else { const colon = entry.indexOf(':'); headers[entry.slice(0, colon).toLowerCase()] = entry.slice(colon + 1).trim(); }
    }
  }
  return headers;
}
const served = [];
const files = new Map();
const server = createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.startsWith('/api/')) { res.writeHead(404); res.end(); return; }
    let path = resolve(root, '.' + pathname);
    assert.ok(path.startsWith(root + sep) || path === root);
    try { if ((await stat(path)).isDirectory()) path = join(path, 'index.html'); }
    catch { if (!extname(path)) path += '.html'; }
    let file = files.get(path);
    if (!file) {
      const body = await readFile(path);
      const compress = ['.html', '.css', '.js', '.svg', '.json', '.xml'].includes(extname(path));
      file = { body, encoded: compress ? gzipSync(body, { level: 6 }) : body, compress, etag: '"' + createHash('sha256').update(body).digest('hex') + '"' };
      files.set(path, file);
    }
    const cached = req.headers['if-none-match'] === file.etag;
    const headers = { ...pageHeaders(pathname), 'content-type': mime[extname(path)] || 'application/octet-stream', etag: file.etag };
    if (file.compress) headers['content-encoding'] = 'gzip';
    const status = cached ? 304 : 200;
    served.push({ path: pathname, status, bodyBytes: cached ? 0 : file.encoded.length });
    res.writeHead(status, { ...headers, ...(cached ? {} : { 'content-length': file.encoded.length }) });
    res.end(cached || req.method === 'HEAD' ? undefined : file.encoded);
  } catch { res.writeHead(404); res.end('Not found'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
await mkdir(out, { recursive: true });
const release = JSON.parse(await readFile(join(root, 'release.json'), 'utf8'));
const profiles = [
  { name: 'desktop', viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1, cpu: 1, latencyMs: 40, downloadMbps: 10, uploadMbps: 5 },
  { name: 'mobile', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, cpu: 4, latencyMs: 150, downloadMbps: 1.6, uploadMbps: 0.75 },
].filter(p => !process.env.PERF_PROFILES || process.env.PERF_PROFILES.split(',').includes(p.name));
const report = { label, revision: release.revision, root, measuredAt: new Date().toISOString(), mode: 'Local built release in Chromium, simulated network/CPU. No live backend. Cold=new cache; warm=ordinary revisit in the same context. Own _headers, gzip and ETag/304 honored. All API requests blocked.', profiles, samples: [] };
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE || '/tmp/chromium', args: ['--no-sandbox'] });
report.chromium = browser.version();
try {
  for (const profile of profiles) for (const path of paths) for (let iteration = 0; iteration < repeats; iteration++) {
    const context = await browser.newContext({ viewport: profile.viewport, deviceScaleFactor: profile.deviceScaleFactor, isMobile: profile.name === 'mobile', hasTouch: profile.name === 'mobile', reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setBlockedURLs', { urls: ['*://*/api/*', 'https://*'] });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: profile.latencyMs, downloadThroughput: profile.downloadMbps * 1e6 / 8, uploadThroughput: profile.uploadMbps * 1e6 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
    await cdp.send('Network.clearBrowserCache');
    await page.addInitScript(() => {
      window.__perf = { lcp: null, cls: 0, longTasks: [] };
      let session = 0, first = 0, last = 0;
      new PerformanceObserver(list => { for (const e of list.getEntries()) window.__perf.lcp = { ms: e.startTime, tag: e.element?.tagName, src: e.url || null, text: e.element?.textContent?.slice(0, 100) }; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver(list => { for (const e of list.getEntries()) { if (e.hadRecentInput) continue; if (e.startTime - last > 1000 || e.startTime - first > 5000) { session = 0; first = e.startTime; } session += e.value; last = e.startTime; window.__perf.cls = Math.max(window.__perf.cls, session); } }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver(list => { window.__perf.longTasks.push(...list.getEntries().map(e => ({ start: e.startTime, duration: e.duration }))); }).observe({ type: 'longtask', buffered: true });
    });
    for (const cache of ['cold', 'warm']) {
      const requestStart = served.length;
      const response = await page.goto(origin + path, { waitUntil: 'load' });
      assert.equal(response.status(), 200);
      await page.waitForFunction(() => [...document.images].filter(img => { const r = img.getBoundingClientRect(); return r.width && r.height && r.top < innerHeight && r.bottom > 0; }).every(img => img.complete && img.naturalWidth > 0));
      await page.waitForTimeout(1200);
      const data = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const resources = performance.getEntriesByType('resource').filter(e => !new URL(e.name).pathname.startsWith('/api/'));
        return { lcpMs: window.__perf.lcp?.ms, lcpElement: window.__perf.lcp, cls: window.__perf.cls, fcpMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime, ttfbMs: nav.responseStart, loadMs: nav.loadEventEnd, observationEndMs: performance.now(), longTaskExcessMs: window.__perf.longTasks.reduce((s, e) => s + Math.max(0, e.duration - 50), 0), transferBytes: nav.transferSize + resources.reduce((s, e) => s + e.transferSize, 0), resourceCount: resources.length, cachedResourceCount: resources.filter(e => e.transferSize === 0 && e.decodedBodySize > 0).length, overflow: document.documentElement.scrollWidth > innerWidth, images: [...document.images].filter(i => i.complete && i.naturalWidth).map(i => ({ src: new URL(i.currentSrc).pathname, width: i.naturalWidth, height: i.naturalHeight })), resources: resources.map(e => ({ path: new URL(e.name).pathname, type: e.initiatorType, transferBytes: e.transferSize, encodedBytes: e.encodedBodySize, decodedBytes: e.decodedBodySize, durationMs: e.duration })) };
      });
      assert.equal(data.overflow, false);
      assert.deepEqual(errors, []);
      assert.ok(data.lcpMs > 0, 'LCP must be observed');
      const sample = { profile: profile.name, path, iteration, cache, ...data, serverRequests: served.slice(requestStart) };
      report.samples.push(sample);
      if (iteration === 0 && cache === 'cold') await page.screenshot({ path: join(out, `${label}-${profile.name}-${path.replaceAll('/', '_') || 'root'}.png`), fullPage: false });
      console.log(JSON.stringify({ label, profile: profile.name, path, iteration, cache, lcpMs: Math.round(data.lcpMs), cls: data.cls, bytes: data.transferBytes, networkRequests: sample.serverRequests.length }));
      await page.goto('about:blank');
    }
    await context.close();
  }
  report.ok = true;
} catch (error) { report.ok = false; report.error = String(error); process.exitCode = 1; }
finally { await browser.close(); await new Promise(r => server.close(r)); await writeFile(join(out, `${label}.json`), JSON.stringify(report, null, 2)); }
console.log(JSON.stringify({ ok: report.ok, samples: report.samples.length, report: join(out, `${label}.json`), error: report.error }));
