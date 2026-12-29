import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { profiles, topics } from './standard-topics.mjs';

const origin = 'https://weldinspectpro.com';
const languages = ['nl','en','de'];
const hub = 'welding-standards';
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const json = value => JSON.stringify(value).replaceAll('<','\\u003c');
const iso = id => 'https://www.iso.org/standard/' + id + '.html';
const references = {
  'en-1090-1':'https://www.nen.nl/nen-en-1090-1-2009-a1-2011-en-165878',
  'en-1090-2':'https://www.nen.nl/en/nen-en-1090-2-2018-a1-2024-en-323944',
  'en-1090-3':'https://www.nen.nl/en/nen-en-1090-3-2019-en-258089',
  'iso-3834':iso(81650), 'iso-3834-2':iso(81651), 'iso-3834-3':iso(81652), 'iso-3834-4':iso(81653),
  'iso-5817':iso(80209), 'iso-10042':iso(70566), 'iso-17637':iso(67259), 'iso-17635':iso(85705),
  'iso-9712':iso(75614), 'iso-9606-1':iso(54936), 'iso-9606-2':iso(40769),
  'iso-15614-1':iso(51792), 'iso-15614-2':iso(82483), 'iso-15609':iso(75556), 'iso-14731':iso(68893),
  'AWS D1.1':'https://www.aws.org/standards-and-publications/codes-and-standards/d1-1/',
  'AWS D1.2':'https://www.aws.org/standards-and-publications/codes-and-standards/d1-2/',
  'AWS D1.6':'https://pubs.aws.org/p/2108',
  'ASME IX':'https://www.asme.org/codes-standards/find-codes-standards/bpvc-ix-bpvc-section-ix-welding-brazing-fusing-qualifications',
  'API 1104':'https://www.api.org/products-and-services/standards/important-standards-announcements/1104',
};
function sources(slug) {
  const keys = {
    [hub]:['AWS D1.1','AWS D1.2','AWS D1.6','ASME IX','API 1104'],
    'en-1090':['en-1090-1','en-1090-2','en-1090-3'],
    'en-1090-3':['en-1090-3','iso-10042','iso-9606-2','iso-15614-2'],
    'iso-5817':['iso-5817','iso-10042'],
    'iso-9606-1':['iso-9606-1','iso-9606-2'],
    'iso-15614-1':['iso-15614-1','iso-15614-2'],
  }[slug] || [slug];
  return keys.map(k => [({'iso-3834':'ISO 3834-1','iso-15609':'ISO 15609-1'})[k] || k.toUpperCase().replace(/^(EN|ISO)-/,'$1 '),references[k]]);
}

