import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { homepageCatalog } from './prepare-performance-assets.mjs';

// These examples continue the fictional S14 pipe spool in knowledge.json.
// The report screenshot is a separate demonstration of the product.
const guides = [
  {
    lang: 'nl', prefix: '/nl',
    route: '/nl/blog/inspectiefotos-koppelen-aan-lasrecords',
    product: '/nl/lasinspectie-software',
    title: 'Inspectiefoto’s koppelen aan lasrecords met een fotologboek',
    description: 'Koppel overzicht, detail en herinspectie aan één lasnummer. Bekijk het voorbeeld voor las W27 en download het fotologboek voor je inspectierapport.',
    alt: 'Rapportageoverzicht in de demo-omgeving van WeldInspect Pro',
    heading: 'Fotologboek voor las W27',
    columns: ['Leidingdeel', 'Aansluiting', 'Las', 'Foto', 'Datum', 'Rapport', 'Bijschrift'],
    captions: [
      'Overzicht van A04, gezien vanaf de flens.',
      'Detail van W27 aan de flenszijde. Zie overzicht F82.',
      'Herinspectie van W27 vanaf dezelfde kant als F83. Zie overzicht F82.'
    ],
    question: 'Wat als de foto per ongeluk bij W26 staat?',
    answer: 'Controleer het overzicht met de inspecteur. Leg bij de correctie de oude en de juiste verwijzing vast. Controleer daarna ook de fotobijlage van rapport R14 en noteer welke versie is gedeeld.',
    download: 'Download het ingevulde fotologboek',
    report: 'Bekijk de rapportagefuncties',
    prompt: 'Kan een collega na overdracht de juiste las terugvinden?',
    link: 'Volg las W27 van de eerste foto tot de herinspectie'
  },
  {
    lang: 'en', prefix: '',
    route: '/resources/linking-inspection-photos-to-weld-records',
    product: '/weld-inspection-software',
    title: 'How to link inspection photos to weld records',
    description: 'Use a weld ID to link the overview, close-up and reinspection photos. Follow weld W27 through two reports and download the sample weld photo log.',
    alt: 'Reporting workspace in the WeldInspect Pro demo',
    heading: 'Sample photo log for weld W27',
    columns: ['Spool', 'Branch', 'Weld', 'Photo', 'Date', 'Report', 'Caption'],
    captions: [
      'Overview of A04 looking from the flange.',
      'Close-up of W27 on the flange side. See overview F82.',
      'Reinspection of W27 from the same angle as F83. See overview F82.'
    ],
    question: 'What if a photo was filed against W26 by mistake?',
    answer: 'Check the overview with the inspector. Record the original and corrected weld references. Check the photo appendix to report R14 and note which revision was shared.',
    download: 'Download the completed photo log',
    report: 'Explore inspection reporting',
    prompt: 'Could a colleague locate the weld after handover?',
    link: 'Follow W27 from the first photo to reinspection'
  },
  {
    lang: 'de', prefix: '/de',
    route: '/de/resources/linking-inspection-photos-to-weld-records',
    product: '/de/weld-inspection-software',
    title: 'Prüffotos der richtigen Schweißnaht zuordnen',
    description: 'Ordnen Sie Übersicht, Detail und Nachprüfung einer Nahtnummer zu. Verfolgen Sie Naht W27 in zwei Prüfberichten und laden Sie die Fotoliste herunter.',
    alt: 'Berichtsübersicht in der Demoumgebung von WeldInspect Pro',
    heading: 'Beispiel einer Fotoliste für Naht W27',
    columns: ['Rohrstück', 'Abzweig', 'Naht', 'Foto', 'Datum', 'Bericht', 'Bildunterschrift'],
    captions: [
      'Übersicht von A04 mit Blick vom Flansch aus.',
      'Detail der Naht W27 auf der Flanschseite. Siehe Übersicht F82.',
      'Nachprüfung der Naht W27 aus demselben Blickwinkel wie F83. Siehe Übersicht F82.'
    ],
    question: 'Was tun, wenn das Foto versehentlich W26 zugeordnet wurde?',
    answer: 'Prüfen Sie die Übersicht gemeinsam mit dem Prüfer. Halten Sie die ursprüngliche und die korrigierte Zuordnung fest. Prüfen Sie auch die Fotoanlage zu Bericht R14 und vermerken Sie, welche Fassung weitergegeben wurde.',
    download: 'Ausgefüllte Fotoliste herunterladen',
    report: 'Berichtsfunktionen ansehen',
    prompt: 'Findet ein Kollege die Schweißnaht nach der Übergabe wieder?',
    link: 'Naht W27 vom ersten Foto bis zur Nachprüfung verfolgen'
  }
];

