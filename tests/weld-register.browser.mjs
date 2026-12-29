// Run on a local build with node tests/weld-register.browser.mjs.
// Every request is fulfilled from dist or denied. No real signup, contact or payment.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const origin='https://weldinspectpro.com', dist=path.resolve('dist');
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined});
const problems=[];
const routes=[
  ['nl','/nl/lasregister-checklist/','-vergelijken/','/nl/prijzen','/nl/contact','/nl/trial'],
  ['en','/weld-log-checklist/','-compare/','/pricing','/contact','/trial'],
  ['de','/de/nahtliste-checkliste/','-vergleich/','/de/pricing','/de/contact','/de/trial']
];
const next={nl:'en',en:'de',de:'nl'};
const output=process.env.REGISTER_TEST_OUTPUT;
if (output) fs.mkdirSync(output, {recursive:true});
try {
  for (const width of [390,1440]) for (const [lang,log,comparison,prices,contact,trial] of routes) {
    const page=await browser.newPage({isMobile:width<500,hasTouch:width<500,viewport:{width,height:900},locale:lang,serviceWorkers:'block'});
    page.setDefaultTimeout(4500);
    page.on('pageerror',e=>problems.push(e.message));
    await page.route('**/*',r=>{
      const url=new URL(r.request().url());
      if(JSON.stringify([url.href,r.request().headers(),r.request().postData()]).includes('WI-26129')) problems.push('Register data left the tab');
      if (url.origin!==origin || r.request().method()!=='GET' || url.pathname.startsWith('/api/')) return r.abort();
      const f=[url.pathname,url.pathname+'.html',url.pathname+'/index.html'].map(p=>path.join(dist,p)).find(p=>p.startsWith(dist+path.sep)&&fs.existsSync(p)&&fs.statSync(p).isFile());
      return f?r.fulfill({path:f}):r.fulfill({status:404,body:'Missing'});
    });
    const loc=s=>page.locator(s);
    async function checkLayout(){
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert(overflow<=1, page.url()+' overflow: '+overflow);
    }
    await page.goto(origin+log);
    await checkLayout();
    assert.equal(await loc('#entries input').nth(1).inputValue(),'W-014');
    assert.equal(await loc('#save input').nth(3).inputValue(),'146.28');
    assert.match(await loc('#save output').textContent(),/303[,.]72/);
    await loc('#savebox select').selectOption('yearly');
    assert.equal(await loc('#save input').nth(3).inputValue(),'122.5');
    await loc('#save input').nth(3).fill('177');
    assert.equal(await loc('#savebox select').inputValue(),'manual');
    assert.match(await loc('#save output').textContent(),/273/);
    const check=loc('.checks input').first();
    await check.check();
    await loc('#entries textarea').fill('Review\nRETAIN-A');
    await loc('#entries input').last().fill('REF-UX-1');
    await loc('#add').click();
    const second=loc('#entries tr').last().locator('input,textarea');
    for (const [j,value] of ['WI-26129 · Montagehal De Es','TEST-2','2026-12-29','VT','M-01 rev. B','Testinspecteur','Afwijking hersteld.\n'+('ü & <test> '.repeat(450)),'VT-002'].entries()) await second.nth(j).fill(value);
    await loc('.checks input').last().check();
    const state=()=>page.evaluate(()=>[...document.querySelectorAll('#entries input,#entries textarea,.checks input,#save input,#savebox select')].map(e=>e.type==='checkbox'?e.checked:e.value));
    const switchRegister=async code=>{
      const before=await state();
      await loc('header nav a[lang='+code+']').click();
      await page.waitForLoadState('load');
      assert.equal(await loc('html').getAttribute('lang'),code);
      assert.equal(page.url(),origin+routes.find(r=>r[0]===code)[1]);
      assert.deepEqual(await state(),before);
      assert(!await page.evaluate(()=>[JSON.stringify(sessionStorage),JSON.stringify(localStorage),document.cookie].some(s=>s.includes('WI-26129'))));
      await checkLayout();
    };
    const original=await state();
    for (const code of [lang,next[lang],next[next[lang]],lang]) await switchRegister(code);
    await loc('#entries tr').last().locator('button').click();
    assert(await loc('#confirm-reset[open]').isVisible());
    await page.keyboard.press('Escape');
    await loc('#confirm-reset').waitFor({state:'hidden'});
    assert.equal(await loc('#entries tr').count(),2);
    for(const action of ['#entries tr:last-child button','#clear','#restart']){
      await loc(action).click();
      await loc('#confirm-reset [value=confirm]').click();
      await loc('#undo').waitFor();
      assert.equal(await loc('#entries tr').count(),1);
      assert.equal(await check.isChecked(),action!=='#restart');
      if(action==='#clear'||action==='#restart') assert.equal(await loc('#entries textarea').inputValue(),'');
      await switchRegister(next[lang]);
      await loc('#undo').click();
      await switchRegister(lang);
      assert.deepEqual(await state(),original);
      assert(await loc('#undo').isHidden());
      assert.equal(await check.isChecked(),true);
      assert.equal(await loc('#entries tr').count(),2);
      assert.equal(await loc('#entries tr').last().locator('input').nth(1).inputValue(),'TEST-2');
      assert.equal(await loc('#entries textarea').first().inputValue(),'Review\nRETAIN-A');
    }
    for (const id of ['#dossier','#xlsx']){
      const [download]=await Promise.all([page.waitForEvent('download'),loc(id).click()]);
      assert.equal(await download.failure(),null);
      if(output&&width===390) await download.saveAs(path.join(output,lang+'-'+download.suggestedFilename()));
    }
    if(output&&lang==='nl'){
      await loc('#log').scrollIntoViewIfNeeded();
      await page.screenshot({path:path.join(output,width+'-screen.png')});
    }
    const test=async(long)=>{
      const ending='EINDTEST-0000';
      await loc('#entries textarea').last().fill((long?'Review '.repeat(700)+'\n'+'X'.repeat(200)+'\n':'Controleer of de bevinding is opgelost. Werk de inspectie bij. ')+ending);
      await page.emulateMedia({media:'print'});
      await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
      const printed=await loc('body').innerText();
      for (const value of ['W-014','TEST-2',ending,'RETAIN-A','REF-UX-1','[x]','EN 1090','ISO 3834']) assert(printed.includes(value),value);
      assert(!await loc('#savebox').isVisible());
      assert(!await loc('#log').isVisible());
      assert(!await loc('footer').isVisible());
      const pdf=await page.pdf({format:'A4',printBackground:true});
      if(output) fs.writeFileSync(path.join(output,[lang,width,long?'long':'short'].join('-')+'.pdf'),pdf);
      const result=spawnSync('pdftotext',['-layout','-','-'],{input:pdf,encoding:'utf8'});
      if (!result.error){
        assert.equal(result.status,0);
        const txt=result.stdout.replace(/\s/g,'');
        for(const value of ['W-014','TEST-2',ending,'RETAIN-A','REF-UX-1','[x]','EN1090','ISO3834']) assert(txt.includes(value),value+' not visible in '+lang+' '+width+' PDF');
        if(!long) assert.equal((result.stdout.match(/\f/g)||[]).length,1);
      }
      await page.emulateMedia({media:'screen'});
    };
    await test(false);
    await test(true);
    await loc('#restart').click();
    await loc('#confirm-reset [value=confirm]').click();
    await loc('#undo').waitFor();
    await loc('#entries input').first().fill('WI-26129-NEW');
    await switchRegister(next[lang]);
    assert(await loc('#undo').isHidden());
    assert.equal(await loc('#entries textarea').inputValue(),'');
    assert.equal(await loc('.checks input:checked').count(),0);
    await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('No storage','QuotaExceededError')}});
    await loc('header nav a[lang='+lang+']').click();
    assert.equal(await loc('html').getAttribute('lang'),next[lang]);
    assert.equal(await loc('#entries input').first().inputValue(),'WI-26129-NEW');
    assert(await loc('#register-status').innerText());
    await page.goto(origin+log.slice(0,-1)+comparison);
    await checkLayout();
    assert.match(await loc('#cost0 output').textContent(),/1[.,]?755[.,]36/);
    await loc('#cost0 input').first().fill('10');
    await loc('#cost0 input').last().fill('35');
    assert.match(await loc('#cost0 output').textContent(),/155/);
    await page.goto(origin+prices);
    await checkLayout();
    await loc('#team-size').fill('5');
    const change=async code=>{
      const toggle=loc('.menu-button:visible');
      if(!await loc('[data-wip-language]:visible').count()) await toggle.click();
      await loc('[data-wip-language]:visible').first().selectOption(code);
      if(await toggle.count()&&await toggle.getAttribute('aria-expanded')==='true') await page.keyboard.press('Escape');
    };
    await change(next[lang]);
    const links=loc('a[href*="/trial"]');
    for(const href of await links.evaluateAll(links=>links.map(a=>a.href))){
      assert.equal(new URL(href).searchParams.get('lang'),next[lang]);
      assert.equal(new URL(href).searchParams.get('seats'),'5');
    }
    await change(lang);
    await links.filter({visible:true}).first().click();
    await page.waitForLoadState('load');
    assert.equal(new URL(page.url()).pathname,trial);
    assert.equal(new URL(page.url()).searchParams.get('seats'),'5');
    assert.deepEqual(problems,[]);
    assert.equal(await loc('[name=teamSize]').inputValue(),'5');
    await loc('[name=teamSize]').fill('8');
    await change(next[lang]);
    assert.equal(await loc('[name=teamSize]').inputValue(),'8');
    await checkLayout();
    await page.goto(origin+contact+'?seats=7');
    assert.equal(await loc('[name=teamSize]').inputValue(),'7');
    await loc('[name=standard]').selectOption({index:6});
    await change(next[lang]);
    assert.equal(await loc('[name=standard]').evaluate(e=>e.selectedIndex),6);
    await checkLayout();
    await page.close();
    console.log('PASS', lang,width,'register language switch, delete/restore, storage fallback, short and long print, XLSX, calculator, pricing, trial, contact');
  }
  assert.deepEqual(problems,[]);
} finally { await browser.close(); }
