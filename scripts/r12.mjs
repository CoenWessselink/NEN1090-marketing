import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { qualifications, copy } from './r12-copy.mjs';

const origin = 'https://weldinspectpro.com';
const asme = 'https://www.asme.org/getmedia/da16571d-b783-4ab1-8d23-812409c863cf/bpvc_ix_qw-484a-2023-1.pdf';
const twi = 'https://www.twi-global.com/technical-knowledge/job-knowledge/welding-procedure-039';
const anchor = (path, label) => '<a data-wip-locale-link href="' + path + '" style="text-decoration:underline">' + label + '</a>';
const steps = list => '<ol>' + list.map(text => '<li>' + text + '</li>').join('') + '</ol>';
const download = (path, label) => '<a data-wip-locale-link download href="' + path + '" style="text-decoration:underline">' + label + ' (CSV)</a>';
const block = (id, body) => '<section id="' + id + '" style="max-width:48rem;margin:2rem auto;padding:clamp(16px,4vw,32px);border:1px solid #bdd5d8;border-radius:16px;background:#f4fafb;color:#15394a;line-height:1.55;overflow-wrap:anywhere">' + body + '</section>';

function csv(dir, path, rows) {
  const values = rows.map(row => row.map(x => '"' + x.replaceAll('"', '""') + '"').join(','));
  writeFileSync(join(dir, path), '\ufeff' + values.join('\r\n') + '\r\n');
  return path;
}

function urls(lang) {
  const prefix = lang === 'en' ? '' : '/' + lang;
  const nl = lang === 'nl';
  const register = {en:'/weld-log-checklist/', nl:'/nl/lasregister-checklist/', de:'/de/nahtliste-checkliste/'}[lang];
  return {
    register,
    compare:register.slice(0, -1) + {en:'-compare/', nl:'-vergelijken/', de:'-vergleich/'}[lang],
    tools:prefix + '/weld-inspection-tools',
    software:prefix + (nl ? '/lasinspectie-software' : '/weld-inspection-software'),
    inspections:prefix + '/inspections',
    photo:prefix + (nl ? '/blog/inspectiefotos-koppelen-aan-lasrecords' : '/resources/linking-inspection-photos-to-weld-records'),
    wpq:'/' + lang + '/blog/wpq-wat-is-dat',
    distinction:prefix + (nl ? '/blog/verschil-tussen-wps-en-wpq' : '/resources/wps-vs-wpq-explained'),
    documentation:prefix + (nl ? '/wps-wpq-documentatie' : '/wps-wpq-documentation-software'),
    standard:prefix + '/standards',
    norm:prefix + '/en-1090-1'
  };
}

// Localized landing pages must refer to themselves, including Article graphs
// inherited from another language. Keep FAQ, catalog and legal graphs intact.
function schema(html, url, lang, meta) {
  return html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (original, body) => {
    const data = JSON.parse(body);
    let changed = false;
    for (const item of [].concat(data['@graph'] || data)) {
      if (item['@type'] === 'Article' && (meta || item.mainEntityOfPage)) {
        if (typeof item.mainEntityOfPage === 'object') continue;
        if (item.mainEntityOfPage !== url) {
          item.mainEntityOfPage = url;
          item.inLanguage = lang;
          changed = true;
        }
      }
      if (!meta || !['Article','WebPage'].includes(item['@type'])) continue;
      Object.assign(item, {url, name:meta[1], description:meta[2], inLanguage:lang});
      if (item['@type'] === 'Article') item.headline = meta[1];
      changed = true;
    }
    return changed ? '<script type="application/ld+json">' + JSON.stringify(data).replaceAll('<','\\u003c') + '</script>' : original;
  });
}

function updateIntro(html, [title, h1, description, lead]) {
  const branded = title + ' | WeldInspect Pro';
  const result = html.replace(/<title>[^<]+<\/title>/, '<title>' + branded + '</title>')
    .replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*/g, '$1' + branded)
    .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*/g, '$1' + description)
    .replace(/<h1>[^<]+<\/h1>/, '<h1>' + h1 + '</h1>');
  return lead ? result.replace(/(<\/h1>\s*<p(?: class="lead")?>)[^<]+/, '$1' + lead) : result;
}

