import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Dutch alternate paths identify a topic across the three route structures.
// Each pair of articles supports a specific task and its product or standards page.
const topics = [
  [['Lasinspectie op de werkvloer', 'Weld inspection on site', 'Schweißnahtprüfung vor Ort'], [
    ['complete-gids-lasinspectie', 'hoe-werkt-lasinspectie', 'lasinspectie-software', 'inspections'],
    ['lasinspectie-checklist', 'documenten-bij-lasinspectie', 'lasinspectie-checklist', 'weld-inspection-tools'],
    ['visuele-lasinspectie-uitgelegd', 'lasfouten-herkennen', 'iso-17637', 'iso-5817'],
  ]],
  [['Digitale registratie en foto’s', 'Digital records and photos', 'Digitale Aufzeichnungen und Fotos'], [
    ['digitale-lasinspectie-voordelen', 'lasinspecties-digitaal-vastleggen', 'digitale-lasinspectie', 'las-controle-app'],
    ['lasinspectie-fotos-bewijslast', 'inspectiefotos-koppelen-aan-lasrecords', 'lasinspectie-rapportage', 'inspection-reporting'],
    ['waarom-excel-niet-genoeg-is-voor-lasdocumentatie', 'waarom-spreadsheets-tekortschieten-bij-lasdocumentatie', 'lasdossier-software', 'projectdocumentatie-staalbouw'],
  ]],
  [['EN 1090 en projectstart', 'EN 1090 and project setup', 'EN 1090 und Projektstart'], [
    ['wat-is-en-1090', 'complete-gids-en-1090', 'en-1090', 'en-1090-software'],
    ['en-1090-checklist-projectstart', 'en-1090-documentatie-checklist', 'en-1090-documentatie', 'en-1090-software'],
  ]],
  [['CE-dossier en oplevering', 'CE documentation and handover', 'CE-Dokumentation und Übergabe'], [
    ['ce-dossier-uitleg-staalbouw', 'wat-is-een-ce-dossier', 'ce-dossier-checklist', 'ce-dossier-software'],
    ['ce-dossier-opbouwen-tijdens-project', 'wps-inspecties-en-ce-dossier-combineren', 'ce-dossier-software', 'lasdossier-software'],
    ['dossierstress-voorkomen-bij-oplevering', 'rapportage-tijdens-uitvoering', 'reports', 'lasinspectie-rapportage'],
  ]],
  [['Lasprocedures en kwalificaties', 'Welding procedures and qualifications', 'Schweißverfahren und Qualifikationen'], [
    ['wps-wat-is-dat', 'wpq-wat-is-dat', 'wps-wpq-documentatie', 'wps-wpqr-software'],
    ['wps-wpq-koppelen-aan-las', 'verschil-tussen-wps-en-wpq', 'wps-wpq-documentatie', 'iso-15609'],
    ['materiaaltraceerbaarheid-uitgelegd', 'hoe-voorkom-je-auditproblemen-bij-lasprojecten', 'materiaaltraceerbaarheid', 'en-10204'],
  ]],
  [['ISO 3834 en kwaliteitsbewaking', 'ISO 3834 and quality control', 'ISO 3834 und Qualitätssicherung'], [
    ['complete-gids-iso-3834', 'iso-3834-eisen', 'iso-3834', 'laskwaliteit-borging'],
    ['open-punten-lasprojecten-beheren', 'open-punten-in-kwaliteitscontrole', 'inspectiepunten-opvolgen', 'lascontrole-software'],
    ['kwaliteitscontrole-staalbouw', 'qa-qc-dashboard-staalbouw', 'kwaliteitscontrole-staalbouw', 'use-cases'],
  ]],
];