const copy = {
  nl: {
    title:'Welk normprofiel past bij mijn project?', example:'Voorbeeld uit de praktijk', linked:'Gerelateerde normen',
    fpc:'Productiecontrole en EN 1090', source:'Toepassingsgebied bij de uitgever',
    question:'Wat vult WeldInspect Pro vooraf in?',
    answer:'Bij EN/ISO bepaalt de gekozen uitvoeringsklasse welk beschikbaar profiel kan worden voorgesteld. Een passend standaardprofiel kan de ingestelde niveaus voor ISO 3834 en ISO 5817 meenemen. Alleen bij een eenduidige koppeling wordt een beschikbaar inspectiesjabloon vooraf ingevuld. Controleer de instellingen en kies bij twijfel zelf.',
    green:'Wanneer tellen groene controlepunten mee?',
    confirm:'Bij een nieuwe, onbeoordeelde las is groen een voorstel. Markeer afwijkingen eerst. Bevestig elk gecontroleerd punt apart of bevestig alle resterende groene punten in één keer. Sla daarna de inspectie op. Eerdere resultaten en afwijkingen blijven behouden. Een herinspectie vraagt een nieuwe beoordeling.',
    demo:'Oefen het bevestigen in de demo', reference:'Vergelijk vooraf ingevulde normprofielen',
    unknown:'Controleer de normeditie en het inspectieplan van je project. De verantwoordelijke beoordeelt het werk en beslist over vrijgave.',
    profile:'Een passend profiel kan alleen worden voorgesteld als het in je organisatie beschikbaar is.',
  },
  en: {
    title:'Which standards profile fits my project?', example:'A practical example', linked:'Related standards',
    fpc:'Factory production control and EN 1090', source:'Scope published by the standards body',
    question:'What does WeldInspect Pro prefill?',
    answer:'For EN/ISO, the execution class you select determines which available profile can be suggested. A matching default profile can supply the configured ISO 3834 and ISO 5817 levels. An inspection template is prefilled only when there is a unique matching default. Review the settings and choose manually if needed.',
    green:'When do green checks count?',
    confirm:'Green is a suggestion for a new, unassessed weld. Mark deviations first. Confirm each inspected item individually or confirm all remaining green points together. Then save the inspection. Existing results and deviations are preserved. Reinspection requires a new assessment.',
    demo:'Practise confirming points in the demo', reference:'Compare prefilled standards profiles',
    unknown:'Check the edition and inspection plan specified for the project. The responsible reviewer assesses the work and decides on release.',
    profile:'A matching profile can only be suggested if it is available in your organisation.',
  },
  de: {
    title:'Welches Normprofil passt zu meinem Projekt?', example:'Beispiel aus der Praxis', linked:'Verwandte Normen',
    fpc:'Werkseigene Produktionskontrolle und EN 1090', source:'Anwendungsbereich beim Herausgeber',
    question:'Was füllt WeldInspect Pro im Voraus aus?',
    answer:'Bei EN/ISO bestimmt die gewählte Ausführungsklasse, welches verfügbare Profil vorgeschlagen werden kann. Ein passendes Standardprofil kann die hinterlegten Stufen für ISO 3834 und ISO 5817 übernehmen. Eine Prüfvorlage wird nur bei eindeutiger Zuordnung vorausgefüllt. Prüfen Sie die Einstellungen und wählen Sie bei Bedarf manuell aus.',
    green:'Wann zählen grüne Prüfpunkte?',
    confirm:'Bei einer neuen, noch ungeprüften Naht ist Grün ein Vorschlag. Markieren Sie zuerst Abweichungen. Bestätigen Sie geprüfte Punkte einzeln oder alle verbleibenden grünen Punkte gemeinsam. Speichern Sie danach die Prüfung. Vorhandene Ergebnisse und Abweichungen bleiben erhalten. Eine Nachprüfung erfordert eine neue Bewertung.',
    demo:'Bestätigung in der Demo ausprobieren', reference:'Vorausgefüllte Normprofile vergleichen',
    unknown:'Prüfen Sie die vorgegebene Normausgabe und den Prüfplan des Projekts. Die verantwortliche Person bewertet die Arbeit und entscheidet über die Freigabe.',
    profile:'Ein passendes Profil kann nur vorgeschlagen werden, wenn es in Ihrem Unternehmen verfügbar ist.',
  },
};

function profileSection(slug, lang, prefix) {
  const c = copy[lang], topic = topics[slug], index = languages.indexOf(lang);
  const related = topic.links.map(key => '<li><a href="' + prefix + '/' + key + '">' +
    escape(key === 'standards' ? c.fpc : topics[key][lang][0]) + '</a></li>').join('');
  const refs = sources(slug).map(([label,url]) => '<a href="' + escape(url) + '">' + label + '</a>').join(' · ');
  const families = profiles.map(([name,...text]) => '<div><dt>' + (Array.isArray(name) ? name[index] : name) +
    '</dt><dd>' + escape(text[index]) + '</dd></div>').join('');
  const details = slug === hub
    ? '<dl>' + families + '</dl><h3>' + c.question + '</h3><p>' + c.answer +
      '</p><h3 id="confirm-green">' + c.green + '</h3><p>' + c.confirm + '</p><p><a href="https://app.weldinspectpro.com/demo/?scenario=inspectie&amp;step=3&amp;lang=' + lang + '">' + c.demo + '</a></p>'
    : '<p>' + c.profile + ' <a href="' + prefix + '/' + hub + '#standard-profiles">' + c.reference + '</a></p>';
  return '<section id="standard-profiles" class="standard-profiles"><div class="container">' +
    '<div><h2>' + (slug === hub ? c.title : c.example) + '</h2><p>' + escape(topic[lang][2]) + '</p>' + details +
    '<p class="standard-review">' + c.unknown + '</p></div><aside><h3>' + c.linked + '</h3><ul>' + related +
    '</ul><h3>' + c.source + '</h3><p>' + refs + '</p></aside></div></section>';
}

