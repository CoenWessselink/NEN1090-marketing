import fs from 'node:fs'
import path from 'node:path'
function add(dir,url,lang,title,desc,heading,body,links,client,terms){
 const base=path.join(dir,url)
 for(const [to] of links)if(!fs.existsSync(path.join(dir,to,'index.html')))throw Error(to)
 for(const f of [path.join(base,'index.html'),...(!url.endsWith('/')?[base+'.html']:[])]){
 let s=fs.readFileSync(f,'utf8')
 const canonical=s.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
 if(!canonical||new URL(canonical).pathname!==url||!s.includes('</main>')||s.includes('id="r08"'))throw Error(f)
 if(title)s=s.replace(/<title>.*?<\/title>/,'<title>'+title+'</title>').replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*/g,'$1'+title)
 if(desc)s=s.replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*/g,'$1'+desc)
 const graph={'@context':'https://schema.org','@type':terms?'DefinedTermSet':'WebPageElement','@id':canonical+'#r08',name:heading,inLanguage:lang,url:canonical+'#r08',hasDefinedTerm:terms?.map(([name,description])=>({'@type':'DefinedTerm',name,description}))}
 const panel='<section id="r08" aria-labelledby="r08-title" style="box-sizing:border-box;max-width:48rem;margin:2rem auto;padding:clamp(16px,4vw,32px);border:1px solid #bdd5d8;border-radius:16px;background:#f4fafb;color:#15394a;line-height:1.55;overflow-wrap:anywhere"><h2 id="r08-title" style="color:inherit">'+heading+'</h2>'+body+'<p>'+links.map(([href,t])=>'<a style="color:#075b70;text-decoration:underline" href="'+href+'">'+t+'</a>').join(' · ')+'</p></section>'
 s=s.replace('</head>','<script type="application/ld+json">'+JSON.stringify(graph)+'</script></head>')
 const tag=s.match(/<\/h1>[\s\S]*?(<\/section>)/)
 const pos=tag?tag.index+tag[0].length:s.indexOf('</main>')
 const at=pos<s.indexOf('</main>')?pos:s.indexOf('</main>')
 s=s.slice(0,at)+panel+s.slice(at)
 if(client){
 fs.writeFileSync(path.join(dir,'r08.js'),'('+client.toString()+')()')
 s=s.replace('</body>','<script defer src="/r08.js"></script></body>')
 }
 fs.writeFileSync(f,s)
 }
}

export function applyR08(dir){
 for(const [lang,title,desc,defs,question,report,to,label] of [
 ['en','What is a WPQ? Welder qualification vs WPS and WPQR','A WPQ records a welder’s qualification. See how it relates to a WPS and a WPQR, then check a sample weld record for missing evidence.',
 ['Welder Performance Qualification records what the welder qualified to do under the applicable rules.','A Welding Procedure Specification gives the instructions for making the weld.','A Welding Procedure Qualification Record documents the procedure test and its results.'],'Can the weld be released?','Example review · Weld W-17, drawing D-03 rev. B. Welder L-04 is linked to WPQ-08. WPS-12 rev. 2 refers to WPQR-06. The pipe diameter is missing from the job record. Keep the review open. Retrieve the diameter and check the applicable ranges, validity and project requirements before signing off.','/inspections','Review inspection records'],
 ['nl','Wat is een WPQ? Verschil tussen WPQ, WPS en WPQR','Bekijk het verschil tussen de kwalificatie van de lasser, de lasinstructie en de methodekwalificatie aan de hand van een voorbeeldrapport.',
 ['De lasserskwalificatie beschrijft voor welk laswerk de lasser is gekwalificeerd.','De lasmethodebeschrijving geeft de instructies voor het maken van de las.','Het kwalificatierapport van de lasmethode legt de proef en de resultaten vast.'],'Kan de las worden vrijgegeven?','Voorbeeldrapport · Las W-17, tekening D-03 revisie B. Lasser L-04 is gekoppeld aan WPQ-08. WPS-12 revisie 2 verwijst naar WPQR-06. De buisdiameter ontbreekt in het werkdossier. Laat de controle open. Vraag de diameter op en toets de relevante bereiken, geldigheid en projecteisen vóór vrijgave.','/nl/inspections','Inspecties vastleggen'],
 ['de','Was ist eine WPQ? WPQ, WPS und WPQR im Vergleich','Ein Beispiel aus der Schweißaufsicht zeigt, wie Schweißerqualifikation, Schweißanweisung und Verfahrensprüfung zusammenhängen.',
 ['Die Schweißerqualifikation weist nach, für welche Arbeiten der Schweißer qualifiziert ist.','Die Schweißanweisung beschreibt, wie die Naht auszuführen ist.','Der Bericht über die Verfahrensprüfung dokumentiert die Prüfung des Schweißverfahrens und die Ergebnisse.'],'Kann die Naht freigegeben werden?','Musterbericht · Naht W-17, Zeichnung D-03 Stand B. Schweißer L-04 ist WPQ-08 zugeordnet. WPS-12 Revision 2 verweist auf WPQR-06. Der Rohrdurchmesser fehlt in den Auftragsunterlagen. Prüfung offenlassen, Durchmesser ermitteln und vor der Freigabe die Geltungsbereiche, Gültigkeit und Projektvorgaben prüfen.','/de/inspections','Prüfungen dokumentieren']]){
 const terms=['WPQ','WPS','WPQR'].map((n,i)=>[n,defs[i]])
 const url='/'+lang+'/blog/wpq-wat-is-dat'
 add(dir,url,lang,title+' | WeldInspect Pro',desc,'WPQ · WPS · WPQR','<dl>'+terms.map(([n,d])=>'<dt id="term-'+n+'"><strong>'+n+'</strong></dt><dd style="margin:0 0 1em">'+d+'</dd>').join('')+'</dl><details open><summary>'+question+'</summary><p>'+report+'</p></details>',[[to,label]],null,terms)
 for(const f of [path.join(dir,to,'index.html'),path.join(dir,to+'.html')]){
 const s=fs.readFileSync(f,'utf8')
 fs.writeFileSync(f,s.replace('</main>','<p style="max-width:65ch;margin:2rem auto;padding:1rem"><a href="'+url+'">'+title+'</a></p></main>'))
 }
 }
}
