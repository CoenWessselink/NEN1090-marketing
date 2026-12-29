// Run after the release build. All requests are served from dist or denied.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, join, sep } from 'node:path';
import { chromium } from '@playwright/test';
import { topics } from '../scripts/standard-topics.mjs';

const origin='https://weldinspectpro.com', root=resolve('dist');
const read=path=>readFileSync(join(root,path),'utf8');
const sitemap=read('sitemap.xml');
const seen=new Set(), descriptions=new Set();
for (const lang of ['nl','en','de']) for (const slug of ['standards',...Object.keys(topics)]) {
  const prefix=lang==='en'?'':'/'+lang;
  const path=prefix+'/'+slug;
  const [title,description]=topics[slug]?.[lang] || [];
  const page=read(path+'.html');
  assert(sitemap.includes('<loc>'+origin+path+'</loc>'));
  for(const suffix of ['.html','/index.html']) {
    const html=read(path+suffix);
    assert(html.includes('rel="canonical" href="'+origin+path+'"'));
    assert.equal(html.match(/<h1\b/g)?.length,1);
    assert(html.includes('article-language.'));
    assert(!html.includes('undefined'));
    if(!title) {
      assert(html.includes('/welding-standards#standard-profiles'));
      assert(html.includes('id="fpc-example"'));
      continue;
    }
    assert(html.includes('<h1>'+title+'</h1>'));
    assert(html.includes('<title>'+title+' | WeldInspect Pro</title>'));
    assert(html.includes('name="description" content="'+description+'"'));
    const schema=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .flatMap(hit=>[].concat(JSON.parse(hit[1])));
    assert(schema.some(entity=>entity.url===origin+path && entity.inLanguage===lang && entity.description===description && entity.name===title));
    const guide=html.match(/<section id="standard-profiles"[^>]*>[\s\S]*?<\/section>/)?.[0];
    assert(guide);
    for(const [,target] of guide.matchAll(/href="(\/[^"#]+)(?:#[^"]+)?"/g)) {
      assert(target.startsWith(prefix+'/'));
      assert(sitemap.includes('<loc>'+origin+target+'</loc>'));
    }
    if(slug==='welding-standards') {
      for (const key of ['EXC1','EXC2','EXC3','EXC4','AWS D1.1','AWS D1.2','AWS D1.6','ASME IX','API 1104','ISO 3834','ISO 5817']) assert(guide.includes(key));
      const faq=schema.find(entity=>entity['@type']==='FAQPage');
      for(const row of faq.mainEntity) assert(guide.includes(row.name) && guide.includes(row.acceptedAnswer.text));
    }
  }
  if(title) {
    assert(!seen.has(title) && !descriptions.has(description));
    seen.add(title); descriptions.add(description);
  }
}
console.log('PASS 54 canonical URLs, both HTML forms, unique titles, descriptions, internal links, structured data and visible FAQ');
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined});
const errors=[];
try {
  for (const width of [320,390,1440]) {
    const page=await browser.newPage({viewport:{width,height:890},isMobile:width<500,hasTouch:width<500,serviceWorkers:'block'});
    page.setDefaultTimeout(6000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin || route.request().method()!=='GET')return route.abort();
      const f=[url.pathname,url.pathname+'.html',url.pathname+'/index.html'].map(p=>join(root,p)).find(p=>p.startsWith(root+sep)&&existsSync(p)&&statSync(p).isFile());
      return f?route.fulfill({path:f}):route.fulfill({status:404,body:'Missing'});
    });
    const check=async(lang,slug)=>{
      const [heading]=topics[slug][lang];
      await page.locator('#standard-profiles').waitFor();
      assert.equal(await page.locator('h1').innerText(),heading);
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      assert.equal(await page.title(),heading+' | WeldInspect Pro');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),page.url()+' at '+width);
    };
    await page.goto(origin+'/nl/welding-standards');
    await check('nl','welding-standards');
    for (const lang of ['de','en','nl']) {
      if(!await page.locator('[data-wip-language]:visible').count())await page.locator('.menu-button:visible').click();
      await page.locator('[data-wip-language]:visible').first().selectOption(lang);
      await page.waitForURL(origin+(lang==='en'?'':'/'+lang)+'/welding-standards');
      await check(lang,'welding-standards');
      const path=await page.locator('#standard-profiles a[href*="app.weldinspectpro.com/demo/"]').getAttribute('href');
      assert.equal(new URL(path).searchParams.get('lang'),lang);
    }
    for (const lang of ['nl','en','de']) for (const slug of ['en-1090-3','iso-5817','iso-17637']) {
      await page.goto(origin+(lang==='en'?'':'/'+lang)+'/'+slug);
      await check(lang,slug);
    }
    await page.close();
    console.log('PASS',width,'px · NL/EN/DE navigation, demo links and standards layout');
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
