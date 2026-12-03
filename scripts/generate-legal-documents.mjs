import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { currentCookieLanguageIntro, currentCookieLanguageNotice } from './current-cookie-language-notice.mjs';

const root = resolve(import.meta.dirname, '..');
const version = '2026-12-03.1';
const effectiveAt = '2026-12-03';
const origin = 'https://weldinspectpro.com';
const archive = `/legal/versions/${version}`;
const publishedArchive = existsSync(join(root, archive, 'manifest.json'));
const documents = [
  { id: 'terms', title: 'Algemene voorwaarden WeldInspectPro', route: '/terms' },
  { id: 'dpa', title: 'Verwerkersovereenkomst WeldInspectPro', route: '/dpa' },
  { id: 'privacy', title: 'Privacyverklaring WeldInspectPro', route: '/privacy' },
  { id: 'cookies', title: 'Cookies en browseropslag WeldInspectPro', route: '/cookies' },
  { id: 'service', title: 'Dienstverlening, ondersteuning en veiligheidsinformatie', route: '/service-availability' },
  { id: 'subprocessors', title: 'Subverwerkers en overige ontvangers', route: '/subprocessors' },
];
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const inline = text => escape(text).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/https:\/\/[^\s<]+[\w/)]/g, url => `<a href="${url}">${url}</a>`);
const slug = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function render(markdown, { skipTitle = false } = {}) {
  let html = '', paragraph = [], items = [];
  const flush = () => {
    if (paragraph.length) { html += `<p>${inline(paragraph.join(' '))}</p>\n`; paragraph = []; }
    if (items.length) { html += `<ul>${items.map(item => `<li>${inline(item)}</li>`).join('')}</ul>\n`; items = []; }
  };
  for (const line of markdown.trim().split('\n')) {
    if (!line.trim()) { flush(); continue; }
    if (line.startsWith('# ')) { flush(); if (!skipTitle) html += `<h1>${inline(line.slice(2))}</h1>\n`; continue; }
    if (line.startsWith('## ')) { flush(); html += `<h2 id="${slug(line.slice(3))}">${inline(line.slice(3))}</h2>\n`; continue; }
    if (line.startsWith('- ')) { if (paragraph.length) flush(); items.push(line.slice(2)); continue; }
    if (items.length) flush();
    paragraph.push(line);
  }
  flush();
  return html;
}
const description = title => `${title}. De Nederlandse tekst, versie ${version}, van CWS Projectmanagement & Engineering voor WeldInspectPro.`;
const languageNotice = '<aside class="legal-language" lang="en"><strong>Contract language: Dutch.</strong> The complete Dutch legal text is provided below. These documents apply to business customers. Please read and save the Dutch text before ordering; contact info@weldinspectpro.com if you need an explanation in English.</aside>';
const navigation = `<nav class="legal-navigation" aria-label="Juridische documenten">${documents.map(doc => `<a href="${doc.route}">${escape(doc.title.replace(' WeldInspectPro', ''))}</a>`).join('')}<a href="/legal">Bedrijfsgegevens</a><a href="/legal/versions/">Versiearchief</a></nav>`;
const archiveNavigation = `<nav class="legal-navigation" aria-label="Documenten van deze versie">${documents.map(doc => `<a href="${origin}${archive}/${doc.id}.html">${escape(doc.title.replace(' WeldInspectPro', ''))}</a>`).join('')}<a href="${origin}/legal/versions/">Versiearchief</a></nav>`;
const archiveStyle = `:root{color-scheme:light}*{box-sizing:border-box}body{max-width:54rem;margin:0 auto;padding:2rem 1.25rem;color:#17283b;background:#fff;font:1rem/1.65 system-ui,-apple-system,Segoe UI,sans-serif}a{color:#145ea8;overflow-wrap:anywhere}h1{font-size:2rem;line-height:1.2}h2{font-size:1.25rem;line-height:1.4;margin-top:2rem;break-after:avoid}p,li{orphans:3;widows:3}li+li{margin-top:.6rem}code{font-size:.92em;overflow-wrap:anywhere}.legal-language,.legal-downloads{padding:1rem;border:1px solid #d5dfe8;background:#f4f7fa;margin:1rem 0}.legal-downloads a{display:inline-block;margin:.25rem .75rem .25rem 0}.legal-meta{color:#536677}.legal-navigation{display:flex;flex-wrap:wrap;gap:.6rem 1rem;margin:1.5rem 0}.document-break{border-top:2px solid #17283b;margin-top:3rem;padding-top:1rem}@media print{body{max-width:none;padding:0;font:10pt/1.5 Arial,sans-serif}a{color:inherit;text-decoration:none}.legal-language,.legal-downloads,.legal-navigation{display:none}.document-break{break-before:page;border:0}h1{font-size:20pt}h2{font-size:13pt}@page{margin:18mm}}`;
const digest = value => createHash('sha256').update(value, 'utf8').digest('hex');
function save(path, text) {
  const absolute = join(root, path);
  const archivePath = path.replace(/^\//, '');
  if (archivePath.startsWith('legal/versions/')) {
    if (existsSync(absolute)) {
      if (readFileSync(absolute, 'utf8') !== text) throw new Error(`Published legal file is immutable: ${path}. Create a new document version.`);
      return;
    }
    if (publishedArchive && archivePath.startsWith(archive.slice(1) + '/')) throw new Error(`Cannot add a file to published legal version ${version}: ${path}`);
  }
  mkdirSync(dirname(absolute), { recursive: true }); writeFileSync(absolute, text);
}
function head(title, canonical, { standalone = false, languageChrome = true } = {}) {
  const desc = description(title);
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)} | WeldInspect Pro</title><meta name="description" content="${escape(desc)}"><link rel="canonical" href="${origin}${canonical}"><meta name="robots" content="noindex,follow"><meta property="og:type" content="website"><meta property="og:title" content="${escape(title)} | WeldInspect Pro"><meta property="og:description" content="${escape(desc)}"><meta property="og:url" content="${origin}${canonical}"><meta name="theme-color" content="#ffffff">${standalone ? `<style>${archiveStyle}</style>` : '<link rel="stylesheet" href="/assets/css/site.css?v=20261203-legal"><link rel="stylesheet" href="/assets/css/legal.css?v=20261203-legal">' + (languageChrome ? '<link rel="stylesheet" href="/assets/css/language.css?v=20261203">' : '')}`;
}
const shellSource = readFileSync(join(root, 'nl/index.html'), 'utf8');
const header = shellSource.match(/<header\b[\s\S]*?<\/header>/)?.[0];
const footer = shellSource.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
if (!header || !footer) throw new Error('Existing Dutch website shell missing');
// Published indexes retain the shell captured with that version. Changing the
// current site's navigation must never regenerate a historical legal document.
const archivedIndex = join(root, archive, 'index.html');
const archivedShell = existsSync(archivedIndex) ? readFileSync(archivedIndex, 'utf8') : shellSource;
const archiveHeader = archivedShell.match(/<header\b[\s\S]*?<\/header>/)?.[0];
const archiveFooter = archivedShell.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
if (!archiveHeader || !archiveFooter) throw new Error('Published legal index shell missing');
const downloads = id => `<div class="legal-downloads"><strong>Bewaar deze afspraken</strong><p><a href="${archive}/${id}.txt" download>Download deze tekst (TXT)</a><a href="${archive}/${id}.html">Vaste versie openen en afdrukken</a><a href="${archive}/weldinspectpro-contract-${version}.txt" download>Download voorwaarden, DPA en bijlagen (TXT)</a><a href="${archive}/weldinspectpro-contract-${version}.html">Volledige contractset afdrukken</a></p></div>`;
function currentPage(title, canonical, content, id = 'terms', extra = '', { languageChrome = true } = {}) {
  const scripts = languageChrome ? '<script src="/assets/i18n/catalog.js?v=20261203"></script><script src="/assets/js/language.js?v=20261203"></script>' : '';
  return `<!doctype html>\n<html lang="nl"><head>${head(title, canonical, { languageChrome })}</head><body><a class="skip-link" href="#main-content">Naar inhoud</a>${languageChrome ? header : archiveHeader}<main id="main-content" tabindex="-1"${languageChrome ? ' lang="nl" data-no-translate' : ''}><section class="legal-hero"><div class="container legal-doc"><p class="eyebrow">WeldInspectPro · juridische informatie</p><h1>${escape(title)}</h1><p class="legal-meta">Versie ${version} · 3 december 2026 · Nederlands</p></div></section><section class="section"><article class="container legal-doc">${languageNotice}${extra}${downloads(id)}${navigation}${content}</article></section></main>${languageChrome ? footer : archiveFooter}${scripts}<script src="/assets/js/site.js?v=20261203-legal"></script></body></html>\n`;
}
const manifestDocuments = [];
for (const doc of documents) {
  doc.markdown = readFileSync(join(root, `docs/legal/${version}/${doc.id}.md`), 'utf8').trimEnd() + '\n';
  doc.body = render(doc.markdown, { skipTitle: true });
  const url = `${archive}/${doc.id}.html`, downloadUrl = `${archive}/${doc.id}.txt`;
  const standalone = `<!doctype html>\n<html lang="nl"><head>${head(doc.title, url, { standalone: true })}</head><body><main><p class="legal-meta">WeldInspectPro · vaste documentversie</p>${render(doc.markdown)}${languageNotice}${downloads(doc.id).replaceAll('href="/', `href="${origin}/`)}${archiveNavigation}</main></body></html>\n`;
  save(url, standalone);
  save(downloadUrl, doc.markdown);
  manifestDocuments.push({ id: doc.id, title: doc.title, url: origin + url, sha256: digest(standalone), download_url: origin + downloadUrl, download_sha256: digest(doc.markdown) });
  const preferences = doc.id === 'cookies' ? '<section class="legal-preferences" data-legal-ui data-privacy-controls aria-labelledby="privacy-choice-title"><h2 id="privacy-choice-title">Uw privacykeuze wijzigen</h2><p data-privacy-state role="status">Optionele analyse staat uit totdat u toestemt.</p><div class="legal-choice-actions"><button class="btn btn-outline" type="button" data-privacy-choice="reject">Optionele analyse weigeren</button><button class="btn btn-outline" type="button" data-privacy-choice="accept">Optionele analyse toestaan</button></div><noscript><p>JavaScript is uitgeschakeld. De website verstuurt dan geen optionele analyse. U kunt bestaande keuzes ook wissen via de sitegegevens in uw browser.</p></noscript></section>' : '';
  const currentExtra = doc.id === 'cookies' ? currentCookieLanguageIntro + preferences + currentCookieLanguageNotice : preferences;
  const page = currentPage(doc.title, doc.route, doc.body, doc.id, currentExtra);
  save(doc.route + '.html', page); save(doc.route + '/index.html', page);
  if (doc.id === 'privacy') { save('nl/privacy.html', page); save('nl/privacy/index.html', page); }
  if (doc.id === 'terms') { save('nl/algemene-voorwaarden.html', page); save('nl/algemene-voorwaarden/index.html', page); }
}
const contractIds = ['terms', 'dpa', 'service', 'subprocessors'];
const contractText = `# WeldInspectPro — voorwaarden, verwerkersovereenkomst en bijlagen\n\nVersie ${version} · ${effectiveAt} · Nederlands\n\nAanbieder: CWS Projectmanagement & Engineering, Veldovenweg 17, 7621 GR Borne, Nederland. KvK 98090097. Btw NL004439803B26. info@weldinspectpro.com.\n\n` + contractIds.map(id => documents.find(doc => doc.id === id).markdown).join('\n\n-----\n\n');
const contractUrl = `${archive}/weldinspectpro-contract-${version}.html`, contractDownload = `${archive}/weldinspectpro-contract-${version}.txt`;
const contractHtml = `<!doctype html>\n<html lang="nl"><head>${head('Voorwaarden, verwerkersovereenkomst en bijlagen', contractUrl, { standalone: true })}</head><body><main><h1>WeldInspectPro — contractset</h1><p>Versie ${version} · ${effectiveAt} · Nederlands</p>${languageNotice}${downloads('terms').replaceAll('href="/', `href="${origin}/`)}${contractIds.map(id => `<section class="document-break">${render(documents.find(doc => doc.id === id).markdown).replace('<h1>', '<h2>').replace('</h1>', '</h2>')}</section>`).join('')}</main></body></html>\n`;
save(contractUrl, contractHtml); save(contractDownload, contractText);
const manifest = { schema_version: 1, version, effective_at: effectiveAt, language: 'nl', documents: manifestDocuments, contract_bundle: { title: 'Voorwaarden, verwerkersovereenkomst en bijlagen', url: origin + contractUrl, sha256: digest(contractHtml), download_url: origin + contractDownload, download_sha256: digest(contractText) } };
const manifestText = JSON.stringify(manifest, null, 2) + '\n';
save(`${archive}/manifest.json`, manifestText);
save(`${archive}/manifest.sha256`, `${digest(manifestText)}  manifest.json\n`);

