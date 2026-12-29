const PUBLIC_ORIGINS = new Set(['https://weldinspectpro.com', 'https://www.weldinspectpro.com', 'https://app.weldinspectpro.com']);
const REQUEST_HEADERS = ['accept', 'accept-language', 'authorization', 'content-type', 'cookie', 'x-wip-visitor', 'x-wip-analytics-consent', 'x-checkout-token', 'x-tenant', 'x-tenant-id', 'x-request-id', 'x-csrf-token', 'idempotency-key'];
const CORS_HEADERS = REQUEST_HEADERS.filter((header) => !['cookie', 'accept-language'].includes(header));
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const RECOVERABLE_ERRORS = new Set(['BILLING_METHODS_UNAVAILABLE', 'PROVIDER_RESPONSE_UNCONFIRMED', 'CHECKOUT_RECONCILIATION_REQUIRED', 'BILLING_PROVIDER_UNAVAILABLE', 'BILLING_LEGAL_UNAVAILABLE', 'BILLING_PRICE_UNAVAILABLE', 'BILLING_VAT_UNAVAILABLE', 'BILLING_PLAN_UNAVAILABLE', 'BILLING_QUOTA_UNAVAILABLE', 'BILLING_SELLER_UNAVAILABLE', 'LEAD_STORAGE_UNAVAILABLE']);

