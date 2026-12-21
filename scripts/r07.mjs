import {applyR08} from './r08.mjs'
const pages = [
  [
    "/nl/inspections",
    "Voorbeeld van een inspectieregel",
    "Project Hal A · tekening T12 rev. B · las L-017 · visuele controle · foto L017-02. De locatie op de detailfoto is onduidelijk. De inspecteur vraagt een overzichtsfoto en houdt het punt open.",
    "Wanneer kan de melding dicht?",
    "Leg vast wie het aanvullende bewijs beoordeelde, op welke datum en met welk resultaat. Bewaar de oorspronkelijke bevinding.",
    "Las en tekening gecontroleerd|Inspectie en bewijs gekoppeld|Opvolging en beoordeling vastgelegd|Download voorbeeldrapport"
  ],
  [
    "/nl/blog/inspectiefotos-koppelen-aan-lasrecords",
    "Van overzichtsfoto naar las L-017",
    "Maak voor Hal A eerst L017-01 met het merknummer van de ligger in beeld. Gebruik L017-02 voor het detail. Koppel beide bestanden aan las L-017 op tekening T12 rev. B.",
    "Wat doe ik na herstel?",
    "Bewaar het oorspronkelijke beeld. Voeg een nieuwe opname toe met datum en verwijzing naar de herinspectie, zodat de beoordelaar beide situaties kan vergelijken."
  ],
  [
    "/nl/ce-dossier-software",
    "Controleer het dossier vanaf één ligger",
    "Start bij ligger B12. Volg het onderdeel naar de tekening, het materiaalcertificaat en las L-017. Open het inspectierapport en controleer of de laatste revisie en de afgehandelde bevinding zichtbaar zijn.",
    "Bewijst dit dat het dossier compleet is?",
    "Deze steekproef toetst de samenhang. De bevoegde beoordelaar bepaalt welke aanvullende stukken het project vereist."
  ],
  [
    "/inspections",
    "Sample inspection entry",
    "Hall A · drawing T12 rev. B · weld L-017 · visual check · photo L017-02. The close-up does not identify the location. The inspector requests a wider view and keeps the item open.",
    "When can I close the item?",
    "Record the reviewer, date and outcome of the evidence review. Keep the original finding.",
    "Weld and drawing checked|Evidence linked|Follow-up reviewed|Download sample report"
  ],
  [
    "/resources/linking-inspection-photos-to-weld-records",
    "Locate weld L-017 from two photos",
    "Take L017-01 with the beam mark visible and L017-02 as a close-up. Link both to weld L-017 on drawing T12 rev. B.",
    "What happens after repair?",
    "Retain the original images. Attach a dated follow-up image to the reinspection record for comparison."
  ],
  [
    "/ce-dossier-software",
    "Trace one beam through the file",
    "Follow beam B12 to its drawing, material certificate and weld L-017. Check the inspection report for the latest revision and evidence of closure.",
    "Does this prove completeness?",
    "This sample checks traceability. The responsible reviewer determines which further records the project requires."
  ],
  [
    "/de/inspections",
    "Beispiel für einen Prüfbericht",
    "Halle A · Zeichnung T12 Rev. B · Naht L-017 · Sichtprüfung · Foto L017-02. Der Prüfer fordert ein Übersichtsbild an, weil die Lage auf dem Detailbild unklar ist. Der Punkt bleibt offen.",
    "Wann kann der Punkt geschlossen werden?",
    "Dokumentieren Sie Prüfer, Datum und Ergebnis der Nachprüfung. Bewahren Sie den ursprünglichen Befund auf.",
    "Naht und Zeichnung geprüft|Nachweis zugeordnet|Nachprüfung dokumentiert|Musterbericht herunterladen"
  ],
  [
    "/de/resources/linking-inspection-photos-to-weld-records",
    "Naht L-017 auf zwei Bildern finden",
    "Fotografieren Sie zuerst die Trägerkennzeichnung auf L017-01 und das Detail auf L017-02. Ordnen Sie beide Bilder der Naht L-017 auf Zeichnung T12 Rev. B zu.",
    "Was passiert nach der Reparatur?",
    "Bewahren Sie die Originale auf. Ergänzen Sie ein datiertes Bild zur Nachprüfung für den direkten Vergleich."
  ],
  [
    "/de/ce-dossier-software",
    "Einen Träger durch die CE-Unterlagen verfolgen",
    "Prüfen Sie zu Träger B12 die Zeichnung, das Materialzeugnis und die Naht L-017. Kontrollieren Sie im Prüfbericht den Revisionsstand und die Erledigung offener Punkte.",
    "Ist die Dokumentation damit vollständig?",
    "Die Stichprobe prüft die Rückverfolgbarkeit. Welche weiteren Nachweise erforderlich sind, klärt die verantwortliche Fachperson."
  ]
]
const product=2
import fs from 'node:fs'
import path from 'node:path'
const read=f=>fs.readFileSync(f,'utf8')
function file(dir,url){
 const p=path.join(dir,url)
 const f=[path.join(p,'index.html'),p+'.html'].find(f=>fs.existsSync(f))
 if(!f) throw Error('R07 missing '+url)
 return f
}
export function enrich(dir){
 const start=product===0?1:3
 for(const [i,[url,title,intro,q,answer,options,extra]] of pages.entries()){
 const f=file(dir,url), lang=Math.floor(i/start)
 const [a,b,c,d,e,g,h]=(options||'').split('|')
 const links=product===0?[]:pages.slice(lang*3,lang*3+3).filter(p=>p[0]!==url)
 let body='',csv='',js=''
 const id='r07-'+product+'-'+i
 if(product===0){
 const [hours,minus,plus,download]=extra.split('|')
 body=[a,b,c].map((t,j)=>'<div>'+t+' · '+[24,40,16][j]+' h <meter style="display:block;width:100%" min="0" max="80" value="'+[24,40,16][j]+'"></meter></div>').join('')+
 '<label>'+hours+' <input type="range" min="40" max="120" value="72" step="4"></label> <output>72 h · '+minus+' 8 h</output>'
 js="const input=root.querySelector('input');input.oninput=()=>{let n=Number(input.value);root.querySelector('output').textContent=n+' h · '+(n<80?"+JSON.stringify(minus)+":"+JSON.stringify(plus)+")+' '+Math.abs(n-80)+' h'}"
 csv=[download,['ID;'+['Taak;Week;Uren;Voorganger','Task;Week;Hours;Predecessor','Aufgabe;KW;Stunden;Vorgänger'][lang],'1;'+a+';12;24;','2;'+b+';12;40;1','3;'+c+';12;16;2']]
 }
 if(product===1&&i%3===1){
 body='<label>'+a+' <input type="date" value="2027-01-11"></label><ul>'+[e,g,h].map((t,j)=>'<li>'+t+' · 2027-01-'+[10,15,28][j]+' · <span>'+[b,c,d][j]+'</span></li>').join('')+'</ul>'
 js="const input=root.querySelector('input');input.oninput=()=>root.querySelectorAll('li span').forEach((el,j)=>{const days=(Date.UTC(2027,0,[10,15,28][j])-input.valueAsNumber)/86400000;el.textContent=Number.isNaN(days)?'—':("+JSON.stringify([b,c,d]) +")[days<0?0:days<=7?1:2]})"
 }
 if(product===2&&options){
 body=[a,b,c].map(t=>'<div><label><input type="checkbox"> '+t+'</label></div>').join('')
 csv=[d,[['Project;Tekening;Las;Foto;Status;Actie','Project;Drawing;Weld;Photo;Status;Action','Projekt;Zeichnung;Naht;Foto;Status;Maßnahme'][lang],'DEMO A;T12 B;L-017;L017-02;'+['Open;Overzichtsfoto vragen','Open;Request overview photo','Offen;Übersichtsbild anfordern'][lang]]]
 }
 if(js){fs.writeFileSync(path.join(dir,id+'.js'),'(()=>{const root=document.getElementById("'+id+'");if(!root)return;'+js+'})();');body+='<script defer src="/'+id+'.js"></script>'}
 if(csv){fs.writeFileSync(path.join(dir,id+'.csv'),'\ufeff'+csv[1].join('\r\n')+'\r\n');body+='<p><a download href="/'+id+'.csv">'+csv[0]+' (CSV)</a></p>'}
 const section='<section id="'+id+'" style="max-width:68ch;margin:2rem auto;padding:1.25rem;border:1px solid currentColor;border-radius:1rem;overflow-wrap:anywhere"><h2>'+title+'</h2><p>'+intro+'</p>'+body+'<details><summary style="cursor:pointer;font-weight:600">'+q+'</summary><p>'+answer+'</p></details>'+links.map(([u,t])=>'<p><a href="'+u+'">'+t+'</a></p>').join('')+'</section>'
 let html=read(f)
 if(!html.includes('</main>')||html.includes('id="'+id+'"'))throw Error(f)
 html=html.replace('</main>',()=>section+'</main>')
 if(product===1||product===0)html=html.replace(/<title>[^<]+<\/title>/,t=>t.length>75?t.replace(/\s*[|–—]\s*CWS[^<]+/,''):t)
 fs.writeFileSync(f,html)
 const alternate=path.join(dir,url+'.html')
 if(alternate!==f && fs.existsSync(alternate)){
   const flat=read(alternate)
   if(!flat.includes('</main>')||flat.includes('id="'+id+'"'))throw Error(alternate)
   fs.writeFileSync(alternate,flat.replace('</main>',()=>section+'</main>'))
 }
 }

 for(let lang=0;lang<3;lang++){
 const home=[['/','/en/','/de/'],['/','/en/','/de/'],['/nl/','/','/de/']][product][lang]
 const f=file(dir,home),html=read(f)
 const links=pages.slice(lang*start,lang*start+start).map(([url,t])=>'<p><a href="'+url+'">'+t+'</a></p>').join('')
 const tag=html.includes('</main>')?'</main>':'<footer'
 if(!html.includes(tag))throw Error(f)
 fs.writeFileSync(f,html.replace(tag,()=>'<aside style="max-width:68ch;margin:2rem auto;padding:1rem"><h2>'+['Uit de praktijk','Practical examples','Praxisbeispiele'][lang]+'</h2>'+links+'</aside>'+tag))
 }
 applyR08(dir)
}