function qualify(html, dir, lang, paths) {
  const q = qualifications[lang];
  const values = ['L-04', '2026-02-11', q.values[0], 'WPS-12 (rev. 2)', 'W-17 / D-03 B', q.values[1]];
  const rows = q.fields.map((key,i) => [key, values[i]]);
  const sheet = csv(dir, '/wpq-review-' + lang + '.csv',
    [[q.heading, 'WPQ-08'], [q.note,''], ...rows, [q.label,q.ref], ...q.steps.map(step => [step,''])]);
  const sample = '<h2 id="wpq-example">' + q.heading + '</h2><p>' + q.note + '</p><dl>' +
    rows.map(([k,v]) => '<dt><strong>' + k + '</strong></dt><dd style="margin:0 0 .65rem">' + v + '</dd>').join('') +
    '</dl><p>' + download(sheet, q.sample) + '</p>';
  const checklist = '<h2 id="wpq-check">' + q.check + '</h2>' + steps(q.steps) +
    '<p>' + anchor(paths.register + '#records',q.register) + '</p><h2>' + q.question + '</h2><p>' +
    q.answer + '</p><p>' + q.terms + '</p><p>' + anchor(paths.distinction,q.more) + '</p>' +
    '<p>' + anchor(asme, q.info + ' · ASME QW-484A (PDF)') + ' · ' + anchor(twi,'TWI (EN)') + '</p>';
  // Keep the existing W-17 example, term definitions, navigation and demo.
  // Replace generic handover copy, rather than appending another long guide.
  return html.replace(/(<div class="article-body">)[\s\S]*?(<\/div><aside class="article-aside">)/, '$1' + sample + checklist + '$2')
    .replace(/<section class="article-(?:depth|review)">[\s\S]*?<\/section>/g, '')
    .replace(/(<p class="lead">[^<]+<\/p>)/, '$1<p>' + anchor('#wpq-example',q.heading) + '</p>');
}

function compare(html, dir, lang, c, paths) {
  const products = ['WeldInspect Pro','WeldEye','WeldCube','WeldTrace','WeldCloud','Excel'];
  const sheet = csv(dir,'/weld-software-comparison-' + lang + '.csv',
    [c.headers,...products.map(name => [name,...Array(c.headers.length - 1).fill('')])]);
  const test = '<section id="weld-comparison"><h2>' + c.compareTitle + '</h2><p>' + c.task + '</p>' +
    steps(c.steps) + '<p>' + download(sheet,c.download) + '</p><p>' + anchor(paths.register,c.links[0]) + '</p>';
  const page = html.replace(/<section><h2>[^<]+<\/h2><p>[^<]+<\/p><p>[^<]+<\/p><table class="compare">/,test + '<table class="compare">')
    .replace(/(>WeldInspect Pro<\/a><\/td><td>)[^<]+/, '$1' + c.focus)
    .replace(/(<\/table><p>)[^<]+/, '$1' + c.currency);
  if (lang !== 'en') return page;

  // Keep the product names and direct supplier links from growth/sources.json.
  // These are demo questions, not unverified feature ratings.
  const table = page.match(/<table class="compare">[\s\S]*?<\/table>/)?.[0];
  if (!table || !page.includes('<section><h2>First-year cost</h2>')) throw Error('Comparison layout changed');
  const tested = new Set();
  const matrix = table.replace('https://support.microsoft.com/nl-nl/excel/', 'https://support.microsoft.com/en-us/excel/')
    .replace('<th>Focus</th>', '<th>Focus</th><th>Question for the demo</th>')
    .replace(/<tr><td><a [^>]+>([^<]+)<\/a><\/td><td>[^<]+<\/td><\/tr>/g, (row, label) => {
      const product = label.replace(' ↗', '').trim();
      if (!c.questions[product]) throw Error('Missing comparison question for ' + product);
      tested.add(product);
      return row.replace('</tr>', '<td>' + c.questions[product] + '</td></tr>');
    });
  if (tested.size !== products.length) throw Error('Incomplete comparison matrix');
  const overview = '<section id="options"><h2>Which tool fits your inspection workflow?</h2>' +
    '<p>WeldInspect Pro publishes this guide. Each row gives you a question to ask during a demo. Check the exact edition, modules and equipment in your quote.</p>' +
    matrix + '</section>';
  const decision = '<h3>What counts as a pass?</h3><p>Give a colleague the exported files and drawing D-03. ' +
    'Ask them to find W-014, point out the original defect in R14 and show the result in R15. ' +
    'If your customer needs offline access, repeat the test on a second computer without a supplier login. ' +
    'Record any missing files before comparing retrieval times.</p><p>' + anchor(paths.photo, 'See a photo log with report references') + '</p>';
  const example = '<p><strong>Example for a team of four.</strong> Two fictional quotes cover the same modules and users. ' +
    'At €95 a month plus €480 for setup, the first year costs €1,620. ' +
    'At €125 a month with no setup fee, the total is €1,500. ' +
    'The higher monthly rate saves €120 in year one. The two quotes break even after 16 months.</p>';
  return page.replace(table + '<p>' + c.currency + '</p>', '')
    .replace('<section id="weld-comparison">', overview + '<section id="weld-comparison">')
    .replace('</ol>', '</ol>' + decision)
    .replace('<section><h2>First-year cost</h2>', '<section id="first-year"><h2>First-year cost</h2><p>' + c.currency + '</p>' + example)
    .replace('<div class="links">', '<div class="links"><a class="cta" download href="' + sheet + '">Get the CSV checklist</a>' +
      anchor('#first-year', 'Calculate first-year cost') + '</div><div class="links">');
}