// Connect related tasks in both directions. Keep the lists short and local to the subject.
const routes = {
  'en-1090': ['en-1090-1', 'en-1090-2', 'en-1090-3', 'en-1090-documentatie'],
  'iso-3834': ['iso-3834-2', 'iso-3834-3', 'iso-3834-4', 'iso-14731'],
  'standards': ['welding-standards', 'welding-compliance', 'iso-14731'],
  'welding-standards': ['iso-17635', 'iso-17637', 'iso-9712', 'iso-15614-1'],
  'welding-compliance': ['laskwaliteit-borging', 'en-1090-documentatie', 'ce-dossier-checklist'],
  'wps-wpqr-software': ['iso-15614-1', 'iso-15609', 'iso-9606-1'],
  'inspections': ['inspectiepunten-opvolgen', 'iso-17635', 'iso-17637'],
  'inspection-reporting': ['reports', 'inspectiepunten-opvolgen'],
  'lasinspectie-software': ['lasdossier-software', 'inspection-reporting'],
  'ce-dossier-software': ['ce-dossier-checklist', 'projectdocumentatie-staalbouw'],
  'kwaliteitscontrole-staalbouw': ['laskwaliteit-borging', 'case-studies'],
  'platform': ['security', 'case-studies', 'projectdocumentatie-staalbouw'],
  'case-studies': ['case-studies/tasche-staalbouw', 'use-cases'],
};

const labels = {
  hub: ['Meer artikelen per onderwerp', 'More articles by topic', 'Weitere Artikel nach Thema'],
  article: ['Verder lezen en toepassen', 'Related reading and tools', 'Weiterführende Artikel und Werkzeuge'],
  related: ['Gidsen en verwante werkprocessen', 'Guides and related workflows', 'Leitfäden und verwandte Arbeitsabläufe'],
  standards: ['Normen en documentatie', 'Standards and documentation', 'Normen und Dokumentation'],
};
const css = `
.wip-reading{padding-block:clamp(2rem,4vw,4rem);color:var(--ink);border-top:1px solid var(--line)}
.wip-reading h2{font-size:clamp(1.35rem,2vw,1.8rem);margin:0 0 1.25rem}
.wip-reading h3{margin:0 0 .45rem;font-size:1.12rem;line-height:1.4}
.wip-reading ul{margin:0;padding:0;list-style:none}
.wip-reading li{margin:0;padding:0;border-top:1px solid var(--line)}
.wip-reading a{display:block;color:var(--brand-hover);font-size:1rem;font-weight:550;line-height:1.5;text-decoration:underline;text-underline-offset:.2em;overflow-wrap:anywhere;padding-block:.65rem}
.wip-reading a:hover{color:var(--ink)}
.wip-reading a:focus-visible{outline:3px solid var(--brand);outline-offset:2px}
.wip-topics,.wip-picks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));gap:1.5rem 2rem}
.wip-picks{row-gap:0}
.wip-topics>div{min-width:0;overflow-wrap:anywhere}
`;

function relatedPages() {
  const links = new Map();
  function add(from, to) {
    if (!links.has(from)) links.set(from, new Set());
    links.get(from).add(to);
  }
  function connect(a, b) {
    add(a, b);
    add(b, a);
  }
  for (const [from, destinations] of Object.entries(routes)) {
    for (const to of destinations) connect(from, to);
  }
  for (const [, pairs] of topics) {
    for (const [first, second, ...destinations] of pairs) {
      connect('blog/' + first, 'blog/' + second);
      for (const article of [first, second]) {
        for (const to of destinations) connect('blog/' + article, to);
      }
    }
  }
  return links;
}

