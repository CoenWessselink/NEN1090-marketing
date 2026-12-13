import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const articles = JSON.parse(readFileSync(new URL('./knowledge.json',import.meta.url),'utf8'))
const origin = 'https://weldinspectpro.com'
const copy = {
  nl: ['Voorbeeld uit een fictief project','Controle voor je volgende project','Bron','Gebruik voor de beoordeling en vrijgave de geldende projectafspraken en normteksten.'],
  en: ['Illustrative project example','Checks for your next project','Source','Use the applicable project specifications and standards for assessment and release.'],
  de: ['Fiktives Projektbeispiel','Prüfpunkte für Ihr nächstes Projekt','Quelle','Für die Beurteilung und Freigabe gelten die jeweiligen Projektvorgaben und Normen.']
}
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function edit(html, data, lang, url, source) {
  const [note,heading,reference,advice]=copy[lang]
  const {intro,sections,check}=data
  if (!intro || sections.length!==4 || check.length!==3 || sections.flat().concat(check).some(x=>!x.trim())) throw Error('Incomplete article '+url)
  if (source && new URL(source).protocol!=='https:') throw Error('Expected HTTPS '+url)
  const cite=source?'<p>'+reference+' · <a href="'+esc(source)+'">'+esc(new URL(source).hostname.replace(/^www\./,''))+'</a></p>':''
  const visible=sections.map(([h,p])=>'<h2>'+esc(h)+'</h2><p>'+esc(p)+'</p>').join('')
  const article='<article class="article-depth field-example" data-case="'+lang+'"><span class="kicker">'+note+'</span>'+visible+
    '<h2>'+heading+'</h2><ul>'+check.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul><p>'+advice+'</p>'+cite+'</article>'
  const description=intro.length<=168?intro:intro.slice(0,158).replace(/\s+\S*$/,'')+'…'
  const out=html.replace(/<p class="lead">[\s\S]*?<\/p>/,()=>'<p class="lead">'+esc(intro)+'</p>')
    .replace(/<article class="section">[\s\S]*?<\/article>/,()=>article)
    .replace(/<section class="article-(?:depth|review)">[\s\S]*?<\/section>/g,'')
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g,(_,p)=>p+esc(description))
    .replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,(block,body)=>{
      const graph=JSON.parse(body),item=[].concat(graph['@graph']||graph).find(x=>x['@type']==='Article')
      if (!item) return block
      Object.assign(item,{description,inLanguage:lang,mainEntityOfPage:url,author:item.publisher,
        articleSection:sections.map(([h])=>h),articleBody:[intro,...sections.flat(),...check,advice].join(' '),
        ...(source?{citation:source}:{})})
      return '<script type="application/ld+json">'+JSON.stringify(graph).replaceAll('<','\\u003c')+'</script>'
    }).replace('</head>','<link rel="stylesheet" href="/assets/css/field-example.css"></head>')
  if (!out.includes('data-case="'+lang+'"') || !out.includes('"articleBody":') || !out.includes('href="'+url+'"') ||
      /<section class="article-(depth|review)"/.test(out)) throw Error('Template mismatch '+url)
  return out
}
export function rewrite(output) {
  const seen=new Set()
  writeFileSync(join(output,'assets/css/field-example.css'),'.article-depth.field-example{max-width:48rem;padding:clamp(28px,5vw,68px) 0;overflow-wrap:anywhere}.field-example h2{font-size:clamp(1.3rem,3vw,1.8rem);line-height:1.24;margin:1.55em 0 .45em}.field-example p,.field-example li{line-height:1.75;font-size:1.0625rem}.field-example li{padding-left:.5em;margin:.55em 0}.field-example ul{padding-left:1.2em}.field-example a{text-decoration:underline;text-underline-offset:.2em}@media print{.field-example h2{break-after:avoid}}')
  for (const item of articles) {
    if (!/^[a-z0-9-]+$/.test(item.slug)) throw Error('Invalid article slug')
    const ref=readFileSync(join(output,'nl/blog',item.slug+'.html'),'utf8')
    for (const lang of Object.keys(copy)) {
      const match=ref.match(new RegExp('hreflang="'+lang+'" href="([^"]+)"'))
      const u=new URL(match[1])
      if (u.origin!==origin || seen.has(u.href)) throw Error('Invalid language route '+u.href)
      seen.add(u.href)
      for(const suffix of ['.html','/index.html']){
        const file=join(output,u.pathname+suffix)
        const html=readFileSync(file,'utf8')
        writeFileSync(file,edit(html,item[lang],lang,u.href,item.source))
      }
    }
  }
  if(seen.size!==36) throw Error('Expected 36 localized articles')
  console.log('Rewritten guides:',seen.size)
}