function fallback(html, lang, pages) {
  if (!html.includes('class="btn-lang"')) return html;
  const target = lang === 'nl' ? 'en' : 'nl';
  const href = html.match(new RegExp('hreflang="' + target + '" href="([^"]+)"'))?.[1];
  if (!href || !pages.has(new URL(href).pathname)) throw Error('Missing language sibling ' + href);
  const label = {en:'Read this page in Dutch',de:'Diese Seite auf Niederländisch lesen',nl:'Lees deze pagina in het Engels'};
  const link = '<a class="btn-lang" href="' + new URL(href).pathname + '" hreflang="' + target + '" lang="' + target +
    '" aria-label="' + label[lang] + '">' + target.toUpperCase() + '</a>';
  return html.replace(/<a class="btn-lang"[^>]+>(?:NL|EN|DE)<\/a>/g, link);
}

export function publishSearchGuides(dir) {
  const read = path => readFileSync(join(dir,path),'utf8');
  const pages = new Set([...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname));
  const languageScript = read('/en/blog/wpq-wat-is-dat.html').match(/<script src="\/assets\/js\/article-language\.[a-f0-9]+\.js" defer><\/script>/)[0];
  const targets = new Map();
  for (const lang of ['en','nl','de']) for (const [key,path] of Object.entries(urls(lang))) {
    if (!pages.has(path)) throw Error('Missing page ' + path);
    targets.set(path,key);
  }
  let changed = 0;
  for (const path of pages) {
    const lang = path.startsWith('/nl/') ? 'nl' : path.startsWith('/de/') ? 'de' : 'en';
    const paths = urls(lang), c = copy[lang], q = qualifications[lang], key = targets.get(path);
    const ref = index => anchor(paths[['register','compare','photo','wpq','software','tools'][index]], c.links[index]);
    const links = (...ids) => '<p style="overflow-wrap:anywhere;line-height:1.65">' + ids.map(ref).join(' · ') + '</p>';
    const meta = key === 'wpq' ? [q.title,q.h1,q.description,q.lead] :
      key === 'photo' ? [c.photoTitle,c.photoH1,null] :
      ['tools','software','compare','standard'].includes(key) ? c[key] : null;
    const files = [path+'.html', path.replace(/\/$/,'')+'/index.html'].filter(file => existsSync(join(dir,file)));
    if (!files.length) throw Error('No HTML for ' + path);
    for (const file of files) {
      const original = read(file);
      let html = fallback(original,lang,pages);
      if (key === 'photo') meta[2] = html.match(/<meta name="description" content="([^"]+)"/)[1];
      if (meta) html = updateIntro(html, meta);
      if (key === 'wpq') html = qualify(html,dir,lang,paths);
      if (key === 'compare') html = compare(html,dir,lang,c,paths);
      if (key === 'tools') {
        html = html.replace(/(<div class="search-intro">)[\s\S]*?<\/div>/,
          '$1<h2>' + c.toolTitle + '</h2><p>' + c.toolIntro + '</p>' + links(2,3,4) + '</div>');
      }
      if (key === 'tools' || key === 'software') {
        html = html.replace(/(<p class="lead">[^<]+<\/p>)/,'$1' + (key === 'tools' ? links(0,1) : links(1,5)));
      }
      if (key === 'photo') html = html.replace('<section id="wip-photo-log">','<section id="wip-photo-log"><h2>' +
        c.fileTitle + '</h2><p style="overflow-wrap:anywhere">' + c.fileText + '</p>' + links(0));
      if (key === 'register') html = html.replace(/(<section id="log"><h2>[^<]+<\/h2>)/, '$1' + links(2,3));
      if (key === 'standard') html = html.replace('</section>', '</section>' + block('fpc-example','<h2>' +
        c.caseTitle + '</h2><p>' + c.caseText + '</p><p>' + anchor(paths.norm,c.standardLink) + '</p>' + links(0,3)));
      if (key === 'inspections' || key === 'documentation' || key === 'norm') {
        const related = key === 'norm' ? '<p>' + anchor(paths.standard + '#fpc-example',c.caseTitle) + '</p>' :
          key === 'inspections' ? links(2,0) : links(3,0);
        html = html.replace(/(<p class="lead">[\s\S]*?<\/p>)/, '$1' + related);
      }
      if (key === 'distinction') html = html.replace(/(<article class="article-depth field-example"[^>]*>[\s\S]*?)<\/article>/,'$1' + links(3) + '</article>');
      if (key && !['compare','register'].includes(key) && !html.includes(languageScript)) html = html.replace('</head>',languageScript+'</head>');
      html = schema(html,origin + path,lang,meta);
      if (meta && (!html.includes('<h1>'+meta[1]+'</h1>') || (meta[3] && !html.includes(meta[3])))) throw Error('Intro layout changed ' + file);
      if (key && !html.includes('data-wip-locale-link')) throw Error('Missing contextual link ' + file);
      if (key === 'wpq' && !html.includes('id="wpq-check"')) throw Error('No review ' + file);
      if (key === 'compare' && !html.includes('id="weld-comparison"')) throw Error('No comparison ' + file);
      if (html !== original) { writeFileSync(join(dir,file),html); changed++; }
    }
  }
  console.log('R12 · ' + targets.size + ' editorial pages, six CSV templates, ' + changed + ' localized HTML files');
}
