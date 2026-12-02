/**
 * Capture the real current application with synthetic, read-only demonstration
 * responses. No production API is contacted, authenticated session is reused,
 * or application DOM/CSS is altered. All names and quantities are fixtures.
 * See docs/website-refresh.md for capture and review instructions.
 */
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const runtime=process.env.PLAYWRIGHT_MODULE||'@playwright/test';
const {chromium:pw}=await import(runtime.startsWith('/')?pathToFileURL(runtime).href:runtime);
const launch={headless:true};
if(process.env.CHROMIUM_MODULE){const {default:binary}=await import(pathToFileURL(resolve(process.env.CHROMIUM_MODULE)).href);launch.executablePath=await binary.executablePath();launch.args=binary.args;}
else if(process.env.BROWSER_EXECUTABLE)launch.executablePath=process.env.BROWSER_EXECUTABLE;
if(!process.env.APP_SOURCE_DIR)throw new Error('Provide APP_SOURCE_DIR for the current local application checkout.');
const source=resolve(process.env.APP_SOURCE_DIR);
const record=process.env.RECORD_VIDEO==='1';
import {spawn,execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
const out=resolve(process.env.DEMO_CAPTURE_OUTPUT||'/tmp/weldinspect-r01-demo');
const appCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:source,encoding:'utf8'}).trim();
await mkdir(out,{recursive:true});
const projects=[
{id:'demo-1',code:'DEMO-2601',name:'Staalhal Noord',client_name:'Voorbeeld Bouwbedrijf',execution_class:'EXC2',status:'in_controle',is_demo:true},
{id:'demo-2',code:'DEMO-2602',name:'Entresolvloer',client_name:'Demo Industrie',execution_class:'EXC2',status:'conform',is_demo:true},
{id:'demo-3',code:'DEMO-2603',name:'Trappenhuis West',client_name:'Voorbeeld Constructies',execution_class:'EXC3',status:'concept',is_demo:true},
{id:'demo-4',code:'DEMO-2604',name:'Luifel werkplaats',client_name:'Demo Industrie',execution_class:'EXC2',status:'in_controle',is_demo:true}
];
const server=spawn('node',['./node_modules/vite/bin/vite.js','--port','4392','--host','127.0.0.1'],{cwd:source,stdio:'ignore'});
for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:4392')).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}
const browser=await pw.launch(launch);
try{
 const page=await browser.newPage({viewport:{width:1440,height:960},deviceScaleFactor:1,...(record?{recordVideo:{dir:out+'/recording',size:{width:1440,height:960}}}:{})});
 const video=page.video();
 const calls=[];const errors=[];page.on('pageerror',err=>errors.push(String(err)));
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.hostname!=='127.0.0.1')return route.abort();
  const path=url.pathname;
  if(!path.startsWith('/api/'))return route.continue();
  calls.push(path);
  if(route.request().method()!=='GET')return route.fulfill({status:405,json:{error:'Read-only screenshot fixture'}});
  if(path==='/api/v1/auth/me')return route.fulfill({json:{email:'demo@example.test',canonical_role:'tenant_owner',tenant_id:'marketing-demo',tenant:'Demonstratie',name:'Demonstratie'}});
  if(path==='/api/v1/dashboard/summary')return route.fulfill({json:{example_project_available:true}});
  if(path==='/api/v1/dashboard/work-queue')return route.fulfill({json:{counts:{open_inspections:6,nonconformities:2,documents_to_review:3,draft_dossiers:2},last_saved_inspection:{id:'demo-task-1',project_id:'demo-1',project_name:'Staalhal Noord',weld_id:'demo-weld-10',kind:'inspection',title:'Las L-010 · kolomvoet',status:'uninspected',updated_at:'2026-12-02T09:30:00Z',completed_checks:4,total_checks:6},items:[
   {id:'demo-task-1',project_id:'demo-1',project_name:'Staalhal Noord',weld_id:'demo-weld-10',kind:'inspection',title:'Las L-010 · kolomvoet',status:'uninspected',next_action:'Controle voortzetten'},
   {id:'demo-task-2',project_id:'demo-1',project_name:'Staalhal Noord',weld_id:'demo-weld-9',kind:'repair',title:'Las L-009 · liggerverbinding',status:'not_conform',next_action:'Afwijking opvolgen'},
   {id:'demo-task-3',project_id:'demo-3',project_name:'Trappenhuis West',kind:'document',title:'Materiaalcertificaat 3.1',status:'draft',next_action:'Bewijs controleren'},
   {id:'demo-task-4',project_id:'demo-4',project_name:'Luifel werkplaats',kind:'review',title:'Las- en inspectiedossier',status:'draft',next_action:'Dossier beoordelen'}
  ]}});
  if(path==='/api/v1/reports')return route.fulfill({json:{items:[
    {id:'demo-report-1',project_id:'demo-2',project_name:'Entresolvloer',title:'Las- en inspectierapport · DEMO-2602',type:'Demonstratierapport',status:'released',created_at:'2026-12-01T14:00:00Z'},
    {id:'demo-report-2',project_id:'demo-1',project_name:'Staalhal Noord',title:'Las- en inspectierapport · DEMO-2601',type:'Demonstratierapport',status:'in_review',created_at:'2026-12-02T09:00:00Z'},
    {id:'demo-report-3',project_id:'demo-4',project_name:'Luifel werkplaats',title:'Las- en inspectierapport · DEMO-2604',type:'Demonstratierapport',status:'draft',created_at:'2026-12-02T10:00:00Z'}
   ],total:3,page:1,limit:25}});
  if(path==='/api/v1/projects')return route.fulfill({json:{items:projects,total:projects.length,page:1,limit:20}});
  if(/^\/api\/v1\/projects\/demo-\d\/welds$/.test(path)){
   const n=path.includes('demo-2')?8:path.includes('demo-3')?6:12;
   const items=Array.from({length:n},(_,i)=>({id:`demo-weld-${i+1}`,weld_number:`L-${String(i+1).padStart(3,'0')}`,status:path.includes('demo-2')||i<8?'conform':i===8?'niet_conform':'uninspected'}));
   return route.fulfill({json:{items,total:n,page:1,limit:100}});
  }
  if(path.endsWith('/ce/review'))return route.fulfill({json:{project_id:path.split('/')[4],revision:'demonstration',source_hash:'demonstration',status:path.includes('demo-2')?'released':path.includes('demo-1')?'in_review':'draft',requirements:[],blockers:[],latest_review:null,release:null}});
  return route.fulfill({json:{items:[],total:0,page:1,limit:25}});
 });
 await page.goto('http://127.0.0.1:4392/projecten',{waitUntil:'networkidle'});
 await page.getByText('DEMO-2601 · Staalhal Noord',{exact:true}).waitFor();
 await page.screenshot({path:`${out}/projects-r01-desktop.png`,fullPage:false});
 if(record)await page.waitForTimeout(3000);
 await page.goto('http://127.0.0.1:4392/dashboard',{waitUntil:'networkidle'});
 await page.getByRole('heading',{name:'Werkoverzicht',exact:true}).waitFor();
 await page.screenshot({path:`${out}/dashboard-r01-desktop.png`});
 if(record)await page.waitForTimeout(5000);
 await page.goto('http://127.0.0.1:4392/rapportage',{waitUntil:'networkidle'});
 await page.getByRole('heading',{name:'Rapportages',exact:true}).waitFor();
 await page.screenshot({path:`${out}/reports-r01-desktop.png`});
 if(record)await page.waitForTimeout(4000);
 await page.goto('http://127.0.0.1:4392/projecten?view=cards',{waitUntil:'networkidle'});
 await page.screenshot({path:`${out}/projects-r01-cards.png`});
 if(record)await page.waitForTimeout(4000);
 await writeFile(`${out}/provenance.json`,JSON.stringify({source:'local current application UI; synthetic API response data only',appCommit,capturedAt:new Date().toISOString(),baseUrl:'http://127.0.0.1:4392',routes:['/projecten','/dashboard','/rapportage','/projecten?view=cards'],viewport:{width:1440,height:960},apiRequests:calls,errors,visibleText:await page.locator('body').innerText()},null,2));
 console.log(JSON.stringify({calls,errors,body:(await page.locator('body').innerText()).slice(0,2500)}));
 await page.close();if(video)await video.saveAs(`${out}/product-tour-r01-demo.webm`);
}finally{await browser.close();server.kill()}