// Only decode punctuation and letters. Never turn encoded markup into tags.
const glyphs = {
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', nbsp: ' ',
  ouml: 'ö', uuml: 'ü', auml: 'ä', szlig: 'ß', Ouml: 'Ö', Uuml: 'Ü', Auml: 'Ä',
  eacute: 'é', euml: 'ë', iuml: 'ï', euro: '€', middot: '·', hellip: '…'
};
function clean(text) {
  return text.replace(/&(?:amp;)*(\w+|#\d+|#x[0-9a-fA-F]+);/g, (original, entity) => {
    if (Object.hasOwn(glyphs, entity)) return glyphs[entity];
    if (!entity.startsWith('#')) return original;
    const code = Number(entity.slice(1).replace(/^x/, '0x'));
    if (!Number.isInteger(code) || code > 0x10ffff) return original;
    const letter = String.fromCodePoint(code);
    return /^[\p{L}’‘“”–—…·€]$/u.test(letter) ? letter : original;
  });
}
function photoLog(dir, g) {
  const csv = '/weld-photo-log-' + g.lang + '.csv';
  const records = [['F82','2026-03-03','R14'], ['F83','2026-03-03','R14'], ['F91','2026-03-06','R15']]
    .map((fields, i) => ['S14','A04','W27', ...fields, g.captions[i]]);
  const rows = [g.columns, ...records].map(row => row.map(field => '"' + field.replaceAll('"','""') + '"').join(','));
  writeFileSync(join(dir, csv), '\ufeff' + rows.join('\r\n') + '\r\n');
  const list = records.map(([, , , photo, date, report, caption]) =>
    '<li><strong>' + photo + '</strong> · <time datetime="' + date + '">' + date + '</time> · ' + report + '<br>' + caption + '</li>').join('');
  return '<section id="wip-photo-log"><h2>' + g.heading + '</h2><ol>' + list +
    '</ol><p><a download data-wip-locale-link href="' + csv + '">' + g.download + ' (CSV)</a></p>' +
    '<details><summary style="cursor:pointer;font-weight:600">' + g.question + '</summary><p>' + g.answer + '</p></details>' +
    '<p><a href="' + g.prefix + '/reports">' + g.report + '</a></p></section>';
}

function editGuide(html, g, log, images) {
  const image = '<img width="1440" height="960" decoding="async" fetchpriority="high" style="height:auto;object-fit:contain" ' +
    'alt="' + g.alt + '" src="' + images.full + '" srcset="' + images.small + ' 720w, ' +
    images.full + ' 1440w" sizes="(max-width:820px) calc(100vw - 40px), (max-width:1280px) 46vw, 600px">';
  const out = html
    .replace(/<title>[^<]+<\/title>/, '<title>' + g.title + ' | WeldInspect Pro</title>')
    .replace(/<h1>[^<]+<\/h1>/, '<h1>' + g.title + '</h1>')
    .replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*/g, '$1' + g.title + ' | WeldInspect Pro')
    .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*/g, '$1' + g.description)
    .replace(/(<div class="route-hero-media">\s*)<img\b[^>]+>/, '$1' + image)
    .replace(/(<article class="article-depth field-example"[^>]*>[\s\S]*?)<\/article>/, (_, start) => start + log + '</article>')
    .replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (block, body) => {
      const graph = JSON.parse(body);
      const article = [].concat(graph['@graph'] || graph).find(item => item['@type'] === 'Article');
      if (!article) return block;
      Object.assign(article, {headline:g.title, name:g.title, description:g.description,
        image:'https://weldinspectpro.com' + images.full});
      return '<script type="application/ld+json">' + JSON.stringify(graph).replaceAll('<','\\u003c') + '</script>';
    });
  if (!out.includes(log) || !out.includes(images.small)) throw Error('Unexpected photo guide layout ' + g.route);
  return out;
}