const index = `<p>Hier bewaart u de volledige documenten die bij een bestelling horen. De versiegebonden documenten veranderen niet nadat zij als geldende set zijn gepubliceerd. De bij een bestelling vastgelegde versie bepaalt welke afspraken zijn aangeboden.</p><ul>${documents.map(doc => `<li><a href="${archive}/${doc.id}.html">${escape(doc.title)} · ${version}</a> — <a href="${archive}/${doc.id}.txt" download>TXT downloaden</a></li>`).join('')}</ul><p><a href="${archive}/manifest.json">Documentmanifest met inhoudscontroles</a></p>`;
save('legal/versions/index.html', currentPage('Versiearchief juridische documenten', '/legal/versions/', index, 'terms', '', { languageChrome: false }));
save(`${archive}/index.html`, currentPage(`Juridische documenten ${version}`, `${archive}/`, index, 'terms', '', { languageChrome: false }));
const company = `<h2>Aanbieder en contact</h2><p><strong>CWS Projectmanagement &amp; Engineering</strong><br>Veldovenweg 17<br>7621 GR Borne<br>Nederland</p><p>Kamer van Koophandel: 98090097<br>Btw-identificatienummer: NL004439803B26<br>E-mail: <a href="mailto:info@weldinspectpro.com">info@weldinspectpro.com</a></p><h2>Zakelijke softwaredienst</h2><p>WeldInspectPro ondersteunt project-, inspectie- en bewijsregistratie voor zakelijke klanten. De software verleent geen certificering en vervangt geen constructeur of bevoegde inspecteur. De precieze afspraken, privacyrollen en ondersteuning staan in de onderstaande documenten.</p>${index}<h2>Opzeggen, klachten en gegevensverzoeken</h2><p>Mail uw verzoek met uw bedrijfsnaam en bekende accountadres naar info@weldinspectpro.com. Stuur geen wachtwoorden, volledige dossiers of andere onnodige gevoelige gegevens. Voor opzegging is tijdige aantoonbare ontvangst vóór de volgende verlenging bepalend. De voorwaarden beschrijven looptijd, terugbetaling en export.</p>`;
for (const file of ['legal.html', 'legal/index.html']) save(file, currentPage('Bedrijfsgegevens en juridische informatie', '/legal', company));
function sections(markdown, numbers) { return markdown.split(/(?=^## )/m).filter(part => numbers.some(number => part.startsWith(`## ${number}. `))).join('\n'); }
for (const policy of [{ route: '/billing-refund-policy', title: 'Betaling, verlenging, opzegging en terugbetaling', numbers: [6, 7, 8, 9] }, { route: '/acceptable-use', title: 'Toegestaan gebruik en inspectieverantwoordelijkheid', numbers: [3, 4, 5, 12, 14] }]) {
  const body = `<p>Deze pagina toont de relevante onderdelen van de <a href="${archive}/terms.html">volledige algemene voorwaarden ${version}</a>. De volledige tekst en verwerkersovereenkomst zijn hierboven samen te downloaden.</p>` + render(sections(documents[0].markdown, policy.numbers));
  const page = currentPage(policy.title, policy.route, body);
  save(policy.route + '.html', page); save(policy.route + '/index.html', page);
}
console.log(`Generated legal set ${version}: ${documents.length} documents, bundle and manifest ${digest(manifestText)}.`);