function publishPage(html, slug, lang, prefix, languageScript) {
  const url = origin + prefix + '/' + slug;
  const c = copy[lang];
  const head = '<link rel="stylesheet" href="/assets/css/standard-profiles.css">' + (html.includes(languageScript) ? '' : languageScript);
  let page = html.replace('</head>', head + '</head>');
  if (slug === 'standards') {
    // Preserve the established EN 1090-1/FPC example and its incoming anchors.
    return page.replace(/(<section id="fpc-example"[\s\S]*?)(<\/section>)/, '$1<p>' + c.profile + ' <a href="' + prefix +
      '/' + hub + '#standard-profiles">' + c.reference + '</a></p>$2');
  }
  const [heading,description] = topics[slug][lang];
  const title = heading + ' | WeldInspect Pro';
  const schema = { '@context':'https://schema.org', '@type':'WebPage', url, name:heading, description, inLanguage:lang,
    citation:sources(slug).map(entry => entry[1]) };
  let hasPage = false;
  page = page.replace(/<title>[^<]+<\/title>/, '<title>' + escape(title) + '</title>')
    .replace(/(<meta (?:name|property)="(?:twitter:title|og:title)" content=")[^"]*/g, '$1' + escape(title))
    .replace(/(<meta (?:name|property)="(?:description|twitter:description|og:description)" content=")[^"]*/g, '$1' + escape(description))
    .replace(/<h1>[^<]+<\/h1>\s*<p class="lead">[^<]+<\/p>/, '<h1>' + escape(heading) + '</h1><p class="lead">' + escape(description) + '</p>')
    .replace(/<section class="section(?: workflow-section)?"><div class="container (?:split|standards-panel)">[\s\S]*?<\/section>/,
      () => profileSection(slug, lang, prefix))
    .replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (original,body) => {
      const graph = JSON.parse(body);
      for (const entity of [].concat(graph['@graph'] || graph)) {
        const type = entity['@type'];
        if (!['WebPage','Article','TechArticle'].includes(type)) continue;
        hasPage = true;
        Object.assign(entity, schema, { '@type':type });
        if (type !== 'WebPage') Object.assign(entity, {headline:heading,mainEntityOfPage:url});
      }
      return '<script type="application/ld+json">' + json(graph) + '</script>';
    });
  const extra = hasPage ? [] : [schema];
  if (slug === hub) extra.push({ '@context':'https://schema.org','@type':'FAQPage',inLanguage:lang,url,
    mainEntity:[[c.question,c.answer],[c.green,c.confirm]].map(([name,text]) => ({
      '@type':'Question', name, acceptedAnswer:{'@type':'Answer',text}
    })) });
  page = page.replace('</head>', extra.map(data => '<script type="application/ld+json">' + json(data) + '</script>').join('') + '</head>');
  if (!page.includes('<h1>' + escape(heading) + '</h1>') || !page.includes('id="standard-profiles"') ||
      !page.includes('rel="canonical" href="' + url + '"')) throw Error('Unexpected standards template for ' + url);
  return page;
}

export function publishStandardProfiles(directory) {
  const read = path => readFileSync(join(directory,path),'utf8');
  const languageScript = read('standards.html').match(/<script src="\/assets\/js\/article-language\.[a-f0-9]+\.js" defer><\/script>/)?.[0];
  if (!languageScript) throw Error('Expected language navigation for the published guides');
  const sitemap = read('sitemap.xml');
  let pages = 0;
  for (const lang of languages) {
    const prefix = lang === 'en' ? '' : '/' + lang;
    for (const slug of ['standards',...Object.keys(topics)]) {
      const route = prefix + '/' + slug;
      if (!sitemap.includes('<loc>' + origin + route + '</loc>')) throw Error('Missing standard in sitemap ' + route);
      for (const suffix of ['.html','/index.html']) {
        const path = route + suffix;
        const html = publishPage(read(path),slug,lang,prefix,languageScript);
        if (!html.includes('/welding-standards#standard-profiles') && slug !== hub) throw Error('Missing profiles link ' + path);
        writeFileSync(join(directory,path),html);
      }
      pages++;
    }
  }
  console.log('Standards guidance published on ' + pages + ' canonical pages with matching directory indexes.');
}
