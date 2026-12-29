(()=>{
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],lang=document.documentElement.lang,i=['nl','en','de'].indexOf(lang),t=s=>s.split('|')[i],num=n=>n.toLocaleString(lang,{maximumFractionDigits:2}),day=86400000,el=(tag,s)=>{let a=document.createElement(tag);a.textContent=s;return a}
function save(file,blob){let a=el('a','');a.href=URL.createObjectURL(blob);a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
function excel(file,rows){
 const xml=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const base='http://schemas.openxmlformats.org/',ns=base+'spreadsheetml/2006/main',rel=base+'officeDocument/2006/relationships',type='application/vnd.openxmlformats-officedocument.spreadsheetml.',links=(what,path)=>'<Relationships xmlns="'+base+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+what+'" Target="'+path+'"/></Relationships>'
 let entries={'[Content_Types].xml':'<Types xmlns="'+base+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+type+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+type+'worksheet+xml"/></Types>','_rels/.rels':links('officeDocument','xl/workbook.xml'),'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="CWS" sheetId="1" r:id="rId1"/></sheets></workbook>','xl/_rels/workbook.xml.rels':links('worksheet','worksheets/sheet1.xml'),'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+rows[0].length+'" width="25" customWidth="1"/></cols><sheetData>'+rows.map(r=>'<row>'+r.map(v=>'<c t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:'+String.fromCharCode(64+rows[0].length)+Math.max(2,rows.length)+'"/></worksheet>'}
 save(file+'.xlsx',new Blob([fflate.zipSync(Object.fromEntries(Object.entries(entries).map(([k,v])=>[k,fflate.strToU8(v)])))],{type:type+'sheet'}))
}
const invalid=t('Controleer de invoer en datums.|Check values and dates.|Werte und Daten prüfen.')
function calc(f){
 const a=[...f.querySelectorAll('input')],v=a.map(x=>x.valueAsNumber),[x,y,z,u,w]=v,o=f.querySelector('output')
 if(f.id.startsWith('cost')){o.textContent=a.every(x=>x.validity.valid)&&Number.isFinite(12*x+y)?'€ '+num(12*x+y):'—';return}
 o.textContent=invalid
 if(a.some(x=>!x.validity.valid))return
 switch(f.id){
 case 'hours':o.textContent=num(x*y*z)+' h · '+t('Saldo|Balance|Saldo')+' '+num(x*y*z-u)+' h';break
 case 'days':if(y<x||y-x>day*3660)return
 let n=0;for(let d=x;d<=y;d+=day)if(new Date(d).getUTCDay()%6)n++
 const week=d=>{let b=new Date(d);b.setUTCDate(b.getUTCDate()+4-(b.getUTCDay()||7));return b.getUTCFullYear()+' W'+Math.ceil(((+b-Date.UTC(b.getUTCFullYear(),0,1))/day+1)/7)}
 o.textContent=n+' '+t('werkdagen|working days|Arbeitstage')+' · '+week(x)+' → '+week(y);break
 case 'buy':if(y>x)return
 o.textContent=t('Koop|Buy|Kauf')+' € '+num(x-y+z)+' · '+t('Huur|Rent|Miete')+' € '+num(u*w)+' · '+t('Verschil huur − koop|Rent − buy|Miete − Kauf')+' € '+num(u*w-x+y-z);break
 case 'save':if(document.body.dataset.file==='weld'){
 const gross=Math.round(x*y*z*w/60*100)/100
 o.textContent=t('Tijdwinst in euro’s|Value of time saved|Wert der Zeitersparnis')+' € '+num(gross)+' · '+t('Na abonnement|After subscription|Nach Abokosten')+' € '+num(gross-u)+' / '+t('maand|month|Monat')
 break
 }
 o.textContent='€ '+num(x*y*z*w/60-u)+' / '+t('maand|month|Monat');break
 }
}
all('form:not(#issue):not([method=dialog])').forEach(f=>{f.onsubmit=e=>e.preventDefault();f.oninput=()=>calc(f);calc(f)})
const today=new Date(),date=n=>new Date(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()+n)).toISOString().slice(0,10)
if($('#days')){const dates=all('#days input');dates[0].value=date(0);dates[1].value=date(13);calc($('#days'))}
function rows(){return all('#entries tr').map(row=>[...row.querySelectorAll('input,select,textarea')].map(a=>a.value))}
function render(){
 const view=$('#view');if(!view)return;view.replaceChildren()
 let data=rows(),g=$('#gantt')
 if(g){
 if(data.some(([label,a,b])=>!label.trim()||!a||!b||a>b)){view.textContent=invalid;return}
 const start=Math.min(...data.map(r=>Date.parse(r[1]))),end=Math.max(...data.map(r=>Date.parse(r[2])))+day
 for(let [label,a,b] of data){view.append(el('strong',label+' · '+a+' → '+b));let track=el('div',''),bar=el('b',Math.round((Date.parse(b)-Date.parse(a))/day+1)+' d');track.className='track';bar.style.marginLeft=(Date.parse(a)-start)*100/(end-start)+'%';bar.style.width=(Date.parse(b)+day-Date.parse(a))*100/(end-start)+'%';track.append(bar);view.append(track)}
 }else if($('#equipment')){
 for(let [id,label,location,due] of data.sort((a,b)=>a[3].localeCompare(b[3]))){let p=el('p',(due||'—')+' · '+id+' '+label+' · '+location+' · '+(!due?'?':due<date(0)?t('Datum verstreken|Overdue|Überfällig'):due===date(0)?t('Vandaag|Today|Heute'):t('Gepland|Scheduled|Geplant')));view.append(p)}
 }
}
function add(values){
 const row=$('#entries').insertRow()
 all('thead th[data-type]').forEach((th,j)=>{let a=el('input','');a.type=th.dataset.type;a.maxLength=180;a.setAttribute('aria-label',th.textContent);a.value=values[j]||'';let cell=row.insertCell();cell.dataset.label=th.textContent;cell.append(a)})
 let b=el('button','×');b.setAttribute('aria-label',t('Verwijder regel|Delete row|Zeile löschen'));b.onclick=()=>{row.remove();render()};row.insertCell().append(b);render()
}
setupPriceExamples()
if($('#inspection')) setupRegister()
else if($('#entries')){
 let seed=$('#gantt')?[[t('Werkvoorbereiding|Preparation|Vorbereitung'),date(0),date(2)],[t('Productie|Fabrication|Fertigung'),date(2),date(6)],[t('Montage|Assembly|Montage'),date(7),date(9)]]:$('#equipment')?[['M-012',t('Boor|Drill|Bohrer'),'A1',date(7)],['M-018',t('Laser|Laser|Laser'),'B3',date(2)]]:[['P-01','W-014',date(0),'VT','A-21','',t('Open|Open|Offen'),'']]
 seed.forEach(add);$('#entries').oninput=render;$('#add').onclick=()=>add([]);$('#clear').onclick=()=>{$('#entries').replaceChildren();add([])}
 $('#xlsx').onclick=()=>excel(document.body.dataset.file,[all('thead th[data-type]').map(a=>a.textContent),...rows()])
}
if($('#qr')){
 let draw=()=>{let value=$('#qr').value.trim(),target=$('#symbol');target.replaceChildren();$('#svg').disabled=!value;if(!value)return
 let q=qrcode(0,'M');qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8'];q.addData(value);q.make();target.innerHTML=q.createSvgTag(5,20)}
 $('#qr').oninput=draw;draw();$('#svg').onclick=()=>save('CWS-QR.svg',new Blob([$('#symbol').innerHTML],{type:'image/svg+xml'}))
}
if($('#issue')){$('#issue').onsubmit=e=>e.preventDefault();$('#issuefile').onclick=()=>excel('CWS-loan',[all('#issue label').map(l=>l.textContent),all('#issue input').map(a=>a.value)])}
if($('#print')&&!$('#inspection'))$('#print').onclick=()=>window.print()
if($('#dossier'))$('#dossier').onclick=()=>excel('CWS-dossier',[[t('Controlepunt|Check|Prüfpunkt'),t('Status|Status|Status'),t('Bewijs|Evidence|Nachweis')],...all('.checks label').map(l=>[l.parentNode.querySelector('h3').textContent+' / '+l.textContent,l.querySelector('input').checked?'✓':'—','']),...rows().map(r=>[r[0]+' / '+r[1],r[6],r[7]])])
function setupPriceExamples() {
 const {monthly,yearly} = document.body.dataset
 if (!monthly || !yearly) return
 const savings = $('#save')
 const comparison = $('#cost0')
 const form = savings || comparison
 if (!form) return
 const amount = form.querySelectorAll('input')[savings ? 3 : 0]
 const controls = el('div','')
 controls.className='rate-choice'
 const people = savings ? form.querySelectorAll('input')[1] : el('input','')
 people.min = 1
 people.max = 1000
 if (comparison) {
   people.type = 'number'
   people.step = 1
   people.value = 3
   people.required = true
   const label = el('label',t('Aantal gebruikers|Number of users|Benutzeranzahl'))
   label.append(people)
   controls.append(label)
 }
 const seats = Number(new URLSearchParams(location.search).get('seats'))
 if (Number.isInteger(seats) && seats >= 1 && seats <= 1000) people.value = seats
 const cycle = el('select','')
 const choice = el('label',t('WeldInspect Pro · tarief|WeldInspect Pro · plan|WeldInspect Pro · Tarif'))
 for (const [value,name] of [['monthly','Maandelijks|Monthly|Monatlich'],['yearly','Jaarbedrag ÷ 12|Annual cost ÷ 12|Jahrespreis ÷ 12'],['manual','Eigen maandbedrag|Custom monthly amount|Eigener Monatsbetrag']]) {
   const option = el('option', t(name))
   option.value = value
   cycle.append(option)
 }
 choice.append(cycle)
 controls.append(choice)
 form.before(controls)
 if (comparison) form.querySelectorAll('input')[1].value='0'
 function update() {
   // The billing quote removes 21% VAT from the team total, once per invoice.
   const count = people.valueAsNumber
   if (cycle.value !== 'manual') {
     const annual = cycle.value === 'yearly'
     const net = Math.round(count * Number(annual ? yearly : monthly) / 1.21)
     amount.value = people.validity.valid ? net / (annual ? 1200 : 100) : ''
   }
   for (const a of all('a[href]')) {
     const target = new URL(a.href)
     if (target.origin !== location.origin || !/\/(prijzen|pricing|trial)\/?$/.test(target.pathname)) continue
     if (people.validity.valid) target.searchParams.set('seats', String(count))
     else target.searchParams.delete('seats')
     a.href = target.href
   }
   calc(form)
 }
 cycle.addEventListener('change',update)
 people.addEventListener('input',update)
 amount.addEventListener('input',()=>{cycle.value='manual'})
 update()
}

function setupRegister() {
 const entries=$('#entries'), fields=all('#inspection th[data-type]'), checks=all('.checks input')
 const status=$('#register-status'), undo=$('#undo'), dialog=$('#confirm-reset')
 const snapshot=()=>({rows:rows(), checks:checks.map(box=>box.checked)})
 const history=[]
 function edited() {
   history.length=0
   undo.hidden=true
   status.textContent=''
 }
 function replace(data) {
   entries.replaceChildren()
   for (const values of data.rows.length ? data.rows : [[]]) add(values)
   checks.forEach((box,k)=>{box.checked=data.checks[k]})
 }
 function remove(kind,index) {
   const old=snapshot()
   history.push(old)
   if (history.length>10) history.shift()
   const fresh=kind==='all'
   const single=kind==='single'
   const next=single ? old.rows.filter((_,k)=>k!==index) : []
   replace({rows:next,checks:fresh ? checks.map(()=>false) : old.checks})
   undo.hidden=false
   status.textContent=fresh ? t('Nieuw dossier gestart.|New dossier started.|Neue Akte angelegt.') :
     single ? t('Regel verwijderd.|Row removed.|Zeile gelöscht.') :
     t('Lasregels gewist. Vinkjes behouden.|Rows cleared. Checks kept.|Nahtzeilen geleert. Markierungen beibehalten.')
   undo.focus()
 }
 function confirmReset(kind,button,index) {
   const fresh=kind==='all', single=kind==='single'
   const action=single ? [t('Verwijder regel|Delete row|Zeile löschen'),index+1,rows()[index][1]].filter(Boolean).join(' · ') : button.textContent
   $('#reset-title').textContent=action+'?'
   $('#reset-explanation').textContent=fresh ?
    t('Alle lasregels en vinkjes worden gewist. Download eerst een kopie als je dit dossier wilt bewaren.|All rows and checks will be cleared. Download a copy first to keep this dossier.|Alle Nahtzeilen und Markierungen werden gelöscht. Laden Sie zum Aufbewahren zuerst eine Kopie herunter.') :
    single ? t('Alleen deze lasregel wordt verwijderd.|Only this weld row will be removed.|Nur diese Nahtzeile wird gelöscht.') :
    t('Alle lasregels worden gewist. De dossiercontrole blijft staan.|All weld rows will be cleared. The checklist stays as it is.|Alle Nahtzeilen werden geleert. Die Checkliste bleibt erhalten.')
   dialog.querySelector('[value=confirm]').textContent=single?t('Verwijderen|Delete|Löschen'):button.textContent
   dialog.returnValue='cancel'
   dialog.onclose=()=>{if(dialog.returnValue==='confirm') remove(kind,index)}
   dialog.showModal()
 }
 function add(values) {
   const row=entries.insertRow()
   fields.forEach((th,j)=>{
     const input=el(j===6?'textarea':'input','')
     if (j===6) input.rows=2
     else input.type=th.dataset.type
     input.maxLength=j===6?8000:250
     input.value=values[j]||''
     const label=el('label',th.textContent)
     label.append(input)
     row.insertCell().append(label)
   })
   const button=el('button',t('Verwijder regel|Delete row|Zeile löschen'))
   button.onclick=()=>confirmReset('single',button,row.sectionRowIndex)
   row.insertCell().append(button)
   return row
 }
 add(['P-01','W-014',date(0),'VT','D-03','',t('Open|Open|Offen'),''])
 $('#add').onclick=()=>{edited();add([]).querySelector('input').focus()}
 entries.addEventListener('input',edited)
 for(const box of checks) box.addEventListener('input',edited)
 $('#clear').onclick=event=>confirmReset('rows',event.currentTarget)
 $('#restart').onclick=event=>confirmReset('all',event.currentTarget)
 undo.onclick=()=>{
   if(!history.length) return
   replace(history.pop())
   undo.hidden=!history.length
   status.textContent=t('Hersteld.|Restored.|Wiederhergestellt.')
   if(undo.hidden) entries.querySelector('input').focus()
 }
 // Only hand data to the chosen language in this tab. Consume it on arrival,
 // keeping the inspection out of URLs, cookies and persistent storage.
 const transferKey='wip.weld-register.language.v1'
 const plan=$('#savebox select'), amounts=all('#save input')
 const capture=()=>({...snapshot(),plan:plan.value,amounts:amounts.map(input=>input.value)})
 const initial=JSON.stringify(capture())
 function valid(data) {
   return Array.isArray(data?.rows) && data.rows.length>0 && data.rows.every(row=>
     Array.isArray(row) && row.length===fields.length && row.every(value=>typeof value==='string')) &&
     Array.isArray(data.checks) && data.checks.length===checks.length && data.checks.every(value=>typeof value==='boolean')
 }
 function receive() {
   let draft
   try {
     const raw=sessionStorage.getItem(transferKey)
     if(!raw) return
     sessionStorage.removeItem(transferKey)
     draft=JSON.parse(raw)
   } catch { return }
   if(draft?.language!==lang || !(draft.expires>Date.now()) || !valid(draft) ||
      !Array.isArray(draft.undo) || draft.undo.length>10 || !draft.undo.every(valid)) return
   replace(draft)
   history.push(...draft.undo)
   undo.hidden=!history.length
   if(Array.isArray(draft.amounts) && draft.amounts.length===amounts.length &&
      ['monthly','yearly','manual'].includes(draft.plan)) {
     amounts.forEach((input,k)=>{input.value=draft.amounts[k]})
     plan.value=draft.plan
     plan.dispatchEvent(new Event('change'))
   }
 }
 receive()
 for(const link of all('header nav a[lang]')) link.addEventListener('click',event=>{
   if(event.defaultPrevented || event.button!==0 || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.altKey || link.target==='_blank' || link.origin!==location.origin) return
   if(link.lang===lang) { event.preventDefault(); return }
   const data=capture()
   if(!history.length && JSON.stringify(data)===initial) return
   event.preventDefault()
   try {
     sessionStorage.setItem(transferKey,JSON.stringify({...data,undo:history,language:link.lang,expires:Date.now()+120000}))
   } catch {
     status.textContent=t('Je invoer is behouden. Tijdelijke opslag is niet beschikbaar. Download je dossier voordat je de pagina verlaat.|Your entries are still here. Temporary storage is unavailable. Download your dossier before leaving.|Ihre Eingaben bleiben erhalten. Temporärer Speicher ist nicht verfügbar. Laden Sie vor dem Verlassen Ihre Akte herunter.')
     status.tabIndex=-1
     status.focus()
     return
   }
   // A previous language must not resurrect stale rows after clearing a dossier.
   location.replace(link.href)
 })
 // Print plain, wrapping text. Form controls only print their visible portion.
 const report=el('div','')
 report.id='print-register'
 document.body.append(report)
 function preparePrint() {
   const data=rows().filter(row=>row.some(value=>value.trim()))
   report.replaceChildren(el('h1','WeldInspect Pro · '+t('Lasregister|Weld log|Nahtliste')))
   for(const [index,values] of data.entries()) {
     const card=el('table','')
     const title=el('th',(index+1)+' · '+fields[0].textContent+' '+(values[0]||'—')+' · '+fields[1].textContent+' '+(values[1]||'—'))
     card.createTHead().insertRow().append(title)
     const description=card.createTBody().insertRow().insertCell()
     if(values.join('').length>1200 || values[6].split('\n').length>24) card.className='long-weld'
     for(const j of [2,3,4,5,7,6]) {
       const field=el('span','')
       field.append(el('strong',fields[j].textContent+' '),values[j]||'—')
       description.append(field)
     }
     report.append(card)
   }
   if(!data.length) report.append(el('p',t('Geen lasregels.|No weld rows.|Keine Nahtzeilen.')))
   const records=el('div','')
   records.className='print-checks'
   for(const group of all('.checks')) {
     const part=el('div','')
     part.append(el('h3',group.querySelector('h3').textContent))
     for(const label of group.querySelectorAll('label')) {
       const line=el('div','')
       line.append(el('b',label.querySelector('input').checked?'[x] ':'[ ] '),label.textContent)
       part.append(line)
     }
     records.append(part)
   }
   report.append(records)
 }
 window.addEventListener('beforeprint',preparePrint)
 window.addEventListener('afterprint',()=>report.replaceChildren())
 $('#print').onclick=()=>{preparePrint(); window.print()}
 $('#xlsx').onclick=()=>excel('weld',[fields.map(th=>th.textContent),...rows()])
}

})();
