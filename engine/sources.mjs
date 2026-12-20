// Adapters consume published facts only. Never send a forecast, notes, cookies or a user URL.
const plain=s=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'')
const equal=(a,b)=>plain(a)===plain(b)
const escaped=s=>s.replace(/[.*+?^$()|[\]\\]/g,'\\$&')
const label=h=>h.name.replace(/ *\([A-Z]{2,3}\)$/,'').split(/[^a-z0-9]+/i).filter(Boolean).map(escaped).join("[^a-z0-9]*")
const dateLabel=(date,year=true)=>new Date(date+'T12:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',...(year?{year:'numeric'}:{})})
const bad=/\b(unofficial|under review|objection|disqualifi\w*|inquiry|dead[- ]?heat|dnf|did not finish|cancelled|no contest|pulled up|dq)\b/i
export function visible(html){
 const aliases={nbsp:' ',quot:'"',amp:'&',apos:"'",rsquo:"'",lsquo:"'",ndash:'-',mdash:'-',ordm:'º',aacute:'á',oacute:'ó'}
 return html.replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
 .replace(/<[^>]*>/g,' ').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi,(_,k)=>k.startsWith('#')?String.fromCharCode(parseInt(k.slice(k[1]==='x'?2:1),k[1]==='x'?16:10)):aliases[k]||' ')
 .replace(/\s+/g,' ').trim()
}
const zones={ET:'America/New_York',CT:'America/Chicago',PT:'America/Los_Angeles',MT:'America/Denver'}
const tracks=[
 ['BEL','Belmont Park','belmont'],['GP','Gulfstream Park'],['AQU','Aqueduct','aqueduct'],['SAR','Saratoga','saratoga'],['BAQ','Belmont at the Big A'],['CD','Churchill Downs'],['KEE','Keeneland'],['TP','Turfway Park'],['TAM','Tampa Bay Downs'],['LRL','Laurel Park'],['PIM','Pimlico'],['PRX','Parx Racing'],['CT','Charles Town'],['MTH','Monmouth Park'],['DEL','Delaware Park'],['PID','Presque Isle Downs'],['WO','Woodbine'],['FL','Finger Lakes'],['PEN','Penn National'],['ELP','Ellis Park',null,'CT'],['OP','Oaklawn Park',null,'CT'],['FG','Fair Grounds',null,'CT'],['DED','Delta Downs',null,'CT'],['HOU','Sam Houston Race Park',null,'CT'],['RP','Remington Park',null,'CT'],['LS','Lone Star Park',null,'CT'],['EVD','Evangeline Downs',null,'CT'],['SA','Santa Anita Park',null,'PT'],['DMR','Del Mar',null,'PT'],['LRC','Los Alamitos Race Course',null,'PT'],['EMD','Emerald Downs',null,'PT'],['ZIA','Zia Park',null,'MT']
]
export function provider(card,host){
 const pal=/^Palermo R(\d+)\b/i.exec(host||'')
 if(pal||(!host&&equal(card.track,'Palermo')))return {pal:true,number:pal?+pal[1]:card.number,zone:'America/Argentina/Buenos_Aires'}
 if(host||card.discipline!=='flat_thoroughbred'||! /^(us|ca)\b/i.test(card.jurisdiction))return null
 const known=tracks.find(a=>equal(a[1],card.track))
 const source=card.sources.map(s=>s.ref.match(/^https:\/\/(?:e?mobile|www)\.equibase\.com\/html\/(?:scratches|entries|results)([A-Z]{2,4})(?:\d+)?\.html\b/)?.[1]).find(Boolean)
 const [code,track,nyra,zone]=known||[source,card.track]
 if(!code||! /[a-z]/i.test(track))return null
 const slug=track.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')
 return {code,number:card.number,track,nyra,slug,zone:known?zones[zone||'ET']:null}
}
export function urls(card,p,today,post){
 const date=card.date,nn=String(p.number).padStart(2,'0')
 const eq='https://mobile.equibase.com/html/'
 if(p.pal)return {palermo:'https://old.palermo.com.ar/es/turf/retirados-y-cambios-de-monta',program:'https://www.granchance.com/programas/'+date+'_202.html'}
 const links={}
 if(today)links.changes=eq+'scratches'+p.code+'.html'
 if(today&&!post)links.entries='https://emobile.equibase.com/html/entries'+p.code+date.replaceAll('-','')+nn+'.html'
 if(post){
  links.equibase=eq+'results'+p.code+date.replaceAll('-','')+nn+'.html'
  if(p.nyra)links.nyra='https://www.nyra.com/'+p.nyra+'/racing/results/?'+(today?'':'day='+date+'&')+'limit=results&race='+card.number
  if(p.slug)links.drf='https://turfarchive.com/tracks/'+p.slug+'/'+date+'/'
 }
 return links
}
function timeFor(card,p,h,m,ap){
 if(!p.zone||+m>59||+h>23)return
 const local=new Intl.DateTimeFormat('en-US',{hourCycle:'h23',hour:'2-digit',minute:'2-digit',timeZone:p.zone}).format(new Date(card.post))
 const [hr,min]=local.split(':').map(Number)
 const hours=ap?[+h%12+(ap.toLowerCase()[0]==='p'?12:0)]:[+h,...(+h<=12?[+h%12+12]:[])]
 const delta=hours.map(x=>60*(x-hr)+(+m-min)).filter(x=>x>=-60&&x<=240)
 if(!delta.length)return
 const post=Date.parse(card.post)
 return new Date(post-post%60000+60000*delta[0]).toISOString()
}
function byName(card,text,number){
 const name=text.trim().replace(/ *\([A-Z]{2,3}\)$/i,'')
 return card.runners.find(h=>(!number||h.program===number)&&equal(name,h.name.replace(/ *\([A-Z]{2,3}\)$/i,'')))?.program
}
function verified(card,order,rest,obs={}){
 const starters=[...order,...rest]
 if(order.length!==3||starters.some(n=>!n)||new Set(starters).size!==starters.length||!card.runners.every(h=>h.scratched||starters.includes(h.program)||obs.scratches?.includes(h.program)||card.withdrawn?.includes(h.program)))return {issue:'Incomplete field or program mismatch'}
 return {...obs,order,starters}
}
export function parseEquibase(text,card,p){
 const [year,mo,day]=card.date.split('-')
 if(!new RegExp(escaped(p.track)+'\\s+0?'+(+mo)+'/0?'+(+day)+'/'+year+'\\s+Race\\s+0?'+p.number+'\\b','i').test(text))return {issue:'Result page pending'}
 if(bad.test(text))return {issue:'Stewards’ review needed',hold:true}
 const clock=/Post Time:\s*(\d\d?):(\d\d)(?:\s*([ap])\.?m\.?\b)?/i.exec(text)
 const table=text.split(/Exotics\b/i)[0].split(/Post Time:/i)[1]||''
 const podium=[...table.matchAll(/(?:^|\s)(\d{1,2}[A-Z]?)\s+([^$\d]{1,72}?)\s*\$\s*\d+[.,]\d\d/gi)]
 if(podium.length!==3)return {issue:'No unambiguous finish'}
 const order=podium.map(([,n,name])=>byName(card,name,n))
 const tail=(text.split(/Also Ran[s]?\s*:/i)[1]||'').split(/Scratches|\[|Home\b|Proprietary/i)[0].trim()
 const rest=tail?tail.split(/\s*,\s*/).map(x=>{const m=/^(\d{1,2}[A-Z]?)\s+(.+)$/i.exec(x);return m&&byName(card,m[2],m[1])}):[]
 const scratches=(text.split(/\bScratches\b/i)[1]||'').split(/\[|Home\b|Proprietary/i)[0].split(/\s*,\s*/).map(s=>byName(card,s)).filter(Boolean)
 const off=clock&&timeFor(card,p,...clock.slice(1))
 return verified(card,order,rest,{off,finish:[...order,...rest],scratches})
}
export function parseNYRA(text,card,p){
 const date=dateLabel(card.date,false)
 const start=text.search(new RegExp('\\bRace\\s+'+p.number+'\\s+(?:\\d+\\s+MTP\\s+)?\\$[\\d,]+','i'))
 if(start<0||!new RegExp(date+'\\b').test(text.slice(0,start))||!text.slice(0,start).includes(card.date.slice(0,4)))return {issue:'Waiting for matching race date'}
 const block=text.slice(start).split(/Winning Connections|Wager\s+Winners/i)[0]
 const clock=new RegExp('(\\d\\d?):(\\d\\d)\\s*([ap])m? at '+escaped(p.track),'i').exec(block)
 const body=block.split(/Win\s+Place\s+Show/i)[1]
 if(!clock||!body)return {issue:'Results pending'}
 if(bad.test(body))return {issue:'Stewards’ review needed',hold:true}
 const [table,tail='']=body.split(/Also Rans?\s*:?\s*/i)
 const matches=part=>card.runners.flatMap(h=>{
  const m=new RegExp('(?:^|\\s)'+h.program+'\\s*(?:-\\s*)?'+label(h)+'(?=\\W|$)','i').exec(part)
  return m?[[m.index,h.program]]:[]
 }).sort((a,b)=>a[0]-b[0]).map(x=>x[1])
 const main=matches(table),rest=matches(tail.split(/Favorite|Scratches/i)[0])
 if(main.length>4||main[3]&&rest.length&&main[3]!==rest[0])return {issue:'Check official placings',hold:true}
 const order=main.slice(0,3),other=[...new Set([...main.slice(3),...rest])]
 return verified(card,order,other,{finish:[...order,...other],off:timeFor(card,p,...clock.slice(1)),condition:block.match(/\b(Tapeta|Dirt|Turf|Outer Turf|Inner Turf)\s+(Fast|Sloppy|Good|Firm|Muddy|Soft|Yielding)\b/i)?.[0]})
}

export function parseDRF(text,card,p){
 if(!text.includes(dateLabel(card.date))||!text.toLowerCase().includes(p.track.toLowerCase())||!text.includes('Daily Racing Form'))return {issue:'Card date unconfirmed'}
 const row=new RegExp('\\bR\\s*'+p.number+'\\s+\\d{1,2}:\\d\\d[ap]\\b','i')
 const i=text.search(row)
 if(i<0)return {issue:'Race unavailable'}
 const part=text.slice(i).replace(row,'').split(/\bR\s*\d+\s+\d\d?:\d\d[ap]\b|Surface:\s*D dirt|Other tracks today/i)[0]
 const count=Number(part.match(/(\d+) starters\b/i)?.[1])
 if(!/\bFinal\b/i.test(part.slice(0,180))||!count)return {issue:'Waiting for final result'}
 if(bad.test(part))return {issue:'Stewards’ review needed',hold:true}
 const body=part.split(/Race chart|Fin\s+#/i).at(-1)
 let cursor=-1
 const order=['1st','2nd','3rd'].map(rank=>{
  const m=new RegExp('\\b'+rank+'\\s+(\\d{1,2}[A-Z]?)\\s+(?:'+rank+'\\s+)?','i').exec(body)
  if(!m||m.index<=cursor)return null
  cursor=m.index
  const h=card.runners.find(x=>x.program===m[1])
  return h&&new RegExp('^'+label(h)+'\\b','i').test(body.slice(m.index+m[0].length))?h.program:null
 })
 const other=(part.split(/Also ran:\s*/i)[1]||'').split(/Scratched:|Surface:|Other tracks|Source:|Entries, results/i)[0].trim()
 const rest=other?other.split(/\s*,\s*/).map(x=>byName(card,x)):[]
 const scratches=(part.split(/Scratched:\s*/i)[1]||'').split(/Surface:|Other tracks|Source:/i)[0].split(/\s*,\s*/).map(s=>byName(card,s)).filter(Boolean)
 if(rest.length+3!==count)return {issue:'Runner count incomplete'}
 return verified(card,order,rest,{scratches,condition:part.match(/starters\s*·\s*(Fast|Sloppy|Good|Firm|Muddy|Soft|Yielding)\b/i)?.[1]})
}
export function parseChanges(text,card,p){
 if(!text.includes('SCRATCHES AND CHANGES')||!text.toLowerCase().includes(p.track.toLowerCase()))return {issue:'Change sheet unavailable'}
 const updated=text.match(/Updated:\s*([A-Za-z]+\s+\d{1,2},\s+\d\d?:\d\d\s*[AP]M ET)/i)?.[1]
 if(updated&&!updated.includes(dateLabel(card.date,false)+','))return {issue:'Old change sheet'}
 const condition=text.match(/Current Track Conditions:\s*([^|]{0,100}?)\s*Updated:/i)?.[1]?.trim()
 const body=text.split(new RegExp('\\bRace\\s+0?'+card.number+'\\b','i'))[1]?.split(/\bRace \d+|Proprietary|\[ Home/i)[0]||''
 const scratches=[],outside=[],rider=[]
 for(const m of body.matchAll(/#\s*(\d{1,2}[A-Z]?)\s+([^:#]{1,65}):\s*Scratched\b/gi)){
  if(!card.runners.some(h=>h.program===m[1])){outside.push(m[1]);continue}
  if(!byName(card,m[2],m[1]))return {issue:'Scratch and roster differ',hold:true}
  if(!scratches.includes(m[1]))scratches.push(m[1])
 }
 for(const m of body.matchAll(/#\s*(\d{1,2}[A-Z]?)\s+([^:#]{1,65}):\s*((?:Jockey|Weight|Equipment|Blinkers)\s*-\s*[^#]{1,110}?|First Start Since Reported as Gelding)(?=\s+\d\d?:\d\d|\s+Reported at|\s*#|$)/gi)){
  if(byName(card,m[2],m[1]))rider.push('#'+m[1]+' '+m[3].trim())
 }
 const changes=Array.from(body.matchAll(/(?:Distance|Course|Surface|Track Condition)\s*-\s*[^#]{1,95}?\s+changed to\s+[^#]{1,95}?(?=\s+\d\d?:\d\d|\s+Reported at|\s*#|$)/gi),x=>x[0].trim()).slice(-4)
 if(!updated&&!scratches.length&&!changes.length&&!condition&&!rider.length)return {issue:'No dated update'}
 if(!updated&&!scratches.length&&changes.length&&!card.runners.some(h=>new RegExp('#\\s*'+h.program+'\\s+'+label(h)+'\\b','i').test(text)))return {issue:'Change sheet date unconfirmed'}
 return {scratches,changes,condition,updated,outside,rider}
}
export function parsePalermo(text,card,p){
 const date=card.date.split('-').reverse().join('-')
 const first=text.split(date+' - Borrados')[1]?.split(/Reuni.n Nro|Cambios de Monta/)[0]
 if(!first)return {issue:'Waiting for host withdrawals'}
 const scratches=card.runners.filter(h=>new RegExp('\\b'+p.number+'\\s+'+h.program+'\\s+'+label(h)+'\\b','i').test(first)).map(h=>h.program)
 return {scratches,host:'Palermo R'+p.number}
}
export function parseProgram(text,card,p){
 if(!text.includes(card.date.split('-').reverse().join('/'))||!text.includes('Palermo'))return {issue:'Host card not available'}
 const matched=card.runners.filter(h=>new RegExp('\\b'+h.program+'\\s+'+label(h)+'\\b','i').test(text))
 if(matched.length<3)return {issue:'Check host program'}
 return {host:'Palermo R'+p.number,roster:matched.length}
}
export function parseEntries(text,card,p){
 const [year,mo,day]=card.date.split('-')
 const clock=new RegExp(escaped(p.track)+'\\s+0?'+(+mo)+'/0?'+(+day)+'/'+year+'\\s+Race\\s+0?'+p.number+'\\s+Post Time:\\s*(\\d\\d?):(\\d\\d)(?:\\s*([ap])m\\b)?','i').exec(text)
 if(!clock)return {issue:'Program date or race unavailable'}
 const names=[...text.matchAll(/Program:\s*(\d{1,2}[A-Z]?)\s+Post:\s*\S+\s+Odds:\s*\S+\s+(.{1,72}?)\s+Jockey:/gi)]
 const matched=names.filter(m=>byName(card,m[2],m[1])).map(m=>m[1])
 if(matched.length<Math.min(3,card.runners.length))return {issue:'Verify published program',hold:names.length>0}
 const unmatched=names.filter(m=>!byName(card,m[2],m[1])&&!card.withdrawn?.includes(m[1])).map(m=>m[1])
 const missing=card.runners.filter(h=>!h.scratched&&!matched.includes(h.program)).map(h=>h.program)
 return {unmatched,missing,count:matched.length,programPost:timeFor(card,p,...clock.slice(1))}
}
export const parsers={entries:parseEntries,nyra:parseNYRA,equibase:parseEquibase,changes:parseChanges,drf:parseDRF,palermo:parsePalermo,program:parseProgram}

