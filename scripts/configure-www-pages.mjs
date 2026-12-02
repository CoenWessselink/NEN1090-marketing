// One scoped operation: attach www to the existing Pages project. No DNS,
// permission, email, deployment, Worker or redirect APIs are called.
import { appendFile, writeFile } from 'node:fs/promises';

const PROJECT = 'nen1090-marketing';
const APEX = 'weldinspectpro.com';
const HOST = 'www.weldinspectpro.com';
const ZONE = 'add28d5e767f61e7ff61f15caa03651e';
const TARGET = 'nen1090-marketing.pages.dev';
const token = String(process.env.CF_API_TOKEN || '').trim();
const account = String(process.env.CF_ACCOUNT_ID || '').trim();
const prefix = `/accounts/${account}/pages/projects/${PROJECT}`;
const report = { host: HOST, project: PROJECT, action: 'none', result: 'not_started' };
const safe = (value) => {
  let text = String(value || '').slice(0, 500);
  for (const secret of [token, account]) if (secret) text = text.split(secret).join('[redacted]');
  return text.replace(/[\u0000-\u001f]/g, ' ');
};
const check = (condition, message) => { if (!condition) throw new Error(message); };

async function cf(method, path, body) {
  const reads = new Set([`/zones/${ZONE}`, prefix, `${prefix}/domains`, `${prefix}/domains/${HOST}`]);
  const allowedWrite = method === 'POST' && path === `${prefix}/domains` && JSON.stringify(body) === JSON.stringify({ name: HOST });
  check((method === 'GET' && reads.has(path) && body === undefined) || allowedWrite, 'Refused an operation outside the exact www binding scope.');
  let response;
  try {
    response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
      method, redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch { throw new Error(`Cloudflare ${method} response was not confirmed; no further write will be attempted.`); }
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success !== true) {
    const codes = Array.isArray(data?.errors) ? data.errors.map(error => Number(error.code)).filter(Number.isFinite) : [];
    throw new Error(`Cloudflare ${method} failed (HTTP ${response.status}; error codes ${codes.join(',') || 'unavailable'}).`);
  }
  return data.result;
}
function domainState(domain) {
  check(domain?.name === HOST, 'Cloudflare returned an unexpected hostname.');
  check(!domain.zone_tag || domain.zone_tag === ZONE, 'Cloudflare returned an unexpected zone for www.');
  return {
    name: domain.name, status: domain.status,
    validation_status: domain.validation_data?.status || null,
    verification_status: domain.verification_data?.status || null,
    validation_error: safe(domain.validation_data?.error_message),
    verification_error: safe(domain.verification_data?.error_message),
    zone_matches: domain.zone_tag === ZONE,
  };
}
async function publicDns(resolver, type) {
  const url = resolver === 'Cloudflare' ? `https://cloudflare-dns.com/dns-query?name=${HOST}&type=${type}` : `https://dns.google/resolve?name=${HOST}&type=${type}`;
  try {
    const response = await fetch(url, { headers: { Accept: 'application/dns-json' }, redirect: 'error', signal: AbortSignal.timeout(12000) });
    const data = await response.json();
    return { resolver, type, http_status: response.status, dns_status: data.Status, answers: (data.Answer || []).filter(answer => [1, 5, 28].includes(answer.type)).map(({ name, type, TTL, data }) => ({ name, type, ttl: TTL, data })) };
  } catch { return { resolver, type, error: 'DNS lookup not confirmed' }; }
}
async function publicHttps() {
  const hops = [];
  let url = new URL(`https://${HOST}/`);
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(12000), headers: { Accept: 'text/html' } });
      hops.push({ url: url.href, status: response.status });
      if (response.status >= 300 && response.status < 400 && response.headers.has('location')) {
        const next = new URL(response.headers.get('location'), url);
        check(next.protocol === 'https:' && [HOST, APEX].includes(next.hostname) && !next.username && !next.password && !next.port, 'HTTPS redirected outside the two authorized website hostnames.');
        url = next; continue;
      }
      const html = (await response.text()).slice(0, 262144);
      const canonical = html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1] || null;
      return { hops, final_status: response.status, tls_verified: true, canonical };
    }
    return { hops, error: 'Too many website redirects' };
  } catch { return { hops, tls_verified: false, error: 'Public HTTPS was not confirmed' }; }
}

try {
  check(token.length > 10 && /^[a-f\d]{32}$/i.test(account), 'Required scoped Cloudflare credentials are unavailable.');
  const zone = await cf('GET', `/zones/${ZONE}`);
  check(zone?.id === ZONE && zone.name === APEX && zone.status === 'active' && zone.account?.id === account, 'The expected active zone and account could not be confirmed.');
  report.zone = { name: zone.name, status: zone.status, account_matches: true };
  const project = await cf('GET', prefix);
  check(project?.name === PROJECT && project.subdomain === TARGET && project.production_branch === 'main' && Array.isArray(project.domains) && project.domains.includes(APEX), 'The expected production Pages project and apex binding could not be confirmed.');
  report.project_verified = { name: project.name, subdomain: project.subdomain, production_branch: project.production_branch, apex_present: true };
  const domains = await cf('GET', `${prefix}/domains`);
  check(Array.isArray(domains), 'Pages did not return a usable custom-domain list.');
  const apex = domains.find(domain => domain.name === APEX);
  check(apex?.status === 'active' && (!apex.zone_tag || apex.zone_tag === ZONE), 'The existing apex custom domain is not active in the expected zone.');
  report.apex = { name: APEX, status: apex.status };
  const existing = domains.find(domain => domain.name === HOST);
  if (existing) {
    report.action = 'already_attached';
    report.before = domainState(existing);
  } else {
    report.action = 'create_requested';
    report.created = domainState(await cf('POST', `${prefix}/domains`, { name: HOST }));
    report.action = 'created';
  }
  report.domain = domainState(await cf('GET', `${prefix}/domains/${HOST}`));
  report.public_dns = await Promise.all(['Cloudflare', 'Google'].flatMap(resolver => ['A', 'AAAA', 'CNAME'].map(type => publicDns(resolver, type))));
  report.public_https = await publicHttps();
  const dnsResolved = report.public_dns.some(lookup => lookup.dns_status === 0 && lookup.answers?.some(answer => [1, 28].includes(answer.type)));
  const httpsReady = report.public_https.tls_verified && report.public_https.final_status >= 200 && report.public_https.final_status < 400;
  report.result = report.domain.status === 'active' && dnsResolved && httpsReady ? 'active_and_verified' : !dnsResolved ? 'pending_dns' : 'pending_pages_or_https';
  if (!dnsResolved) report.required_dns_action = { type: 'CNAME', name: 'www', full_name: HOST, target: TARGET, note: 'Create or confirm this record through authorized Cloudflare DNS access; no DNS write was attempted here.' };
} catch (error) {
  report.result = 'blocked_or_unconfirmed';
  report.error = safe(error.message);
  process.exitCode = 1;
} finally {
  const serialized = JSON.stringify(report, null, 2);
  await writeFile('www-pages-result.json', serialized + '\n');
  console.log(serialized);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `## www Pages configuration\n\nResult: **${report.result}**. Action: **${report.action}**.\n\n\`\`\`json\n${serialized}\n\`\`\`\n`);
}
