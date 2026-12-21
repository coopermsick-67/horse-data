import {evidence} from './longshots.mjs'
import {readPrices,ticket} from './paper.mjs'
import {visible} from './engine/sources.mjs'
import {day,iso} from './journal.mjs'
import {check} from './engine/math.mjs'
const base='https://turfarchive.com'
const toET=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23',minute:'2-digit'})
export function postTime(date,h,m,ap){
 const hour=+h%12+(ap.toLowerCase()==='p'?12:0),hh=String(hour).padStart(2,'0')+':'+m
 const matches=[4,5].map(offset=>Date.parse(date+'T'+hh+':00-0'+offset+':00')).filter(t=>Number.isFinite(t)&&toET.format(t)===hh)
 check(matches.length===1,'Ambiguous Eastern post')
 return iso(matches[0])
}
export function discover(html,date){
 const ids=[...new Set([...html.matchAll(/href=["'](?:https:\/\/turfarchive\.com)?\/tracks\/([a-z0-9-]+)\/(\d{4}-\d\d-\d\d)\//gi)].filter(x=>x[2]===date).map(x=>x[1]))]
 check(ids.length>0,'No dated track links found in daily index')
 return ids
}
const urlFor=(id,date)=>base+'/tracks/'+id+'/'+date+'/'
const clean=x=>visible(x||'').trim()
const getName=row=>clean(row.match(/class=["']h-name(?: [^"']*)?["'][^>]*>([\s\S]*?)<\/div>/i)?.[1])
const program=row=>clean(row.match(/class=["']col-pgm[^"']*["'][^>]*>([\s\S]*?)<\/td>/i)?.[1]).match(/^(\d{1,2}[A-Z]?)\b/i)?.[1]
export function parseCard(html,trackId,date){
 const dateLabel=new Date(date+'T12:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'})
 const title=clean(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1])
 const track=title.replace(/\s+(?:Entries|Results).*$/i,'')
 check(track&&clean(html).includes(dateLabel)&&html.includes('Daily Racing Form'),'Missing date, track or attribution')
 const scratchText=clean(html.match(/<dt>Scratched<\/dt>\s*<dd>([\s\S]*?)<\/dd>/i)?.[1])
 const races=[]
 for(const [,tag,num,part] of html.matchAll(/<section\b([^>]*\bid="race-(\d+)"[^>]*)>([\s\S]*?)<\/section>/gi)){
  const attr=k=>tag.match(new RegExp('data-'+k+'="([^"]*)"'))?.[1]
  if(attr('t')&&attr('t')!==trackId)continue
  const clock=/class="rc-time"[^>]*>\s*(\d{1,2}):(\d\d)([ap])/i.exec(part)
  if(!clock)continue
  const r={source:'Turf Archive',url:urlFor(trackId,date)+'#race-'+num,date,track,trackId,number:+num,
    post:postTime(date,...clock.slice(1)),surface:attr('s'),kind:'morning_line',status:'open'}
  const rows=[...part.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)].map(m=>m[0]).filter(x=>/<td\b/i.test(x)&&x.includes('col-pgm'))
  const text=clean(part),header=clean(part.split('</summary>')[0])
  const marked=[...scratchText.matchAll(/\bR\s*(\d+)\s*#\s*(\d+[A-Z]?)/gi)].filter(m=>+m[1]===+num).map(m=>m[2])
  const reserves=rows.filter(row=>/\b(?:ae|mto)\b/i.test(clean(row.split('class="h-sub"')[0]))||/\b(?:ae|mto)\b/i.test(row.split('>')[0]))
  const final=rows.filter(x=>x.includes('col-fin'))
  if(/cancelled|canceled|no contest/i.test(header))r.status='cancelled'
  else if(/dead[- ]?heat|inquiry|unofficial|objection|disqualifi|\bDQ\b/i.test(text)){r.status='review';r.reason='Stewards or special finish'}
  else if(final.length||/\bFinal\b/.test(header)){
   if(/\bFinal\b/.test(header)&&final.length===3&&final.every((x,i)=>clean(x).startsWith(['1st','2nd','3rd'][i]))){
    r.status='final';r.finish=final.map(program);r.finishNames=final.map(getName);r.scratches=marked
    r.prices=readPrices(part,final,r)
    r.starters=+(text.match(/(\d+) starters?\b/i)?.[1]||attr('n'))||undefined
   }else{r.status='review';r.reason='No single final top three'}
  }else if(!['upcoming','open','scheduled'].includes(attr('st'))||/\bOff\b(?! the turf)/.test(header)){
   r.status='pending'
  }else{
   r.reserves=reserves.map(program).filter(Boolean)
   r.runners=rows.filter(x=>!reserves.includes(x)).map(row=>({program:program(row),name:getName(row),evidence:evidence(row),
    odds:clean(row.match(/<td[^>]*class="[^"]*col-ml[^"]*"[^>]*>([\s\S]*?)<\/td>/i)?.[1]).replace(/\s/g,''),
    scratched:marked.includes(program(row))||/\b(?:scr|scratched|scratch)\b/i.test(row.split('>')[0])||/\bSCR\b/i.test(clean(row))})).filter(h=>!h.scratched||h.program)
   const listed=r.runners.filter(h=>!h.scratched).length
   r.complete=listed===Number(attr('n'))&&r.runners.every(h=>h.program&&h.name)
   r.scratchesChecked=/no scratches reported/i.test(scratchText)||/R\s*\d+\s+(?:#\s*\d+|[a-z])/i.test(scratchText)
   if(r.reserves.length)r.note='Also eligible or main-track only · '+r.reserves.join(', ')
   if(!r.complete||!r.scratchesChecked)r.reason='Listed '+attr('n')+', read '+r.runners.length+', active '+r.runners.filter(h=>!h.scratched).length+', missing names '+r.runners.filter(h=>!h.name).length+', scratches '+(r.scratchesChecked?'checked':'unconfirmed')
   r.discipline=/\b(?:QH|quarter horse|jumps|steeplechase|hurdle)\b|\b\d{3,4}\s*(?:y|yds|yards)\b/i.test(header)||/los-alamitos/.test(trackId)?'other':'flat_thoroughbred'
  }
  races.push(r)
 }
 check(races.length&&new Set(races.map(x=>x.number)).size===races.length,'No unique race blocks')
 const expected=Number(clean(html).match(/\b(\d+) races\b/i)?.[1])
 return {races,expected:expected||races.length}
}
async function get(url,headers={}){
 const res=await fetch(url,{signal:AbortSignal.timeout(9000),redirect:'error',headers:{'User-Agent':'MAC-Equine-Journal/2.1 (private race research)',...headers}})
 if(!res.ok)throw Error('HTTP '+res.status)
 let n=0;const data=[]
 for await(const buf of res.body){n+=buf.length;check(n<=6000000,'Provider response too large');data.push(buf)}
 return Buffer.concat(data).toString()
}
export async function refresh(db,{read=get,clock=Date.now,config={},pause=ms=>new Promise(ok=>setTimeout(ok,ms))}={}){
 const start=clock(),today=day(start),yesterday=day(Date.parse(today+'T12:00Z')-86400000),tomorrow=day(Date.parse(today+'T12:00Z')+86400000)
 const report={started:iso(start),date:today,tracks:0,loaded:0,seen:0,issues:[],coverage:'Public cards only. TwinSpires availability unconfirmed.'}
 const issue=(k,e)=>report.issues.push(k+' · '+e.message.slice(0,140))
 const save=r=>{try{db.save(r,clock());report.seen++}catch(e){issue(r.track+' R'+r.number,e)}}
 if(config.url){
  try{
   const u=new URL(config.url);check(u.protocol==='https:'&&!u.username&&!u.password,'Require HTTPS')
   const data=JSON.parse(await read(u.href,{...(config.token?{Authorization:'Bearer '+config.token}:{})}))
   check(Array.isArray(data.races)&&data.races.length<=3000,'Invalid authorized feed')
   report.coverage='Configured feed · confirm coverage with provider'
   for(const r of data.races){
    if(![today,yesterday,tomorrow].includes(r.date)||!['open','pending','review','cancelled','final'].includes(r.status))continue
    save({...r,source:'Authorized',url:u.origin})
   }
   report.tracks=report.loaded=new Set(data.races.map(r=>r.trackId)).size
  }catch(e){issue('Configured feed',Error('Feed request or validation failed'))}
 }else{
  const plans=new Map()
  const add=(d,id)=>{if(/^[a-z0-9-]+$/.test(id))plans.set(d+'/'+id,[d,id])}
  const hour=Number(toET.format(start).slice(0,2))
  for(const d of [today,...(hour>=20?[tomorrow]:[])]){
   try{
    let ids
    if(d===today){
     const index=await read(base+'/entries/')
     try{ids=discover(index,d)}catch{ids=discover(await read(base+'/entries/'+d+'/'),d)}
    }else ids=discover(await read(base+'/entries/'+d+'/'),d)
    ids.forEach(id=>add(d,id))
   }catch(e){issue(d,e)}
  }
  // Revisit overnight charts and unresolved tickets without changing the race day.
  const retry=hour===7||hour===11||hour===17||hour===23
  const older=retry?db.dates().filter(d=>d<yesterday&&d>=day(Date.parse(today+'T12:00Z')-7*86400000)):[]
  for(const d of [today,yesterday,...older]){
   for(const race of db.rows(d)){
    if(race.source!=='Turf Archive')continue
    const unpaid=(ticket(race)?.parts.combined.some(l=>l.status==='pending')??false)
    const last=d===yesterday
    if(d===today || (last&&hour<12&&(unpaid||!race.results.length)) || (retry&&unpaid))add(d,race.trackId)
   }
  }
  report.tracks=plans.size
  for(const [date,id] of plans.values()){
   try{
    await pause(450)
    const {races,expected}=parseCard(await read(urlFor(id,date)),id,date)
    if(races.length!==expected)issue(id,Error(races.length+' of '+expected+' races read'))
    for(const race of races)save(race)
    report.loaded++
   }catch(e){issue(id,e);if(/HTTP (429|403)/.test(e.message))break}
  }
 }
 report.finished=iso(clock());db.log(report)
 return report
}

