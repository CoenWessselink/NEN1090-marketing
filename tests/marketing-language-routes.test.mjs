import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {attributes,canonicalOf,collectPages,isNoindex,languageOf,linkTags,localRouteFile,metaTags} from '../scripts/seo-utils.mjs';

// Read-only route contracts. The generator is never executed at module level,
// and no public server, identity provider, payment or email is contacted.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const origin='https://weldinspectpro.com';
const supported=['nl','de','en'];
const clean=value=>new URL(value,origin).pathname.replace(/\/index\.html$|\.html$/,'').replace(/\/$/,'')||'/';
const routeMap=JSON.parse(readFileSync(path.join(root,'scripts/i18n/route-map.json'),'utf8'));
const records=JSON.parse(readFileSync(path.join(root,'scripts/i18n/pages.json'),'utf8'));
const redirects=readFileSync(path.join(root,'_redirects'),'utf8').split(/\r?\n/).map(line=>line.trim().split(/\s+/)).filter(parts=>parts[0]&&!parts[0].startsWith('#'));
const redirectMap=new Map(redirects.map(([source,target,status])=>[source,{target,status:status||'302'}]));
const {files}=collectPages(root);
function finalRoute(raw){
  const seen=new Set();let target=new URL(raw,origin);
  while(target.origin===origin&&redirectMap.has(target.pathname)){
    assert.ok(!seen.has(target.pathname),`Redirect cycle: ${[...seen,target.pathname].join(' -> ')}`);
    seen.add(target.pathname);target=new URL(redirectMap.get(target.pathname).target,origin);
  }
  return target;
}
function readRoute(raw){
  const url=finalRoute(raw);
  assert.equal(url.origin,origin,`Owned navigation must stay on the marketing origin: ${raw}`);
  const file=localRouteFile(url.pathname,root);
  assert.ok(file,`Missing physical page for ${raw} -> ${url.pathname}`);
  return {file,html:readFileSync(path.join(root,file),'utf8'),url};
}

test('all explicit redirect chains terminate at real owned routes',()=>{
  assert.equal(redirectMap.size,redirects.length,'Duplicate redirect source rules');
  for(const [source,target,status]of redirects){
    if(source.includes('*')||source.includes(':'))continue;
    assert.notEqual(source,target,`Self redirect: ${source}`);
    assert.match(status||'302',/^30[1278]$/,`Unexpected redirect status on ${source}`);
    readRoute(source);
  }
});

test('the language route map and the browser bundle are identical',()=>{
  const sandbox={window:{}};vm.runInNewContext(readFileSync(path.join(root,'assets/i18n/catalog.js'),'utf8'),sandbox);
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.window.WIP_LANGUAGE_ROUTES)),routeMap);
});

test('guide indexes and all translated links use the final directory URLs',()=>{
  for(const lang of supported){
    const target=`/${lang}/gidsen/`;
    for(const source of supported)assert.equal(routeMap[`/${source}/gidsen`][lang],target);
    const {html}=readRoute(target);
    assert.equal(canonicalOf(html),origin+target);
    assert.equal(metaTags(html).find(tag=>tag.property==='og:url')?.content,origin+target);
    assert.equal(isNoindex(html),true);
    for(const suffix of ['.html','/index.html']){
      const file=`${lang}/laskwaliteit-borging${suffix}`;
      const page=readFileSync(path.join(root,file),'utf8');
      assert.ok(page.includes(`href="${target}"`),`${file}: expected direct guide link to ${target}`);
      assert.ok(!page.includes(`href="${clean(target)}"`),`${file}: guide link would trigger a 308`);
    }
  }
});

