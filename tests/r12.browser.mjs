import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const origin = 'https://weldinspectpro.com';
const dist = 'dist';
const read = f => readFileSync(join(dist, f), 'utf8');
const file = path => path.endsWith('/') ? path + 'index.html' : path + '.html';
const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
const titles = new Set(), descriptions = new Set(), pages = [];
let fallbackCount = 0;
for (const path of urls) {
  const html = read(file(path));
  assert.equal(html.match(/<link[^>]+rel="canonical"[^>]*>/)?.[0].match(/href="([^"]+)"/)?.[1],origin+path,path);
  assert.equal((html.match(/<h1\b/g)||[]).length,1,path);
  assert(!/<meta name="robots"[^>]+noindex/.test(html),path);
  for (const [collection,value] of [[titles,html.match(/<title>([^<]+)<\/title>/)?.[1]], [descriptions,html.match(/<meta name="description" content="([^"]+)"/)?.[1]]]) {
    assert(value && !collection.has(value), 'Duplicate or missing head tag ' + path + ' ' + value);
    collection.add(value);
  }
  for (const match of html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)) {
    const data = JSON.parse(match[1]);
    for (const item of [].concat(data['@graph']||data)) {
      if (item['@type']==='Article' && typeof item.mainEntityOfPage==='string') assert.equal(item.mainEntityOfPage,origin+path);
    }
  }
  for (const match of html.matchAll(/<a class="btn-lang" href="([^"]+)" hreflang="(..)"/g)) {
    assert.notEqual(match[1],path);
    assert(html.includes('hreflang="'+match[2]+'" href="'+origin+match[1]+'"'),path);
    fallbackCount++;
  }
  for (const match of html.matchAll(/<a data-wip-locale-link (?:download )?href="([^"]+)"/g)) {
    const target = new URL(match[1],origin+path);
    if(target.origin!==origin) continue;
    if(target.pathname.endsWith('.csv')) {
      const rows = read(target.pathname).trim().split('\r\n');
      assert(rows.length>=4);
    } else {
      assert(urls.includes(target.pathname),path+' -> '+target.pathname);
      if(target.hash) assert(read(file(target.pathname)).includes('id="'+target.hash.slice(1)+'"'),path+' -> '+target.hash);
    }
  }
  if (/\/(blog\/wpq-wat-is-dat|weld-inspection-tools|weld-inspection-software|lasinspectie-software|standards|inspections|en-1090-1|wps-wpq-documentation-software|wps-wpq-documentatie|blog\/verschil-tussen-wps-en-wpq|resources\/wps-vs-wpq-explained|blog\/inspectiefotos-koppelen-aan-lasrecords|resources\/linking-inspection-photos-to-weld-records|(?:weld-log-checklist|lasregister-checklist|nahtliste-checkliste)(?:-compare|-vergelijken|-vergleich)?\/)$/.test(path)) pages.push(path);
}
assert.equal(pages.length,33);
console.log({sitemap:urls.length, titles:titles.size, descriptions:descriptions.size, fallbackCount, changed:pages.length});
const browser = await chromium.launch();
const context = await browser.newContext({serviceWorkers:'block'});
const live = process.env.R12_LIVE === '1';
const failures = [], errors = [];
try {
  await context.route('**/*',r=>{
    const url = new URL(r.request().url());
    if(url.origin!==origin || r.request().method()!=='GET' || url.pathname.startsWith('/api/')) return r.abort();
    if(live) return r.continue();
    let path = url.pathname;
    if (urls.includes(path)) path = file(path);
    const local = join(dist,path);
    if(!existsSync(local)) return r.fulfill({status:404, body:'Not found'});
    return r.fulfill({path:local});
  });
  const tab = await context.newPage();
  tab.on('pageerror',err=>errors.push(err.message));
  for (const width of [375,1366]) {
    await tab.setViewportSize({width,height:820});
    for (const path of pages) {
      try {
        const response = await tab.goto(origin+path,{waitUntil:'domcontentloaded',timeout:15000});
        assert.equal(response.status(),200);
        const info = await tab.evaluate(()=>[document.title,document.querySelector('h1')?.textContent,document.documentElement.scrollWidth,innerWidth,document.querySelector('link[rel="canonical"]').href]);
        assert.equal(info[4],origin+path);
        assert(info[2]<=info[3]+1, JSON.stringify(info));
        if (path.includes('wpq-wat-is-dat')) assert(await tab.locator('#wpq-example').isVisible());
        if (path.includes('standards')) assert(await tab.locator('#fpc-example').isVisible());
        if (await tab.locator('#weld-comparison').count()) {
          await tab.locator('#cost0 input').first().fill('10');
          await tab.locator('#cost0 input').last().fill('35');
          assert.match(await tab.locator('#cost0 output').innerText(),/155/);
        }
      } catch(e) {failures.push([width,path,e.message.slice(0,200)]);}
    }
  }
  for (const path of ['/en/blog/wpq-wat-is-dat','/de/standards','/de/weld-inspection-tools','/de/weld-inspection-software']) {
    await tab.goto(origin+path,{waitUntil:'domcontentloaded'});
    const target = await tab.locator('link[hreflang="nl"]').getAttribute('href');
    await tab.locator('[data-wip-language]').first().selectOption('nl');
    await tab.waitForURL(target,{timeout:5000});
    await tab.waitForLoadState('domcontentloaded');
    await tab.waitForTimeout(100);
    assert.equal(await tab.locator('html').getAttribute('lang'),'nl',path);
    assert.equal(await tab.locator('h1').innerText(),read(file(new URL(target).pathname)).match(/<h1>([^<]+)<\/h1>/)[1],path);
  }
  console.log({live, layouts:pages.length*2, languageChanges:4, errors, failures});
  assert.deepEqual(failures,[]);
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
