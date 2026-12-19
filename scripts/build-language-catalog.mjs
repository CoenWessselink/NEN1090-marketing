import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const directory = path.join(root, 'scripts/i18n');
const source = JSON.parse(readFileSync(path.join(directory, 'source.json'), 'utf8'));
const nl = JSON.parse(readFileSync(path.join(directory, 'nl.json'), 'utf8'));
const de = JSON.parse(readFileSync(path.join(directory, 'de.json'), 'utf8'));
const en = Object.fromEntries(source.filter(item => item.en).map(item => [item.id, item.en]));
for (const filename of readdirSync(directory).filter(name => /^de-.*\.json$/.test(name)).sort()) Object.assign(de, JSON.parse(readFileSync(path.join(directory, filename), 'utf8')));
for (const filename of readdirSync(directory).filter(name => /^nl-.*\.json$/.test(name)).sort()) Object.assign(nl, JSON.parse(readFileSync(path.join(directory, filename), 'utf8')));
for (const filename of readdirSync(directory).filter(name => /^(?:checkout|extra|translations-.*)\.json$/.test(name)).sort()) {
  const entries = JSON.parse(readFileSync(path.join(directory, filename), 'utf8'));
  for (const [id, values] of Object.entries(entries)) {
    if (Array.isArray(values)) { if (values[0]) en[id] = values[0]; if (values[1]) de[id] = values[1]; if (values[2]) nl[id] = values[2]; }
    else { if (values.en) en[id] = values.en; if (values.de) de[id] = values.de; if (values.nl) nl[id] = values.nl; }
  }
}
const catalog = {};
const aliases = [];
const missing = [];
for (const item of source) {
  if (item.protected) continue;
  const values = { nl: nl[item.id] || item.nl, en: en[item.id], de: de[item.id] };
  if (!/[A-Za-zÀ-ž]/.test(item.key)) for (const language of ['nl', 'de', 'en']) values[language] ||= item.key;
  const absent = ['nl', 'de', 'en'].filter(language => !values[language]);
  if (absent.length) missing.push({ id: item.id, source: item.key, languages: absent });
  const translated = Object.fromEntries(Object.entries(values).filter(([, value]) => value));
  catalog[item.key] = translated;
  for (const alias of new Set([item.en, item.nl, ...Object.values(values)].filter(Boolean))) aliases.push([alias, translated]);
}
// Real source keys take precedence over a coincidentally identical translation
// (for example a full stop used to finish a translated consent sentence).
for (const [alias, translated] of aliases) if (!Object.hasOwn(catalog, alias)) catalog[alias] = translated;
const extra = {
  'Card': { nl: 'Creditcard', en: 'Card', de: 'Kreditkarte' },
  'SEPA direct debit': { nl: 'SEPA-incasso', en: 'SEPA direct debit', de: 'SEPA-Lastschrift' },
};
const home = JSON.parse(readFileSync(path.join(directory, 'home.json'), 'utf8'));
const examples = JSON.parse(readFileSync(path.join(directory, 'landing-examples.json'), 'utf8'));
for (const values of [...home, ...examples.flatMap(example => [example.title, example.body])]) {
  if (!values.nl || !values.de || !values.en) throw new Error('Missing homepage or landing page translation');
  for (const alias of Object.values(values)) catalog[alias] = values;
}
for (const values of Object.values(extra)) for (const alias of Object.values(values)) catalog[alias] = values;
// SEO metadata also changes in place when visitors switch language. Register
// these source-controlled values even if an older UI inventory omitted them.
const metadataFile = path.join(root, 'scripts/seo-metadata.json');
if (existsSync(metadataFile)) {
  for (const page of JSON.parse(readFileSync(metadataFile, 'utf8'))) {
    for (const index of [0, 1]) {
      const values = Object.fromEntries(['nl', 'en', 'de'].map(language => [language, page[language][index]]));
      for (const alias of Object.values(values)) catalog[alias] = values;
    }
  }
}
mkdirSync(path.join(root, 'assets/i18n'), { recursive: true });
const routeFile = path.join(directory, 'route-map.json');
const routes = existsSync(routeFile) ? JSON.parse(readFileSync(routeFile, 'utf8')) : {};
writeFileSync(path.join(root, 'assets/i18n/catalog.js'), `/* Generated from reviewed source UI translations. */\nwindow.WIP_TEXTS = ${JSON.stringify(catalog).replaceAll('<', '\\u003c')};\nwindow.WIP_LANGUAGE_ROUTES = ${JSON.stringify(routes).replaceAll('<', '\\u003c')};\n`);
mkdirSync(path.join(root, 'test-results'), { recursive: true });
writeFileSync(path.join(root, 'test-results/language-coverage.json'), JSON.stringify({ total: source.length, protected: source.filter(item => item.protected).length, complete: source.length - source.filter(item => item.protected).length - missing.length, missing }, null, 2) + '\n');
console.log(`Language coverage: ${source.length - source.filter(item => item.protected).length - missing.length}/${source.length - source.filter(item => item.protected).length} public UI messages have NL, DE and EN translations.`);
if (missing.length && !process.argv.includes('--development')) { console.error(`${missing.length} incomplete translations; see test-results/language-coverage.json.`); process.exitCode = 1; }