function readCatalog(output) {
  const catalog = { nl: new Map(), en: new Map(), de: new Map() };
  const xml = readFileSync(join(output, 'sitemap.xml'), 'utf8');
  for (const [, location] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const path = new URL(location).pathname;
    const files = [join(output, path + '.html'), join(output, path, 'index.html')].filter(existsSync);
    const html = readFileSync(files[0], 'utf8');
    const lang = html.match(/<html\b[^>]*\blang="([^"]+)"/)?.[1];
    const topic = html.match(/hreflang="nl" href="https:\/\/weldinspectpro\.com\/nl\/([^"]*)"/)?.[1];
    if (!catalog[lang] || !topic) continue;
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1].split(' | ')[0]
      .replace(/&amp;(rsquo|lsquo|rdquo|ldquo|nbsp|ouml|uuml|auml|szlig|#\d+);/g, '&$1;').trim();
    if (!title || catalog[lang].has(topic)) throw new Error('Invalid discovery metadata for ' + path);
    catalog[lang].set(topic, { path, files, title });
  }
  return catalog;
}

export function discover(output) {
  const cssPath = '/assets/css/reading.' + createHash('sha256').update(css).digest('hex').slice(0, 16) + '.css';
  writeFileSync(join(output, cssPath), css);
  const related = relatedPages();
  const catalog = readCatalog(output);
  let count = 0;
  for (const [index, lang] of ['nl', 'en', 'de'].entries()) {
    const local = catalog[lang];
    function get(key) {
      const page = local.get(key);
      if (!page) throw new Error('Missing discovery route ' + lang + ' ' + key);
      return page;
    }
    const hub = 'blog/';
    const articles = topics.flatMap(([, pairs]) => pairs.flatMap(([a, b]) => [hub + a, hub + b]));
    const allArticles = [...local.keys()].filter(k => k.startsWith(hub) && k !== hub);
    if (new Set(articles).size !== articles.length || allArticles.some(key => !articles.includes(key))) {
      throw new Error('Update the reading topics for ' + lang);
    }
    for (const key of [hub, ...related.keys()]) {
      const page = get(key);
      for (const file of page.files) {
        const html = readFileSync(file, 'utf8');
        if (html.includes('id="wip-reading-title"')) continue;
        const main = html.match(/<main\b[^>]*>[\s\S]*?<\/main>/)?.[0];
        if (!main) throw new Error('Missing main on ' + page.path);
        const existing = new Set([...main.matchAll(/<a\b[^>]*\bhref="([^"#?]*)/g)].map(m => m[1]));
        function list(keys, className = '') {
          const links = [...keys].map(get).filter(target => !existing.has(target.path) && target !== page)
            .map(({ path, title }) => '<li><a href="' + path + '">' + title + '</a></li>');
          return links.length ? '<ul' + (className ? ' class="' + className + '"' : '') + '>' + links.join('') + '</ul>' : '';
        }
        let body, label;
        if (key === hub) {
          const groups = topics.map(([headings, pairs]) => {
            const links = list(pairs.flatMap(([a, b]) => [hub + a, hub + b]));
            return links ? '<div><h3>' + headings[index] + '</h3>' + links + '</div>' : '';
          }).join('');
          body = groups && '<div class="wip-topics">' + groups + '</div>';
          label = labels.hub[index];
        } else {
          body = list(related.get(key), 'wip-picks');
          label = (key.startsWith(hub) ? labels.article : /^(iso-|en-10|standards|welding-)/.test(key) ? labels.standards : labels.related)[index];
        }
        if (!body) continue;
        const block = '<nav class="wip-reading" aria-labelledby="wip-reading-title"><div class="container"><h2 id="wip-reading-title">' +
          label + '</h2>' + body + '</div></nav>';
        const position = key === hub ? main.indexOf('<section class="section section-alt"') :
          main.search(/<section\b[^>]*\bclass="[^"]*\bfinal-cta\b/);
        const offset = position < 0 ? main.indexOf('</main>') : position;
        const updatedMain = main.slice(0, offset) + block + main.slice(offset);
        const updated = html.replace(main, () => updatedMain)
          .replace('</head>', '<link rel="stylesheet" href="' + cssPath + '"></head>');
        writeFileSync(file, updated);
        count++;
      }
    }
  }
  console.log('Reading navigation: ' + count + ' HTML files updated across NL, EN and DE.');
}