// The selector translates UI labels in place. New editorial text, downloads
// and report screenshots must use the matching published document as well.
function articleLanguage() {
  const original = document.querySelector('link[rel="canonical"]').href;
  const paths = new Map(Array.from(document.querySelectorAll('link[hreflang]'),
    a => [a.hreflang, new URL(a.href).pathname]));
  function navigate(lang) {
    const path = paths.get(lang);
    if (!['nl','en','de'].includes(lang) || !path || path === new URL(original).pathname) return;
    const url = new URL(location.href);
    url.pathname = path;
    url.searchParams.delete('lang');
    location.replace(url.href);
  }
  window.addEventListener('wip:languagechange', e => navigate(e.detail.language));
  navigate(new URL(location.href).searchParams.get('lang'));
}

export async function enhanceInspectionGuides(dir, assets) {
  const nav = '(' + articleLanguage.toString() + ')();';
  const navFile = '/assets/js/article-language.'+createHash('sha256').update(nav).digest('hex').slice(0,16)+'.js';
  writeFileSync(join(dir,navFile),nav);
  const report = assets.find(item => item.source.endsWith('/r01-reports-demo.png'));
  const mobile = await sharp(join(dir, report.source)).resize({width:720}).webp({quality:86}).toBuffer();
  const key = createHash('sha256').update(mobile).digest('hex').slice(0,16);
  const images = { full:'/' + report.target, small:'/assets/images/screenshots/reports-720.' + key + '.webp' };
  writeFileSync(join(dir, images.small), mobile);
  const logs = new Map(guides.map(g => [g.route, photoLog(dir, g)]));
  const xml = readFileSync(join(dir, 'sitemap.xml'), 'utf8');
  const urls = new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname));
  let patched = 0;
  for (const g of guides) {
    for (const route of [g.route, g.product, g.prefix + '/reports']) {
      if (!urls.has(route)) throw Error('Missing inspection route ' + route);
    }
  }
  for (const route of urls) {
    if (/(^|\/)(?:legal|privacy|terms|dpa|algemene-voorwaarden|login|inloggen)(?:[./]|$)/.test(route)) continue;
    const guide = guides.find(g => route === g.route);
    const source = guides.find(g => route === g.product || route === g.prefix + '/reports');
    for (const file of [join(dir, route + '.html'), join(dir, route, 'index.html')].filter(existsSync)) {
      const original = readFileSync(file, 'utf8');
      // Keep scripts, style declarations and code examples intact.
      let html = original.replace(/<(script|style|code|pre)\b[^>]*>[\s\S]*?<\/\1>|[^<]+|</gi,
        part => /^<(?:script|style|code|pre)\b/i.test(part) && !part.startsWith('<script type="application/ld+json">') ? part : clean(part));
      if (guide) html = editGuide(html, guide, logs.get(route), images);
      if (source) {
        const link = '<p class="wip-photo-ref" style="line-height:1.55;overflow-wrap:anywhere">' + source.prompt +
          ' <a style="text-decoration:underline" href="' + source.route + '#wip-photo-log">' + source.link + '</a></p>';
        html = html.replace(/(<p class="lead">[\s\S]*?<\/p>)/, (_, lead) => lead + link);
        if (!html.includes(link)) throw Error('Missing product introduction ' + route);
      }
      if (guide || source || html.includes('id="r08"')) {
        html = html.replace('</head>', '<script src="'+navFile+'" defer></script></head>');
      }
      if (html !== original) { writeFileSync(file, html); patched++; }
    }
  }
  // These three localized articles share a small subset of the full dictionary.
  // Keep the entire language routing table. Do not touch the checkout or the app.
  const pages = guides.flatMap(g => [join(dir,g.route+'.html'),join(dir,g.route,'index.html')]).filter(existsSync);
  const read = file => readFileSync(file, 'utf8');
  const inputs = [...pages, join(dir,'assets/js/language.js'), join(dir,'assets/js/site.js')].map(read);
  const dictionary = homepageCatalog(read(join(dir,'assets/i18n/catalog.js')),inputs)
    .replace('Generated homepage translations; other pages retain the full catalog.', 'Generated translations for inspection photo guides.');
  const fingerprint = createHash('sha256').update(dictionary).digest('hex').slice(0,16);
  const compact = '/assets/i18n/photo-catalog.'+fingerprint+'.js';
  writeFileSync(join(dir,compact),dictionary);
  for(const file of pages){
    const updated=read(file).replace(/\/assets\/i18n\/catalog\.[a-f0-9]{16}\.js/g,compact);
    if(!updated.includes(compact))throw Error('Missing guide language bundle '+file);
    writeFileSync(file,updated);
  }
  console.log('Inspection guides and typography updated in ' + patched + ' documents. Mobile report image ' + mobile.length + ' bytes.');
}