function apiBase(env = {}, hostname = '') {
  // A Pages preview must not inherit the customer API. Only a separate Azure
  // test app can serve its requests, regardless of the live bindings.
  if (/^[a-z0-9-]+\.nen1090-marketing\.pages\.dev$/i.test(hostname)) {
    const preview = String(env.WELD_PREVIEW_API_ORIGIN || '').trim();
    if (!/^https:\/\/nen1090-api-(?:qa|staging|test|preview)(?:-[a-z\d-]+)?(?:\.[a-z\d-]+)?\.azurewebsites\.net\/?$/i.test(preview) || /-prod(?:uction)?(?:[-.]|$)/i.test(preview)) return null;
    return new URL(preview).origin;
  }
  const value = String(env.API_BASE_URL || env.VITE_API_BASE_URL || env.WELDINSPECT_API_BASE_URL || '').trim();
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:' || !/^[a-z\d][a-z\d.-]*\.azurewebsites\.net$/i.test(url.hostname) || url.username || url.password || url.port || url.search || url.hash || !['', '/'].includes(url.pathname)) return null;
  return url.origin;
}
function routePath(paramsPath) {
  const raw = Array.isArray(paramsPath) ? paramsPath.join('/') : String(paramsPath || '').replace(/^\/+/, '');
  try {
    const segments = raw.split('/').filter(Boolean).map((part) => decodeURIComponent(part));
    if (segments.some((part) => part === '.' || part === '..' || /[\\/?#%\u0000-\u001f]/.test(part))) return null;
    if (segments[0] !== 'api') segments.unshift('api');
    return `/${segments.map(encodeURIComponent).join('/')}`;
  } catch { return null; }
}
function trustedOrigin(origin) {
  if (PUBLIC_ORIGINS.has(origin)) return true;
  try {
    const url = new URL(origin);
    return url.origin === origin && url.protocol === 'https:' && !url.port && (url.hostname === 'nen1090-marketing.pages.dev' || /^[a-z\d-]+\.nen1090-marketing\.pages\.dev$/i.test(url.hostname));
  } catch { return false; }
}
function cors(request) {
  const origin = request.headers.get('Origin');
  const headers = { Vary: 'Origin' };
  if (origin && trustedOrigin(origin)) Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': METHODS.join(','), 'Access-Control-Allow-Headers': CORS_HEADERS.join(','), 'Access-Control-Max-Age': '600' });
  return headers;
}
function responseHeaders(request) {
  return { ...cors(request), 'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', 'X-WIP-Proxy-Version': '2026-12-02-private-checkout' };
}
function jsonResponse(request, status, code, message) {
  return new Response(JSON.stringify({ ok: false, detail: { code, message } }), { status, headers: { ...responseHeaders(request), 'Content-Type': 'application/json; charset=utf-8' } });
}
function forwardHeaders(request) {
  const headers = new Headers();
  for (const name of REQUEST_HEADERS) if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  headers.set('Accept', request.headers.get('Accept') || 'application/json');
  headers.set('X-Forwarded-Host', new URL(request.url).host);
  headers.set('X-Forwarded-Proto', 'https');
  // Cloudflare supplies this header at the edge; never trust a caller's XFF.
  const clientIp = request.headers.get('CF-Connecting-IP') || '';
  if (clientIp.length <= 45 && /^[a-f\d:.]+$/i.test(clientIp)) headers.set('X-Forwarded-For', clientIp);
  return headers;
}
function sanitizeError(value) {
  if (Array.isArray(value)) return value.map(sanitizeError);
  if (!value || typeof value !== 'object') return value;
  const prohibited = /^(?:input|ctx|password|hashed_password|password_hash|api_key|secret|webhook_token|authorization|cookie|target_url|upstream_status|traceback|stack|sql|statement|params)$/i;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !prohibited.test(key)).map(([key, item]) => [key, sanitizeError(item)]));
}

export async function onRequest({ request, env, params = {} }) {
  const origin = request.headers.get('Origin');
  if ((origin && !trustedOrigin(origin)) || (!origin && request.headers.get('Sec-Fetch-Site') === 'cross-site' && !['GET', 'HEAD'].includes(request.method))) return jsonResponse(request, 403, 'ORIGIN_NOT_ALLOWED', 'Dit verzoek is niet toegestaan.');
  if (!METHODS.includes(request.method)) return jsonResponse(request, 405, 'METHOD_NOT_ALLOWED', 'Deze methode wordt niet ondersteund.');
  if (request.method === 'OPTIONS') {
    const requestedMethod = request.headers.get('Access-Control-Request-Method');
    const requestedHeaders = (request.headers.get('Access-Control-Request-Headers') || '').toLowerCase().split(',').map((header) => header.trim()).filter(Boolean);
    if ((requestedMethod && !METHODS.includes(requestedMethod)) || requestedHeaders.some((header) => !CORS_HEADERS.includes(header))) return jsonResponse(request, 403, 'PREFLIGHT_NOT_ALLOWED', 'Dit verzoek is niet toegestaan.');
    return new Response(null, { status: 204, headers: responseHeaders(request) });
  }
  const base = apiBase(env, new URL(request.url).hostname);
  if (!base) return jsonResponse(request, 503, 'API_UNAVAILABLE', 'De dienst is tijdelijk niet beschikbaar. Probeer het later opnieuw.');
  const path = routePath(params.path || []);
  if (!path) return jsonResponse(request, 400, 'INVALID_API_PATH', 'Deze aanvraag is ongeldig.');
  const incoming = new URL(request.url);
  const target = new URL(path, base);
  target.search = incoming.search;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let upstream;
  try {
    upstream = await fetch(target.href, { method: request.method, headers: forwardHeaders(request), body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(), redirect: 'manual', signal: controller.signal });
  } catch {
    return jsonResponse(request, 502, 'API_PROXY_FETCH_FAILED', 'De aanvraag kon niet worden bevestigd. Controleer de status voordat u opnieuw begint.');
  } finally { clearTimeout(timer); }

  const headers = new Headers(responseHeaders(request));
  for (const name of ['Content-Type', 'Content-Disposition', 'Retry-After', 'WWW-Authenticate']) if (upstream.headers.has(name)) headers.set(name, upstream.headers.get(name));
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json; charset=utf-8');
  if (upstream.status >= 300 && upstream.status < 400 && upstream.headers.has('Location')) {
    try {
      const redirected = new URL(upstream.headers.get('Location'), base);
      if (redirected.origin !== base || !redirected.pathname.startsWith('/api/')) throw new Error('External redirect');
      headers.set('Location', `${incoming.origin}${redirected.pathname}${redirected.search}`);
    } catch { return jsonResponse(request, 502, 'API_REDIRECT_REJECTED', 'De aanvraag kon niet veilig worden verwerkt.'); }
  }
  if (upstream.status >= 400) {
    let body;
    try { body = await upstream.json(); } catch { return jsonResponse(request, upstream.status >= 500 ? 502 : upstream.status, 'API_RESPONSE_UNAVAILABLE', 'De aanvraag kon niet worden verwerkt. Probeer het opnieuw of neem contact op.'); }
    if (upstream.status >= 500) {
      const detail = body?.detail;
      if (!detail || !RECOVERABLE_ERRORS.has(detail.code)) return jsonResponse(request, 502, 'API_RESPONSE_UNAVAILABLE', 'De aanvraag kon niet worden bevestigd. Controleer de status voordat u opnieuw begint.');
      body = { detail: { code: detail.code, message: typeof detail.message === 'string' ? detail.message.slice(0, 500) : 'De aanvraag kon niet worden bevestigd.' } };
      if (typeof detail.payment_id === 'string' && /^[a-f\d-]{36}$/i.test(detail.payment_id)) body.detail.payment_id = detail.payment_id;
      if (typeof detail.checkout_token === 'string' && /^[a-f\d]{64}$/i.test(detail.checkout_token)) body.detail.checkout_token = detail.checkout_token;
    } else body = sanitizeError(body);
    headers.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify(body), { status: upstream.status, headers });
  }
  return new Response(['HEAD'].includes(request.method) || [204, 205, 304].includes(upstream.status) ? null : upstream.body, { status: upstream.status, statusText: upstream.statusText, headers });
}
