import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { onRequest } = await import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../functions/api/[[path]].js', import.meta.url))).toString('base64'));
const origin = 'https://weldinspectpro.com';
const upstreamOrigin = 'https://nen1090-api-prod-f5ddagedbrftb4ew.westeurope-01.azurewebsites.net';
const paymentId = 'c3b625bd-9bea-4e29-aa58-36c87e7f2812';
const token = 'a'.repeat(64);
const context = (request, env = { API_BASE_URL: upstreamOrigin }, path = ['v1', 'billing', 'public-quote']) => ({ request, env, params: { path } });

await test('untrusted and null origins cannot invoke the upstream or receive credentialed CORS', async () => {
  let called = false; globalThis.fetch = async () => { called = true; throw new Error('should not fetch'); };
  for (const bad of ['https://evil.invalid', 'null', 'https://weldinspectpro.com.evil.invalid']) {
    const response = await onRequest(context(new Request(`${origin}/api/v1/billing/public-checkout`, { method: 'POST', headers: { Origin: bad } })));
    assert.equal(response.status, 403); assert.equal(response.headers.get('Access-Control-Allow-Origin'), null); assert.equal(response.headers.get('Access-Control-Allow-Credentials'), null);
  }
  assert.equal(called, false);
});
await test('preflight permits checkout receipt token and rejects reflected arbitrary headers', async () => {
  const valid = await onRequest(context(new Request(`${origin}/api/test`, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-checkout-token' } })));
  assert.equal(valid.status, 204); assert.equal(valid.headers.get('Access-Control-Allow-Origin'), origin); assert.match(valid.headers.get('Access-Control-Allow-Headers'), /x-checkout-token/);
  const bad = await onRequest(context(new Request(`${origin}/api/test`, { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Headers': 'x-attacker-secret' } })));
  assert.equal(bad.status, 403); assert.doesNotMatch(bad.headers.get('Access-Control-Allow-Headers'), /attacker/);
});
await test('upstream requires configured HTTPS Azure origin without credentials or URL suffix', async () => {
  for (const invalid of ['', 'http://example.azurewebsites.net', 'https://example.invalid', 'https://example.azurewebsites.net.evil.invalid', 'https://secret:password@example.azurewebsites.net', 'https://example.azurewebsites.net?token=secret', `${upstreamOrigin}/api`]) {
    const response = await onRequest(context(new Request(`${origin}/api/test`), { API_BASE_URL: invalid }));
    assert.equal(response.status, 503); assert.doesNotMatch(await response.text(), /azurewebsites|password|token=|API_BASE/);
  }
});
await test('same-origin request forwards receipt header and preserves JSON plus no-store', async () => {
  let captured;
  globalThis.fetch = async (url, init) => { captured = { url, init }; return Response.json({ ok: true, payment_id: paymentId }); };
  const request = new Request(`${origin}/api/v1/billing/public-payment-status/${paymentId}/refresh`, { method: 'POST', headers: { Origin: origin, 'X-Checkout-Token': token, 'X-Forwarded-Host': 'evil.invalid', 'X-Internal-Secret': 'omit-me' } });
  const response = await onRequest(context(request, { API_BASE_URL: upstreamOrigin }, ['v1', 'billing', 'public-payment-status', paymentId, 'refresh']));
  assert.equal(response.status, 200); assert.equal(captured.url, `${upstreamOrigin}/api/v1/billing/public-payment-status/${paymentId}/refresh`);
  assert.equal(captured.init.headers.get('X-Checkout-Token'), token); assert.equal(captured.init.headers.get('X-Forwarded-Host'), 'weldinspectpro.com'); assert.equal(captured.init.headers.get('X-Internal-Secret'), null);
  assert.equal(captured.init.redirect, 'manual'); assert.match(response.headers.get('Cache-Control'), /no-store/); assert.equal(response.headers.get('X-WIP-Proxy-Target'), null);
});
await test('explicit analytics choice header and reject cookie survive the proxy together', async () => {
  let captured;
  globalThis.fetch = async (_url, init) => { captured = init; return Response.json({ ok: true, tracked: false }); };
  const request = new Request(`${origin}/api/v1/analytics/events`, { method: 'POST', headers: { Origin: origin, 'X-WIP-Analytics-Consent': 'v1', Cookie: 'wip_privacy_choice=v1.reject', 'Content-Type': 'application/json' }, body: '{}' });
  await onRequest(context(request, { API_BASE_URL: upstreamOrigin }, ['v1', 'analytics', 'events']));
  assert.equal(captured.headers.get('x-wip-analytics-consent'), 'v1');
  assert.equal(captured.headers.get('cookie'), 'wip_privacy_choice=v1.reject');
});
await test('legal configuration rejection remains explicit without leaking upstream diagnostics', async () => {
  globalThis.fetch = async () => Response.json({ detail: { code: 'BILLING_LEGAL_UNAVAILABLE', message: 'Voorwaarden niet bevestigd.', manifest_path: '/private/source', secret: 'SECRET' } }, { status: 503 });
  const response = await onRequest(context(new Request(`${origin}/api/test`)));
  const body = await response.json();
  assert.equal(response.status, 503); assert.equal(body.detail.code, 'BILLING_LEGAL_UNAVAILABLE');
  assert.equal(body.detail.secret, undefined); assert.equal(body.detail.manifest_path, undefined);
});
await test('provider timeout preserves private recovery receipt while hiding diagnostics', async () => {
  globalThis.fetch = async () => Response.json({ detail: { code: 'PROVIDER_RESPONSE_UNCONFIRMED', message: 'Controleer dezelfde aanvraag.', payment_id: paymentId, checkout_token: token, target_url: upstreamOrigin, password: 'SECRET', stack: 'STACK' } }, { status: 502 });
  const response = await onRequest(context(new Request(`${origin}/api/test`)));
  const body = await response.json(); assert.equal(response.status, 502); assert.equal(body.detail.checkout_token, token); assert.equal(body.detail.payment_id, paymentId); assert.equal(body.detail.stack, undefined); assert.equal(body.detail.password, undefined); assert.equal(body.detail.target_url, undefined);
});
await test('upstream internal failures and validation input do not expose credentials', async () => {
  globalThis.fetch = async () => Response.json({ detail: 'password SECRET SQL database url', stack: 'STACK' }, { status: 500 });
  let response = await onRequest(context(new Request(`${origin}/api/test`))); assert.equal(response.status, 502); assert.doesNotMatch(await response.text(), /SECRET|SQL|STACK/);
  globalThis.fetch = async () => Response.json({ detail: [{ loc: ['body', 'account', 'password'], msg: 'Too short', input: 'SECRET', ctx: { error: 'SECRET' } }] }, { status: 422 });
  response = await onRequest(context(new Request(`${origin}/api/test`))); const body = await response.json(); assert.equal(body.detail[0].msg, 'Too short'); assert.equal(body.detail[0].input, undefined); assert.equal(body.detail[0].ctx, undefined);
});
await test('network errors contain no upstream URLs or raw exception secrets', async () => {
  globalThis.fetch = async () => { throw new Error('connect failed at SECRET_URL'); };
  const response = await onRequest(context(new Request(`${origin}/api/test`))); assert.equal(response.status, 502); assert.doesNotMatch(await response.text(), /SECRET_URL|azurewebsites/);
});
await test('owned API redirects remain same-origin; external redirects are rejected', async () => {
  globalThis.fetch = async () => new Response(null, { status: 307, headers: { Location: `${upstreamOrigin}/api/v1/billing/public-quote?seats=1` } });
  let response = await onRequest(context(new Request(`${origin}/api/test`))); assert.equal(response.headers.get('Location'), `${origin}/api/v1/billing/public-quote?seats=1`);
  globalThis.fetch = async () => new Response(null, { status: 307, headers: { Location: 'https://evil.invalid/collect' } });
  response = await onRequest(context(new Request(`${origin}/api/test`))); assert.equal(response.status, 502); assert.equal(response.headers.get('Location'), null);
});
await test('binary responses retain the download type and filename', async () => {
  globalThis.fetch = async () => new Response('PDF fixture', { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="report.pdf"' } });
  const response = await onRequest(context(new Request(`${origin}/api/test`))); assert.equal(response.headers.get('Content-Type'), 'application/pdf'); assert.match(response.headers.get('Content-Disposition'), /report.pdf/); assert.equal(await response.text(), 'PDF fixture');
});
await test('path traversal is rejected before fetching', async () => {
  let called = false; globalThis.fetch = async () => { called = true; throw new Error(); };
  const response = await onRequest(context(new Request(`${origin}/api/test`), { API_BASE_URL: upstreamOrigin }, ['v1', '%2e%2e', 'secret'])); assert.equal(response.status, 400); assert.equal(called, false);
});
await test('rate-limit address comes from Cloudflare metadata, never caller X-Forwarded-For', async () => {
  const seen = []; globalThis.fetch = async (_url, init) => { seen.push(init.headers.get('X-Forwarded-For')); return Response.json({ ok: true }); };
  await onRequest(context(new Request(`${origin}/api/test`, { headers: { 'X-Forwarded-For': '203.0.113.99', 'CF-Connecting-IP': '192.0.2.14' } })));
  await onRequest(context(new Request(`${origin}/api/test`, { headers: { 'X-Forwarded-For': '203.0.113.99' } })));
  assert.deepEqual(seen, ['192.0.2.14', null]);
});

await test('preview ignores the live API and requires a separate test backend', async () => {
  const request = new Request('https://abcdef12.nen1090-marketing.pages.dev/api/v1/billing/public-quote');
  const stage = 'https://nen1090-api-staging-example.westeurope-01.azurewebsites.net';
  const calls=[];
  globalThis.fetch=async target => { calls.push(target);return Response.json({ok:true}); };
  for (const invalid of ['',upstreamOrigin,stage+'.invalid',stage+'/bad',stage.replace('staging','test-prod'),'https://other.azurewebsites.net']){
    const response=await onRequest(context(request,{API_BASE_URL:upstreamOrigin,WELD_PREVIEW_API_ORIGIN:invalid}));
    assert.equal(response.status,503);
  }
  assert.equal(calls.length,0);
  assert.equal((await onRequest(context(request,{API_BASE_URL:upstreamOrigin,WELD_PREVIEW_API_ORIGIN:stage}))).status,200);
  assert.deepEqual(calls,[stage+'/api/v1/billing/public-quote']);
});