test('each mapped language has a physical page, matching source language and canonical URL',()=>{
  const seen=new Set();
  for(const [source,group]of Object.entries(routeMap)){
    for(const language of supported){
      const target=group[language];
      assert.equal(typeof target,'string',`${source}: missing ${language} destination`);
      assert.ok(target.startsWith('/')&&!target.startsWith('//'),`${source}: destination must be an owned path`);
      const key=language+target;if(seen.has(key))continue;seen.add(key);
      const route=readRoute(target);
      assert.equal(route.url.pathname,new URL(target,origin).pathname,`${target}: canonical variants should be final routes`);
      assert.equal(languageOf(route.html).slice(0,2),language,`${target}: source HTML has the wrong language`);
      assert.equal(canonicalOf(route.html),origin+target,`${target}: canonical does not match the generated language route`);
      assert.doesNotMatch(route.html,/<meta\b[^>]*http-equiv=["']refresh/i,`${target}: a translated variant cannot be a redirect stub`);
    }
  }
});

test('the source inventory has no stale source-language declarations',()=>{
  for(const record of records){
    const html=readFileSync(path.join(root,record.file),'utf8');
    assert.equal(languageOf(html).slice(0,2),record.lang.slice(0,2),`${record.file}: source language drifted from pages.json`);
    const prefix=new URL(record.canonical).pathname.match(/^\/(nl|de|en)(?:\/|$)/)?.[1];
    if(prefix)assert.equal(languageOf(html).slice(0,2),prefix,`${record.file}: source language differs from its explicit URL prefix`);
  }
});

test('English pricing is a real English route and NL/DE pricing remain separate',()=>{
  for(const [language,route]of [['en','/pricing'],['nl','/nl/prijzen'],['de','/de/pricing']]){
    const page=readRoute(route);
    assert.equal(page.url.pathname,route,`${route} must not silently redirect to a different language`);
    assert.equal(languageOf(page.html),language);
    assert.equal(canonicalOf(page.html),origin+route);
    assert.equal(isNoindex(page.html),false);
  }
});

test('mapped indexable variants declare reciprocal languages pointing to actual final pages',()=>{
  const done=new Set();
  for(const group of Object.values(routeMap)){
    const key=JSON.stringify(group);if(done.has(key))continue;done.add(key);
    const available=Object.entries(group).map(([language,target])=>({language,target,...readRoute(target)})).filter(page=>!isNoindex(page.html));
    if(available.length<2)continue;
    for(const page of available){
      const links=linkTags(page.html).filter(link=>link.rel==='alternate'&&link.hreflang);
      for(const other of available)assert.ok(links.some(link=>link.hreflang===other.language&&link.href===origin+other.target),`${page.target}: missing reciprocal ${other.language} alternate ${other.target}`);
      const defaultLink=links.find(link=>link.hreflang==='x-default');
      assert.ok(defaultLink&&available.some(other=>origin+other.target===defaultLink.href),`${page.target}: x-default must select a real variant`);
    }
  }
});

test('every published cross-language hreflang link resolves to a reciprocal indexable language page',()=>{
  for(const record of files){
    if(isNoindex(record.html))continue;
    for(const alternate of linkTags(record.html).filter(link=>link.rel==='alternate'&&link.hreflang&&link.hreflang!=='x-default'&&link.href!==record.canonical)){
      const target=readRoute(alternate.href);
      assert.equal(target.url.href,alternate.href,`${record.file}: hreflang points to a redirect`);
      assert.equal(languageOf(target.html),alternate.hreflang,`${record.file}: alternate language mismatch`);
      assert.equal(isNoindex(target.html),false,`${record.file}: alternate is not indexable`);
      assert.ok(linkTags(target.html).some(link=>link.rel==='alternate'&&link.hreflang===record.lang&&link.href===record.canonical),`${record.file}: missing return alternate from ${alternate.href}`);
    }
  }
});

test('historic nonlegal redirect keys reuse their final language group rather than cloned stubs',()=>{
  const protectedAliases=new Set(['/nl/algemene-voorwaarden']);
  for(const record of records){
    const source=clean(record.canonical);
    if(!redirectMap.has(source)||protectedAliases.has(source))continue;
    const target=clean(finalRoute(source).href);
    if(!routeMap[source])continue;
    assert.deepEqual(routeMap[source],routeMap[target],`${source}: alias should reuse the real ${target} language group`);
    assert.ok(!Object.values(routeMap[source]).includes(source),`${source}: the redirect stub must not become a canonical language variant`);
  }
});

test('all language checkout returns have a complete noindex checkout form',()=>{
  for(const target of ['/checkout','/nl/checkout','/de/checkout','/en/checkout']){
    const route=readRoute(target);
    assert.match(route.html,/\bdata-checkout-form(?:\s|=|>)/,`${target}: missing checkout form`);
    assert.match(route.html,/\bname=["']accepted_terms["']/);
    assert.match(route.html,/\bname=["']accepted_direct_debit["']/);
    assert.equal(isNoindex(route.html),true,`${target}: payment pages must remain outside search`);
  }
});

function runLegacyReturn(url){
  const location=new URL(url,origin),destinations=[];location.replace=value=>destinations.push(value);
  const sandbox={location,URL,URLSearchParams,document:{cookie:'',documentElement:{lang:'nl'}},localStorage:{getItem:()=>null}};
  sandbox.window=sandbox;
  vm.runInNewContext(readFileSync(path.join(root,'assets/js/checkout-legacy-return.js'),'utf8'),sandbox);
  return destinations;
}
test('legacy payment markers preserve supported language and never carry a paid claim forward',()=>{
  const id='c3b625bd-9bea-4e29-aa58-36c87e7f2812';
  for(const language of supported){
    const [redirect,...extra]=runLegacyReturn(`/nl/betaling-gelukt?lang=${language}&payment_id=${id}&status=paid&success=true&next=https://outside.invalid`);
    assert.ok(redirect);assert.deepEqual(extra,[]);
    const target=new URL(redirect,origin);
    assert.equal(target.origin,origin);assert.equal(target.pathname,`/${language}/checkout/`);
    assert.equal(target.searchParams.get('payment_id'),id);assert.equal(target.searchParams.get('lang'),language);
    assert.deepEqual([...target.searchParams.keys()].sort(),['lang','payment_id']);
    readRoute(target.href);
  }
  assert.deepEqual(runLegacyReturn('/nl/betaling-gelukt?success=true&status=paid'),[]);
  assert.deepEqual(runLegacyReturn('/nl/betaling-gelukt?payment_id=not-a-valid-id&success=true'),[]);
});
test('an unsupported legacy-return query language falls back to the supported URL prefix',()=>{
  const id='c3b625bd-9bea-4e29-aa58-36c87e7f2812';
  for(const language of supported){
    const [target]=runLegacyReturn(`/${language}/betaling-gelukt?lang=fr&payment_id=${id}`);
    const result=new URL(target,origin);
    assert.equal(result.pathname,`/${language}/checkout/`);
    assert.equal(result.searchParams.get('lang'),language);
  }
});

test('generated variants preserve outbound URLs from their original source',()=>{
  const originalRoutes=new Set(records.map(record=>clean(record.canonical)));
  function outbound(html){
    return new Set([...html.matchAll(/<a\b[^>]*>/gi)].map(match=>attributes(match[0]).href).filter(href=>{
      if(!href)return false;
      try{const url=new URL(href,origin);return ['http:','https:'].includes(url.protocol)&&!['weldinspectpro.com','www.weldinspectpro.com'].includes(url.hostname);}catch{return false;}
    }).map(href=>{
      const target=new URL(href,origin);
      // The public demo is deliberately linked in the page's language. Its
      // origin, path and all other query values must remain source-identical.
      if(target.origin==='https://app.weldinspectpro.com'&&/^\/demo\/?$/.test(target.pathname)&&supported.includes(target.searchParams.get('lang')))target.searchParams.delete('lang');
      return target.href;
    }));
  }
  for(const record of records){
    const source=clean(record.canonical),group=routeMap[source];
    if(!group||!Object.values(group).some(target=>clean(target)===source))continue;
    // Paired groups are generated from the English source; unpaired Dutch
    // pages create new /en and /de variants from their Dutch source.
    if(record.lang.slice(0,2)!=='en'&&originalRoutes.has(clean(group.en)))continue;
    const expected=outbound(readFileSync(path.join(root,record.file),'utf8'));
    for(const target of Object.values(group)){
      // Existing original EN/NL pages can intentionally have different links;
      // generated variants must preserve the source's external destinations.
      if(originalRoutes.has(clean(target)))continue;
      const actual=outbound(readRoute(target).html);
      for(const href of expected)assert.ok(actual.has(href),`${target}: generator changed an outbound link from ${record.file}: ${href}`);
    }
  }
});

function languageApi({host=origin,route='/nl/checkout?lang=de',sourceLang='nl',storedLanguage=null}={}){
  const element=()=>({dataset:{},setAttribute(){},addEventListener(){},append(){},prepend(){}});
  const document={documentElement:{lang:sourceLang},title:'Fixture',cookie:'',body:element(),querySelectorAll:()=>[],querySelector:()=>null,createTreeWalker:()=>({nextNode:()=>null}),createElement:element};
  const sandbox={document,location:new URL(host+route),URL,URLSearchParams,NodeFilter:{SHOW_TEXT:4},localStorage:{getItem:()=>storedLanguage,setItem(){}}, history:{replaceState(){}},addEventListener(){},dispatchEvent(){},CustomEvent:class{},WIP_LANGUAGE_ROUTES:routeMap};
  sandbox.window=sandbox;vm.runInNewContext(readFileSync(path.join(root,'assets/js/language.js'),'utf8'),sandbox);
  return sandbox.WIPLanguage;
}
test('runtime language links preserve outside hosts and keep the app login intent on its own host',()=>{
  const api=languageApi();
  for(const url of ['https://outside.invalid/pricing','//outside.invalid/pricing','https://weldinspectpro.com.outside.invalid/pricing','https://user:password@weldinspectpro.com/pricing','mailto:info@weldinspectpro.com','https://www.mollie.com/checkout/select-method/fixture'])assert.equal(api.url(url),url);
  assert.equal(api.url('/pricing?cycle=yearly&seats=3#choose'),'/de/pricing?cycle=yearly&seats=3&lang=de#choose');
  const login=new URL(api.url('https://app.weldinspectpro.com/login?next=%2Fbilling%3Fbilling_cycle%3Dyearly%26seats%3D3%26lang%3Dnl'));
  assert.equal(login.origin,'https://app.weldinspectpro.com');assert.equal(login.pathname,'/login');assert.equal(login.searchParams.get('lang'),'de');
  const next=new URL(login.searchParams.get('next'),login.origin);
  assert.equal(next.origin,login.origin);assert.equal(next.pathname,'/billing');
  assert.equal(next.searchParams.get('billing_cycle'),'yearly');assert.equal(next.searchParams.get('seats'),'3');assert.equal(next.searchParams.get('lang'),'de');
});


test('interactive demo entries preserve locale and the separate guided enquiry form',()=>{
  for(const [file,language] of [['demo.html','en'],['demo/index.html','en'],['nl/demo.html','nl'],['nl/demo/index.html','nl'],['de/demo/index.html','de']]){
    const html=readFileSync(path.join(root,file),'utf8');
    const demoLink=[...html.matchAll(/<a\b[^>]*>/gi)].map(match=>attributes(match[0])).find(attrs=>Object.hasOwn(attrs,'data-interactive-demo'));
    assert.ok(demoLink,file+': direct demo missing');
    const target=new URL(demoLink.href);
    assert.equal(target.origin,'https://app.weldinspectpro.com');
    assert.equal(target.pathname,'/demo/');
    assert.equal(target.searchParams.get('lang'),language);
    assert.equal((html.match(/data-enterprise-form=/g)||[]).length,1);
    assert.ok(html.includes('data-form-purpose="demo"'));
    assert.ok(html.includes('mailto:info@weldinspectpro.com'));
    assert.ok(html.includes('id="demo-aanvraag"'));
  }
  const api=languageApi();
  for(const language of supported){
    const result=new URL(api.url('https://app.weldinspectpro.com/demo/?lang=en',language));
    assert.equal(result.origin,'https://app.weldinspectpro.com');
    assert.equal(result.pathname,'/demo/');
    assert.equal(result.searchParams.get('lang'),language);
  }
});


test('indexable clean canonical routes have HTML siblings to prevent directory redirects',()=>{
  const {pages}=collectPages(root);
  for(const [url,record] of pages){
    const pathname=new URL(url).pathname;
    if(isNoindex(record.html)||redirectMap.has(pathname)||pathname.endsWith('/'))continue;
    const route=localRouteFile(pathname,root);
    assert.equal(route,pathname.slice(1)+'.html',`${pathname}: canonical would redirect to a directory URL`);
  }
});

test('all indexable language families have native links usable without JavaScript',()=>{
  const {pages}=collectPages(root);
  for(const [url,record] of pages){
    if(isNoindex(record.html)||redirectMap.has(new URL(url).pathname))continue;
    const group=routeMap[clean(url)];if(!group)continue;
    const links=[...record.html.matchAll(/<a\b[^>]*>/gi)].map(match=>attributes(match[0])).filter(link=>Object.hasOwn(link,'data-wip-locale-link'));
    for(const language of supported){
      const target=links.find(link=>link['data-wip-locale-link']===language);
      assert.ok(target,`${url}: missing native ${language} language link`);
      assert.equal(new URL(target.href,origin).href,origin+group[language],`${url}: wrong native ${language} destination`);
      assert.equal(target.hreflang,language);
      assert.equal(target.lang,language);
    }
  }
});


test('canonical language URLs take precedence over a stale saved language',()=>{
  assert.equal(languageApi({route:'/',sourceLang:'en',storedLanguage:'nl'}).get(),'en');
  assert.equal(languageApi({route:'/pricing',sourceLang:'en',storedLanguage:'de'}).get(),'en');
  assert.equal(languageApi({route:'/nl/',sourceLang:'nl',storedLanguage:'de'}).get(),'nl');
  assert.equal(languageApi({route:'/de/',sourceLang:'de',storedLanguage:'nl'}).get(),'de');
  assert.equal(languageApi({route:'/?lang=de',sourceLang:'en',storedLanguage:'nl'}).get(),'de');
});


test('core page metadata stays aligned when switching between every language',()=>{
  const sandbox={window:{}};vm.runInNewContext(readFileSync(path.join(root,'assets/i18n/catalog.js'),'utf8'),sandbox);
  for(const page of JSON.parse(readFileSync(path.join(root,'scripts/seo-metadata.json'),'utf8'))){
    for(const source of supported)for(const target of supported)for(const index of [0,1]){
      assert.equal(sandbox.window.WIP_TEXTS[page[source][index]]?.[target],page[target][index],`${page.route}: ${source} to ${target} metadata ${index}`);
    }
  }
});

test('localized product pages show real demo assets, trial and prices in each language',()=>{
  const texts = JSON.parse(readFileSync(path.join(root,'scripts/i18n/home.json'),'utf8'));
  for (const language of supported) {
    const route = language === 'en' ? '/' : '/'+language+'/';
    const {html} = readRoute(route);
    const hero = html.match(/<section class="home-hero">([\s\S]*?)<\/section>/)[1];
    const workflow = html.match(/<div class="container workflow-links">([\s\S]*?)<section/)[1];
    for (const entry of texts) assert.ok((hero+workflow).includes(entry[language]),entry[language]);
    const links = [...(hero+workflow).matchAll(/<a\b[^>]*href="(\/[^"]*)"/g)]
      .map(match=>match[1]).filter(href=>!href.startsWith('/assets/'));
    assert.equal(links.length,5,'trial, prices and three real product links');
    for (const href of links) assert.equal(languageOf(readRoute(href).html),language,href);
    assert.ok(html.includes('CWS Projectmanagement &amp; Engineering'));
    assert.ok(html.includes('mailto:info@weldinspectpro.com'));
    assert.ok(html.includes('name="twitter:image:alt" content="'+texts.at(-1)[language]+'"'));
    const schema = [...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].flatMap(match=>JSON.parse(match[1]));
    const software = schema.find(item=>item['@type']==='SoftwareApplication');
    assert.equal(software.url,origin+route);
    assert.equal(software.publisher['@id'],schema.find(item=>item['@type']==='Organization')['@id']);
    assert.ok(hero.includes('href="'+new URL(software.screenshot).pathname+'"'));
  }
});

test('preview pages keep login, subscription selection and interactive demos on the paired app', () => {
  for(const host of ['https://aaea38d0.nen1090-marketing.pages.dev','https://qa-910-1312.nen1090-marketing.pages.dev']){
    const api=languageApi({host});
    const login=new URL(api.url('https://app.weldinspectpro.com/login?next=%2Fbilling%3Fseats%3D5%26billing_cycle%3Dmonthly'));
    assert.equal(login.hostname,'qa-910-1312.nen-1090-app.pages.dev');
    assert.equal(login.searchParams.get('next'),'/billing?seats=5&billing_cycle=monthly&lang=de');
    assert.equal(api.url(login.href,'en'),login.href.replaceAll('de&lang=de','en&lang=en'));
    const demo=new URL(api.url('https://app.weldinspectpro.com/demo/?lang=nl','en'));
    assert.equal(demo.hostname,login.hostname);assert.equal(demo.pathname,'/demo/');assert.equal(demo.searchParams.get('lang'),'en');
  }
  for(const host of [origin,'https://www.weldinspectpro.com','https://nen1090-marketing.pages.dev']){
    assert.equal(new URL(languageApi({host}).url('https://app.weldinspectpro.com/login')).hostname,'app.weldinspectpro.com');
  }
});

test('priority landing pages have a distinct translated example on both physical routes',()=>{
  const examples=JSON.parse(readFileSync(path.join(root,'scripts/i18n/landing-examples.json'),'utf8'));
  const sandbox={window:{}};
  vm.runInNewContext(readFileSync(path.join(root,'assets/i18n/catalog.js'),'utf8'),sandbox);
  const catalog=sandbox.window.WIP_TEXTS;
  assert.deepEqual(examples.map(item=>item.route).sort(),['/ce-dossier-software','/en-1090-software','/weld-inspection-software']);
  for(const lang of supported){
    const unique=new Set();
    for(const {route,title,body} of examples){
      const target=routeMap[route][lang];
      for(const field of [title,body]){
        for(const other of supported)assert.equal(catalog[field[lang]]?.[other],field[other],target);
      }
      for(const suffix of ['.html','/index.html']){
        const file=target.slice(1)+suffix;
        const html=readFileSync(path.join(root,file),'utf8');
        const lead=html.match(/<p class="lead">([^<]+)<\/p>/)?.[1];
        const intro=html.match(/<div class="search-intro">([\s\S]*?)<\/div>/)?.[1];
        assert.ok(lead&&intro,file);
        assert.ok(!intro.includes(lead),`${file}: introduction repeats the lead`);
        assert.ok(intro.includes(`<h2>${title[lang]}</h2><p>${body[lang]}</p>`),file);
      }
      unique.add(body[lang]);
    }
    assert.equal(unique.size,examples.length);
  }
});
