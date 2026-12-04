import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { isNoindex } from './seo-utils.mjs';

const root = process.cwd();
const required = [
  'index.html',
  'platform.html',
  'inspections.html',
  'reports.html',
  'standards.html',
  'pricing.html',
  'resources.html',
  'trial.html',
  'demo.html',
  'legal.html',
  'terms.html',
  'privacy.html',
  'dpa.html',
  'acceptable-use.html',
  'billing-refund-policy.html',
  'service-availability.html',
  'assets/css/site.css',
  'assets/js/site.js',
  'functions/api/[[path]].js',
  '_headers',
  '_redirects',
  'robots.txt',
];

const coreHtmlFiles = [
  'index.html',
  'platform.html',
  'inspections.html',
  'reports.html',
  'standards.html',
  'pricing.html',
  'resources.html',
  'trial.html',
  'demo.html',
  'legal.html',
];

const forbidden = [
  'Connect this form to the production API endpoint',
  'placeholder',
  'Placeholder',
  'app.weldinspectapp.com',
  'Knowledge workflow overview',
  'practical reader need',
  'Dedicated story and product view',
  'Specific product moments',
  'thin product copy',
  'recycled product cards',
  'No recycled product cards',
  'Digitale werkprocess voor',
  'CE-dossieropbouwen',
  'complianceclaims',
];

const requiredLegalLinks = [
  '/legal',
  '/terms',
  '/privacy',
  '/dpa',
];

const requiredCleanRouteIndexes = [
  'platform/index.html',
  'inspections/index.html',
  'reports/index.html',
  'pricing/index.html',
  'demo/index.html',
  'standards/index.html',
  'resources/index.html',
  'contact/index.html',
  'trial/index.html',
  'privacy/index.html',
  'terms/index.html',
  'legal/index.html',
  'dpa/index.html',
  'nl/lasinspectie-software/index.html',
  'nl/en-1090-software/index.html',
  'nl/ce-dossier-software/index.html',
  'en-1090-software/index.html',
  'weld-inspection-software/index.html',
  'weld-inspection-app/index.html',
  'weld-inspection-tools/index.html',
  'welding-inspection-checklist/index.html',
  'ce-dossier-software/index.html',
  'wps-wpqr-software/index.html',
  'nl/lascontrole-software/index.html',
  'nl/las-controle-app/index.html',
  'nl/digitale-lasinspectie/index.html',
  'nl/wps-wpqr-software/index.html',
  'nl/lasinspectie-checklist/index.html',
  'nl/prijzen/index.html',
  'nl/demo/index.html',
  'nl/contact/index.html',
  'nl/trial/index.html',
];

const missing = required.filter((file) => !existsSync(join(root, file)));
const violations = [];
if (missing.length) violations.push(`Missing required files:\n${missing.join('\n')}`);

const missingRouteIndexes = requiredCleanRouteIndexes.filter((file) => !existsSync(join(root, file)));
if (missingRouteIndexes.length) violations.push(`Missing clean-route index files:\n${missingRouteIndexes.join('\n')}`);

function listFiles(dir) {
  const entries = readdirSync(dir);
  const files = [];
  for (const entry of entries) {
    if (entry === 'node_modules' || entry === '.git' || entry === 'dist') continue;
    const absolute = join(dir, entry);
    const relative = normalize(absolute.slice(root.length + 1)).replaceAll('\\', '/');
    const stat = statSync(absolute);
    if (stat.isDirectory()) files.push(...listFiles(absolute));
    else files.push(relative);
  }
  return files;
}

const allFiles = listFiles(root);
const htmlFiles = allFiles.filter((file) => extname(file) === '.html' && !file.startsWith('dist/'));
const textFiles = allFiles.filter((file) => ['.html', '.js', '.css', '.xml', '.txt'].includes(extname(file)) || file === '_headers' || file === '_redirects');

for (const file of textFiles) {
  const text = readFileSync(join(root, file), 'utf8');
  for (const needle of forbidden) {
    if (text.includes(needle)) violations.push(`${file}: contains forbidden value "${needle}"`);
  }
}

for (const file of htmlFiles) {
  const text = readFileSync(join(root, file), 'utf8');
  const savedLegalDocument = /^legal\/versions\/\d{4}-\d{2}-\d{2}\.\d+\/(?!index\.html)[a-z0-9.-]+\.html$/.test(file);
  if (savedLegalDocument) {
    if (!text.includes('<style>') || !text.includes('@media print')) violations.push(`${file}: saved legal document needs self-contained print styling`);
    if (/<script\b|<link\b[^>]*rel=["']stylesheet["']/i.test(text)) violations.push(`${file}: saved legal document must not depend on scripts or external styles`);
  } else {
    if (!text.includes('assets/css/site.css') && !text.includes('assets/css/home-performance.css')) violations.push(`${file}: missing stylesheet`);
    if (!text.includes('assets/js/site.js')) violations.push(`${file}: missing script`);
  }
  if (!/<title>[^<]{8,}<\/title>/i.test(text)) violations.push(`${file}: missing useful <title>`);
  if (!/<meta\s+name="description"\s+content="[^\"]{40,}"/i.test(text)) violations.push(`${file}: missing useful meta description`);
}

for (const file of coreHtmlFiles) {
  if (!existsSync(join(root, file))) continue;
  const text = readFileSync(join(root, file), 'utf8');
  for (const link of requiredLegalLinks) {
    if (!text.includes(link)) violations.push(`${file}: missing required legal link ${link}`);
  }
}

if (existsSync(join(root, 'robots.txt'))) {
  const robots = readFileSync(join(root, 'robots.txt'), 'utf8');
  if (!robots.includes('https://weldinspectpro.com/sitemap.xml')) violations.push('robots.txt: missing primary sitemap');
  if (existsSync(join(root, 'legal-sitemap.xml')) !== robots.includes('https://weldinspectpro.com/legal-sitemap.xml')) violations.push('robots.txt: legal sitemap declaration must match the generated file');
}

const legalRoutes = ['/legal', '/terms', '/privacy', '/dpa', '/acceptable-use', '/billing-refund-policy', '/service-availability'];
const legalSitemap = existsSync(join(root, 'legal-sitemap.xml')) ? readFileSync(join(root, 'legal-sitemap.xml'), 'utf8') : '';
for (const route of legalRoutes) {
  const file = join(root, `${route.slice(1)}.html`);
  if (!existsSync(file)) continue;
  const listed = legalSitemap.includes(`<loc>https://weldinspectpro.com${route}</loc>`);
  if (isNoindex(readFileSync(file, 'utf8'))) {
    if (listed) violations.push(`legal-sitemap.xml: noindex route ${route} must be excluded`);
  } else {
    if (!listed) violations.push(`legal-sitemap.xml: missing indexable legal route ${route}`);
  }
}

if (violations.length) {
  console.error(`Validation failed:\n${violations.join('\n')}`);
  process.exit(1);
}

console.log(`Validated ${htmlFiles.length} HTML pages, required production files, core legal links, metadata and forbidden domains.`);
