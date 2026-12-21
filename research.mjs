// Offline diagnostics only. Readers never infer missing forecasts from outcomes.
import {compare} from './longshots.mjs'
import {total,money,labels} from './paper.mjs'
import {implied} from './engine/math.mjs'
export const revision='C-audit-1'
const byId=(a,b)=>a.id.localeCompare(b.id,'en',{numeric:true})
export function controls(v){
 const ac=v.abc
 const price=compare({field:v.field,picks:v.picks},[],ac.discipline).C
 // Test the use of form only to break ties, never to move across prices.
 const pool=ac.rows.filter(h=>h.odds>=5)
 const priority=(a,b)=>Number(a.odds<6)-Number(b.odds<6)||a.odds-b.odds
 const tie=[...pool].sort((a,b)=>priority(a,b)||b.score-a.score||b.proxy-a.proxy||byId(a,b)).slice(0,3).map(h=>h.id)
 const reverse=[...pool].sort((a,b)=>priority(a,b)||byId(b,a)).slice(0,3).map(h=>h.id)
 return {revision,price,tie,reverse,topTie:pool.filter(h=>h.odds===pool.find(x=>x.id===price[0])?.odds).length>1}
}
export function validControls(v){
 if(v?.research?.revision!==revision||!(Date.parse(v.at)<Date.parse(v.post)))return false
 try{return JSON.stringify(controls(v))===JSON.stringify(v.research)}catch{return false}
}
const closed=p=>p?.length&&p.every(l=>l.status==='hit'||l.status==='miss')
const ids=['C','price','tie','reverse']
export function sensitivity(rows,key){
 const paired=rows.filter(r=>ids.every(id=>closed(r[id]?.parts[key])))
 return Object.fromEntries(ids.map(id=>{
  const nets=paired.map(r=>({...total(r[id].parts[key]),track:r.track}))
  const risk=nets.reduce((s,x)=>s+x.stake,0),net=nets.reduce((s,x)=>s+x.net,0)
  const largest=nets.reduce((b,x)=>x.gross>b.gross?x:b,{net:0,gross:0})
  const tracks=[...new Set(nets.map(x=>x.track))]
  const omit=tracks.length<2?[]:tracks.map(t=>nets.filter(x=>x.track!==t).reduce((n,x)=>n+x.net,0))
  return [id,{n:nets.length,hits:nets.filter(x=>x.gross>0).length,net,risk,roi:risk?net/risk*100:null,
    exLargest:net-largest.net,omitLow:omit.length?Math.min(...omit):null,omitHigh:omit.length?Math.max(...omit):null}]
 }))
}
export function diagnostics(rows){
 const eligible=rows.filter(r=>r.price&&r.C.ids.length)
 const differences=eligible.filter(r=>r.C.ids[0]!==r.price.ids[0])
 const comp=Object.fromEntries(Object.keys(labels).map(k=>[k,sensitivity(eligible,k)]))
 const clean=rows.filter(r=>r.originalCalibration)
 const brier=k=>clean.length?clean.reduce((n,r)=>n+(r.originalCalibration[k]-Number(r.A.win))**2,0)/clean.length:null
 return {snapshots:rows.length,frozen:rows.filter(r=>r.price).length,eligible:eligible.length,
   differences:differences.length,ties:eligible.filter(r=>r.topTie).length,
   comp,changed:sensitivity(differences,'win'),calibration:{n:clean.length,A:brier('p'),market:brier('market')}}
}
export function calibration(v){
 const i=v.field.findIndex(h=>h[0]===v.picks[0]),p=v.prob?.[0]?.[0]
 if(i<0||!Number.isFinite(p)||p<0||p>1)return
 return {p,market:implied(v.field.map(h=>h[2]))[i]}
}
export function labLines(rows){
 const x=diagnostics(rows),cal=x.calibration
 const lines=['','#### Model C research checks','',
 x.frozen+' of '+x.snapshots+' boards have frozen checks. '+x.differences+' of '+x.eligible+' eligible first picks differ from prices alone. '+x.ties+' have equal leading prices.',
 'These checks compare the same fully settled races. Price uses lower program numbers for ties, form tie uses C scores only at equal prices, and reverse favors higher numbers. No check replaces a live selection.',
 '','|Scenario|Active per rule|C net|Price net|Form tie net|Reverse net|C ex largest|C net range omitting one track|','|---|---|---|---|---|---|---|---|']
 for(const [k,b] of [...Object.entries(x.comp),['changed',x.changed]]){
  let s=b.C
  lines.push('|'+[labels[k]||'Win when C differs',s.n,...ids.map(id=>s.n?money(b[id].net):'—'),s.n?money(s.exLargest):'—',s.omitLow==null?'—':money(s.omitLow)+' to '+money(s.omitHigh)].join('|')+'|')
 }
 lines.push('','A first-pick Brier score on '+cal.n+' unchanged scored races · A '+(cal.A?.toFixed(4)??'—')+' · normalized market '+(cal.market?.toFixed(4)??'—')+'. Lower is better. These are binary scores for the same horse.','')
 return lines
}

// Report real runs only. Keep historical check results even if the feed goes offline.
export function checkpoint(iso,rows,previous,report){
 const time=Date.parse(iso)
 if(!(time>=Date.parse('2026-12-21T05:00Z')&&time<Date.parse('2026-12-21T13:00Z')))return null
 const raceIDs=new Set(rows.map(r=>r.id))
 const ready=rows.filter(r=>r.price&&r.reverse&&r.tie)
 const duplicates=rows.length-raceIDs.size
 const issues=ready.filter(r=>['C','price','reverse','tie'].some(id=>{
  const picks=r[id].ids
  return picks.length!==r.C.ids.length||new Set(picks).size!==picks.length
 })).length
 const changed=ready.filter(r=>r.C.ids[0]!==r.price.ids[0]).length
 const held=previous.filter(r=>r.state==='Review'||r.state==='Pending').length
 const stamp=new Date(time-5*3600000).toISOString().slice(11,19)
 return '|'+[stamp,report.loaded+'/'+report.tracks,rows.length,ready.length,duplicates,issues,changed,held,report.issues.length].join('|')+'|'
}

// Each overnight pass replays every latest board under missing or sparse inputs.
// An observed change here measures ranking instability, not win probability.
export function stress(races){
 const out={tested:0,unreproduced:0,noStaff:0,noZero:0,noLatest:0,thinStaff:0,reversed:0,fragile:0}
 for(const r of races){
  const v=r.versions.at(-1)
  if(!validControls(v))continue
  const data=v.abc.rows.map(h=>({program:h.id,evidence:{speed:h.speed,staff:h.staff}}))
  const run=(f,base=v)=>compare(base,data.map(h=>({program:h.program,evidence:f(h.evidence)})),v.abc.discipline).C
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  if(!same(run(x=>x),v.abc.C)){out.unreproduced++;continue}
  out.tested++
  const base=v.abc.C[0]
  const variants={
   noStaff:x=>({...x,staff:[]}),
   noZero:x=>({...x,speed:x.speed.filter(n=>n!==0)}),
   noLatest:x=>({...x,speed:x.speed.slice(1)}),
   thinStaff:x=>({...x,staff:x.staff.map(pair=>pair?.[0]>=100?pair:null)})
  }
  let fragile=false
  for(const [id,f] of Object.entries(variants))if(run(f)[0]!==base){out[id]++;fragile=true}
  if(fragile)out.fragile++
  if(!same(run(x=>x,{...v,field:[...v.field].reverse()}),v.abc.C))out.reversed++
 }
 return out
}
