/**
 * Read-only local browser verification. All API traffic is fulfilled here;
 * no customer, email, trial or payment is created. See docs/website-refresh.md.
 * Supply PLAYWRIGHT_MODULE and optionally CHROMIUM_MODULE when using a shared
 * browser runtime, or install @playwright/test with its Chromium browser.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, readdir, stat, mkdir, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(process.env.BROWSER_AUDIT_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const out = resolve(process.env.BROWSER_AUDIT_OUTPUT || '/tmp/weldinspect-website-verification');
const runtime = process.env.PLAYWRIGHT_MODULE || '@playwright/test';
const { chromium, expect } = await import(runtime.startsWith('/') ? pathToFileURL(runtime).href : runtime);
const launch = { headless: true };
if (process.env.CHROMIUM_MODULE) {
  const { default: binary } = await import(pathToFileURL(resolve(process.env.CHROMIUM_MODULE)).href);
  launch.executablePath = await binary.executablePath(); launch.args = binary.args;
} else if (process.env.BROWSER_EXECUTABLE) launch.executablePath = process.env.BROWSER_EXECUTABLE;
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webm': 'video/webm', '.mp4': 'video/mp4', '.vtt': 'text/vtt' };
const server = createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    let path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (path !== root && !path.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
    try { if ((await stat(path)).isDirectory()) path = join(path, 'index.html'); }
    catch { if (!extname(path)) path += '.html'; }
    const body = await readFile(path);
    res.writeHead(200, { 'Content-Type': mime[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
await mkdir(out, { recursive: true });
const result = { mode: 'local browser with explicit API fixtures; no live email or payment', checks: [], layouts: [], errors: [] };
const browser = await chromium.launch(launch);
async function isolatedPage(options = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, ...options });
  page.on('pageerror', e => result.errors.push(String(e)));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
    return route.continue();
  });
  return page;
}
async function fillContact(page) {
  await page.locator('[name=company_name]').fill('Demonstratie Staalbouw');
  await page.locator('[name=contact_name]').fill('Demo Gebruiker');
  await page.locator('[name=email]').fill('demo@example.test');
  await page.locator('[name=teamSize]').fill('3');
}
try {
  const page = await isolatedPage();
  await page.goto(origin + '/nl/');
  const menu = page.locator('#mobileMenu'); const toggle = page.locator('.menu-button');
  await expect(menu, 'Mobile navigation: initially closed').toBeHidden();
  await toggle.focus(); await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => Boolean(document.activeElement.closest('#mobileMenu'))), false,
    'Mobile navigation: closed menu controls stay outside the tab order');
  await toggle.click();
  await expect(menu, 'Mobile navigation: toggle opens the menu').toBeVisible();
  await expect(toggle, 'Mobile navigation: open menu exposes expanded state').toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(menu, 'Mobile navigation: Escape closes the menu').toBeHidden();
  await expect(toggle, 'Mobile navigation: Escape restores toggle focus').toBeFocused();
  await toggle.click(); await page.mouse.click(5, 800);
  await expect(menu, 'Mobile navigation: outside click closes the menu').toBeHidden();
  await toggle.click(); await page.setViewportSize({ width: 1440, height: 960 });
  await expect(menu, 'Mobile navigation: desktop breakpoint hides the menu').toBeHidden();
  // Desktop CSS can hide the menu before the matchMedia handler resets its state.
  await expect(toggle, 'Mobile navigation: desktop breakpoint resets expanded state').toHaveAttribute('aria-expanded', 'false');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(menu, 'Mobile navigation: returning to mobile keeps the menu closed').toBeHidden();
  result.checks.push('Mobile navigation: hidden controls, toggle, Escape focus, outside click, responsive reset');

  const tabs = page.locator('[role=tab]');
  await tabs.first().focus(); await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toBeFocused(); await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  assert.equal(await page.locator('[role=tabpanel]:visible').count(), 1);
  const screen = page.locator('[role=tabpanel]:visible a[data-image-preview]').first();
  await screen.click(); await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('dialog')).not.toBeVisible(); await expect(screen).toBeFocused();
  result.checks.push('Product tour: keyboard tabs, one selected panel, native image dialog, Escape and focus restoration');
  await page.close();

  for (const path of ['/nl/', '/']) {
    const videoPage = await isolatedPage();
    await videoPage.goto(origin + path, { waitUntil: 'load' });
    const video = videoPage.locator('.product-video video');
    await expect(video).toHaveAttribute('loading', 'lazy');
    await expect(video).toHaveAttribute('preload', 'none');
    assert.equal(await video.evaluate(element => element.autoplay || element.muted), false, 'Product film starts only by user action and has sound enabled');
    await expect(video.locator('track[srclang="nl"]')).toHaveAttribute('src', '/assets/product-demo.vtt');
    await expect(videoPage.locator('.product-film-transcript')).toContainText(path === '/nl/' ? 'Grip op lasinspecties' : 'Keep control of weld inspections');
    const nativeLazy = await video.evaluate(element => 'loading' in element);
    // The dashboard tab shares this image URL. On an unthrottled fixture its
    // lazy <img> can win the parser/JS race, so inspect the media initiator.
    if (nativeLazy) assert.equal(await video.evaluate(element => performance.getEntriesByName(element.poster).filter(entry => entry.initiatorType === 'video').length), 0, 'Closed offscreen video must not initiate its poster download');
    await videoPage.locator('.product-video > summary').click();
    await expect(video).toBeVisible();
    await videoPage.waitForFunction(() => {
      const element = document.querySelector('.product-video video');
      return performance.getEntriesByName(element.poster).length > 0;
    });
    await video.evaluate(async element => { element.muted = true; await element.play(); });
    await videoPage.waitForFunction(() => {
      const element = document.querySelector('.product-video video');
      return element.currentTime > .1 && element.videoWidth > 0 && !element.error;
    });
    await video.evaluate(element => { element.pause(); });
    assert.equal(await video.evaluate(element => element.controls), true);
    await videoPage.close();
  }
  result.checks.push('NL/EN product video: native lazy poster when supported, poster on expand, real decoding/playback and retained controls');

  for (const [path, success] of [['/nl/trial/', 'Uw aanvraag is ontvangen'], ['/trial/', 'Your request has been received']]) {
    const p = await isolatedPage(); const calls = [];
    await p.route('**/api/v1/onboarding/trial-signup', async route => {
      calls.push(route.request().postDataJSON());
      await new Promise(r => setTimeout(r, 200));
      await route.fulfill({ status: 201, json: { success: true, mail_status: 'queued', mail_queued: true, next_step: 'check_email' } });
    });
    await p.goto(origin + path); await p.locator('form button[type=submit]').click();
    assert.equal(calls.length, 0, 'Invalid native form must not submit');
    await fillContact(p);
    await p.locator('form').evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
    await expect(p.locator('.success-box')).toContainText(success);
    assert.equal(calls.length, 1, 'Rapid repeated submission must result in one request');
    assert.equal(calls[0].seat_count, 3); assert.equal(calls[0].email, 'demo@example.test');
    assert.equal(await p.locator('[name=email]').inputValue(), '');
    await p.unroute('**/api/v1/onboarding/trial-signup');
    await p.route('**/api/v1/onboarding/trial-signup', route => route.fulfill({ status: 409, json: { code: 'ACCOUNT_EXISTS_SIGN_IN' } }));
    await fillContact(p); await p.locator('form button[type=submit]').click();
    await expect(p.locator('.error-box')).toBeVisible();
    await expect(p.locator('.error-box a')).toHaveAttribute('href', 'https://app.weldinspectpro.com/login?lang=' + (path.startsWith('/nl/') ? 'nl' : 'en'));
    await expect(p.locator('.error-box')).toBeFocused();
    await p.close();
  }
  result.checks.push('NL/EN trial: validation, one request on repeated submit, exact seat count, queued activation text, account-exists recovery');

  for (const path of ['/contact/', '/demo/', '/nl/contact/', '/nl/demo/']) {
    const p = await isolatedPage(); const writes = [];
    await p.route('**/api/v1/**', route => {
      if (!route.request().url().includes('/analytics/')) writes.push(new URL(route.request().url()).pathname);
      return route.fulfill({ status: 200, json: { ok: true, lead_id: 'fc464c34-d642-4aae-ac29-bb54d0239271', status: 'received', email_delivery: 'not_requested' } });
    });
    await p.goto(origin + path); await fillContact(p); await p.locator('form button[type=submit]').click();
    await expect(p.locator('[data-enterprise-status]')).toHaveClass(/success/);
    assert.deepEqual(writes, ['/api/v1/billing/enterprise-leads'], 'Contact/demo must never also create a trial');
    await p.close();
  }
  result.checks.push('All four contact/demo forms send only an enterprise lead; none creates a trial');

  const nojs = await isolatedPage({ javaScriptEnabled: false });
  await nojs.goto(origin + '/nl/'); await expect(nojs.locator('#mobileMenu')).toBeVisible();
  assert.equal(await nojs.locator('[data-product-panel]:visible').count(), await nojs.locator('[data-product-panel]').count());
  await nojs.goto(origin + '/nl/checkout/');
  assert.equal(await nojs.locator('[data-checkout-fields]').evaluate(el => el.disabled), true);
  await expect(nojs.locator('[data-checkout-fields] input:not([type=hidden])').first()).toBeDisabled();
  await expect(nojs.locator('noscript')).toBeVisible();
  for (const name of ['accepted_terms', 'accepted_direct_debit']) {
    await expect(nojs.locator(`[name=${name}]`)).not.toBeChecked();
    assert.equal(await nojs.locator(`[name=${name}]`).getAttribute('required'), '');
  }
  await nojs.close();
  result.checks.push('No JavaScript: navigation and product content stay accessible; checkout remains disabled with explicit help and unchecked consents');

  const responsive = await isolatedPage({ reducedMotion: 'reduce' });
  const paths = process.env.BROWSER_AUDIT_PATHS?.split(',') || ['/', '/nl/', '/pricing/', '/nl/prijzen/', '/platform/', '/standards/', '/resources/', '/reports/', '/security/', '/contact/', '/trial/', '/demo/', '/nl/contact/', '/nl/trial/', '/nl/demo/', '/nl/checkout/', '/nl/lasinspectie-software/', '/nl/en-1090-software/', '/nl/blog/', '/nl/blog/lasinspectie-checklist/', '/nl/gidsen/', '/case-studies/tasche-staalbouw/', '/terms/'];
  for (const path of paths) {
    for (const width of [320, 390, 768, 1024, 1440]) {
      await responsive.setViewportSize({ width, height: 900 });
      await responsive.goto(origin + path, { waitUntil: 'load' });
      const geometry = await responsive.evaluate(() => ({
        width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
        h1: document.querySelectorAll('h1').length,
        overflowElements: document.documentElement.scrollWidth > innerWidth ? [...document.querySelectorAll('main *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).slice(0,8).map(el => ({tag:el.tagName,class:el.className,text:el.textContent.slice(0,120),width:el.getBoundingClientRect().width})) : [],
        skipValid: !document.querySelector('.skip-link') || Boolean(document.querySelector(document.querySelector('.skip-link').getAttribute('href'))),
        broken: [...document.images].filter(img => img.complete && !img.naturalWidth).map(img => img.getAttribute('src')),
      }));
      result.layouts.push({ path, ...geometry });
      assert.equal(geometry.scrollWidth <= width, true, `Overflow ${path} at ${width}: ${JSON.stringify(geometry)}`);
      assert.equal(geometry.h1, 1, `One main heading on ${path}`);
      assert.equal(geometry.skipValid, true, `Skip link target on ${path}`);
      assert.deepEqual(geometry.broken, [], `Broken images on ${path}`);
      if (['/nl/', '/nl/demo/', '/nl/lasinspectie-software/'].includes(path) && [390, 1440].includes(width)) {
        await responsive.screenshot({ path: join(out, `${path.replaceAll('/', '_')}-${width}.png`), fullPage: true });
      }
    }
  }
  await responsive.close();
  result.checks.push(`${paths.length} route families at 5 widths (320–1440px), with reduced motion: no overflow, one H1, valid skip link, no broken loaded images`);
  assert.deepEqual(result.errors, []);
  result.passed = true;
} catch (error) {
  result.passed = false; result.failure = String(error); process.exitCode = 1;
} finally {
  await writeFile(join(out, 'browser-verification.json'), JSON.stringify(result, null, 2));
  await browser.close(); await new Promise(r => server.close(r));
  console.log(JSON.stringify({ passed: result.passed, checks: result.checks, layouts: result.layouts.length, failure: result.failure, errors: result.errors, output: out }, null, 2));
}
