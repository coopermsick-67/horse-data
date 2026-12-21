import {controls} from './research.mjs'
import {compare} from './longshots.mjs'
import {DatabaseSync} from 'node:sqlite'
import {forecast} from './engine/forecast.mjs'
import {check,stamp} from './engine/math.mjs'
const et=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'})
export const day=t=>et.format(new Date(t))
export const iso=t=>new Date(t).toISOString()
const numbers=a=>Array.isArray(a)&&a.every(x=>typeof x==='string'&&/^[1-9]\d?[A-Z]?$/.test(x))&&new Set(a).size===a.length
const match=(a,b)=>a.every((v,i)=>v===b[i])
export const key=r=>JSON.stringify([r.source,r.date,r.trackId,r.number])
function predict(r,t){
 check(r.complete===true&&r.scratchesChecked===true,r.reason||'Incomplete field or unconfirmed scratch check')
 const active=r.runners.filter(h=>!h.scratched)
 check(active.length>=3,'Fewer than three starters')
 const cutoff=iso(t),observed=r.observed||cutoff
 if(r.kind==='live')check(r.observed&&t-stamp(observed)<=120000,'Stale or untimed odds')
 const card={track:r.track,number:r.number,date:r.date,jurisdiction:r.trackId,post:r.post,
  cutoff,observed,kind:r.kind,discipline:r.discipline||'other',surface:r.surface,
  complete:true,scratchesChecked:true,showPool:r.showPool,oddsSource:'feed',
  sources:[{id:'feed',ref:r.url||r.source,collected:cutoff,status:'user',covers:'Published field, scratches and indicated prices'}],
  runners:r.runners.map(h=>({program:h.program,name:h.name,odds:h.scratched?undefined:h.odds,source:'feed',scratched:h.scratched,
   past:h.past?.map(p=>({...p,source:'feed'}))}))}
 const out=forecast(card,t)
 check(out.orders?.length||out.wps?.topThree?.length,out.reasons.join(' ')||'No supported ranking')
 const rows=out.wps.topThree.length?out.wps.topThree:out.orders[0].order.map(p=>out.fieldAnalysis.find(h=>h.program===p))
 const picks=rows.map(h=>h.program)
 const snapshot={at:cutoff,post:r.post,kind:r.kind,source:r.source,observed,model:out.wps.model||out.model,
  picks,names:rows.map(h=>h.name),field:active.map(h=>[h.program,h.name,h.odds]),surface:r.surface,
  wps:out.wps.pick?.program||null,tie:out.wps.status==='tie'||out.tiedBest,
  pool:out.wps.diagnostics.showPool,prob:rows.map(h=>[h.win,h.place,h.show])}
 if(r.date>='2026-12-21'){
  try{snapshot.abc=compare(snapshot,active,r.discipline)}
  catch{snapshot.experimentError='Invalid experimental inputs'}
 }
 if(snapshot.abc){try{snapshot.research=controls(snapshot)}catch{snapshot.researchError=true}}
 return snapshot
}
export function score(p,result){
 const actual=result.finish
 const hit=p.picks.filter(n=>actual.includes(n)).length
 const i=actual.indexOf(p.picks[0]),w=actual.indexOf(p.wps)
 return {win:i===0,place:i===0||i===1,show:i>=0,covered:p.picks.includes(actual[0]),hits:hit,
  pair:match(p.picks.slice(0,2),actual),box:hit===3,exact:match(p.picks,actual),
  wps:p.wps?{win:w===0,place:w===0||w===1,show:w>=0}:null}
}
export function apply(old,r,t){
 check(typeof r.track==='string'&&r.track.trim()&&typeof r.trackId==='string'&&r.trackId&&Number.isInteger(r.number)&&r.number>0&&r.number<100,'Bad race identity')
 const at=iso(t),post=stamp(r.post)
 check(Math.abs(stamp(r.date+'T12:00Z')-post)<36*3600000,'Invalid meeting date')
 const a=old?structuredClone(old):{id:key(r),date:r.date,track:r.track,trackId:r.trackId,source:r.source,number:r.number,versions:[],results:[],firstPost:r.post}
 check(a.id===key(r)&&a.track===r.track,'Conflicting identity')
 if(a.checked&&stamp(a.checked)>t)throw Error('Clock went backwards')
 const p=a.versions.at(-1)
 if(a.closed&&r.status==='open')return a
 if(a.results.length&&r.status==='pending')return a
 Object.assign(a,{post:r.post,checked:at,url:r.url,surface:r.surface||a.surface,note:r.note||a.note,reason:r.reason||'',score:null})
 if(r.status!=='open'||t>=Math.min(post,stamp(a.firstPost))-60000)a.closed=true
 if(r.status==='cancelled'){a.state='Cancelled';return a}
 if(r.status==='review'){a.state='Review';return a}
 if(r.status==='final'){
  if(a.state==='Cancelled'){a.correction=true}
  if(!numbers(r.finish)||r.finish.length!==3||r.disputed){a.state='Review';a.reason='Unclear podium or inquiry';return a}
  const result={finish:r.finish,off:r.off,scratches:r.scratches||[],starters:r.starters,prices:r.prices,at}
  const prev=a.results.at(-1)
  if(!prev||JSON.stringify({...prev,at})!==JSON.stringify(result))a.results.push(structuredClone(result))
  const hold=msg=>{a.state='Review';a.reason=msg;return a}
  if(!p){a.state='Missed';a.reason='No pre-race forecast';return a}
  if(prev&&!match(prev.finish,r.finish)||a.correction){a.correction=true;return hold('Conflicting published finishes')}
  if(t<post&&!r.off||r.off&&(stamp(r.off)>t||stamp(r.off)<=stamp(p.at))||post<=stamp(p.at))return hold('Check post or off time')
  const field=p.field.map(h=>h[0])
  if(!numbers(result.scratches)||result.scratches.some(n=>field.includes(n))||!r.finish.every(n=>field.includes(n)))return hold('Field changed after forecast')
  if(r.starters!=null&&r.starters!==field.length)return hold('Starter count changed')
  if(r.surface&&p.surface&&p.surface!==r.surface)return hold('Surface changed')
  if(r.finishNames&&r.finishNames.some((name,i)=>name.toLowerCase()!==p.field.find(h=>h[0]===r.finish[i])[1].toLowerCase()))return hold('Horse identity mismatch')
  if(a.blocked)return hold('Last pre-race check incomplete')
  a.score=score(p,result);a.state='Scored';return a
 }
 if(a.closed){a.state=p?'Pending':'Missed';return a}
 try{
  const v=predict(r,t)
  const sig=x=>JSON.stringify([x.field,x.post,x.surface,x.kind,x.picks,x.wps,x.pool,x.abc,x.experimentError,x.research,x.researchError])
  if(!p||sig(v)!==sig(p))a.versions.push(v)
  a.state='Forecast';a.blocked=false;a.reason=''
 }catch(e){a.state='Pass';a.reason=e.message;a.blocked=true}
 return a
}
export function summary(races){
 const scored=races.filter(a=>a.state==='Scored'&&a.score)
 const stats={total:races.length,forecast:races.filter(r=>r.versions.length).length,scored:scored.length}
 for(const k of ['win','place','show','pair','exact','box','covered','hits'])stats[k]=scored.reduce((s,a)=>s+Number(a.score[k]),0)
 return stats
}
export function journal(file){
 const db=new DatabaseSync(file)
 db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS races(id TEXT PRIMARY KEY,date TEXT,body TEXT); CREATE INDEX IF NOT EXISTS dates ON races(date); CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY,body TEXT)')
 const parse=x=>x?JSON.parse(x.body):null
 return {
  close:()=>db.close(),
  restore(rows){
   const put=db.prepare('INSERT INTO races VALUES(?,?,?)')
   for(const r of rows){check(r.id===key(r),'Snapshot identity mismatch');put.run(r.id,r.date,JSON.stringify(r))}
  },
  save(r,t){
   db.exec('BEGIN IMMEDIATE')
   try{
    const old=parse(db.prepare('SELECT body FROM races WHERE id=?').get(key(r)))
    const next=apply(old,r,t)
    db.prepare('INSERT OR REPLACE INTO races VALUES(?,?,?)').run(next.id,next.date,JSON.stringify(next))
    db.exec('COMMIT');return next
   }catch(e){db.exec('ROLLBACK');throw e}
  },
  rows(date){return db.prepare('SELECT body FROM races WHERE date=? ORDER BY json_extract(body,\'$.post\')').all(date).map(parse)},
  dates(){return db.prepare('SELECT DISTINCT date FROM races ORDER BY date DESC').all().map(x=>x.date)},
  totals(){return db.prepare("SELECT json_extract(body,'$.track') track,count(*) total,count(json_extract(body,'$.score')) scored,sum(json_extract(body,'$.score.win')) wins,sum(json_extract(body,'$.score.show')) shows,sum(json_extract(body,'$.score.exact')) exact FROM races GROUP BY 1 ORDER BY 3 DESC").all()},
  log(data){db.prepare('INSERT INTO runs(body) VALUES(?)').run(JSON.stringify(data));db.exec('DELETE FROM runs WHERE id<=(SELECT max(id)-1000 FROM runs)')},
  last(){return parse(db.prepare('SELECT body FROM runs ORDER BY id DESC LIMIT 1').get())}
 }
}

