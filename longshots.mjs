// Prospective research only. No outcome fields enter these functions.
import {gross, implied, norm, softmax, mean} from './engine/math.mjs'
import {visible} from './engine/sources.mjs'
export const version='ABC-1.0'
const bounded=(x,n)=>Math.min(n,Math.max(-n,x))
const round=x=>+x.toFixed(6)
const median=a=>{const b=[...a].sort((x,y)=>x-y);return mean(b.slice((b.length-1)>>1,(b.length>>1)+1))}
const figures=s=>/^\d{1,3}(?:\s+\d{1,3}){0,2}$/.test(s)&&s.split(/\s+/).every(x=>+x<=150)?s.split(/\s+/).map(Number):[]
// Require explicit figure labels or a dedicated cell. Never infer a speed from a program number.
export function evidence(row){
 const cells=[...row.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)].map(m=>[m[1],visible(m[2])])
 const speed=cells.find(([k])=>/col-beyer/i.test(k))?.[1]
 const inline=visible(row).match(/\bBeyers?\s*:?\s*(\d{1,3}(?:\s+\d{1,3}){0,2})\b/i)?.[1]
 const staff=[]
 for(const [,s] of cells){
  const m=s.match(/([\d,]+)\s*·?\s*(\d{1,3})%\s*·?\s*(\d{1,3})%\s*ITM\b/i)
  if(m){const n=Number(m[1].replaceAll(',',''));staff.push(n>0&&n<=100000&&+m[2]<=+m[3]&&+m[3]<=100?[n,+m[2],+m[3]]:null)}
 }
 return {speed:figures(speed||'').length?figures(speed):figures(inline||''),staff:staff.length===2?staff:[]}
}
export const band=o=>o<5?'under 5':o<6?'5–<6':o<10?'6–<10':o<20?'10–<20':o<30?'20–<30':o<50?'30–<50':'50+'
export function compare(v,active,discipline){
 const market=implied(v.field.map(h=>h[2]))
 const flat=discipline==='flat_thoroughbred'
 const rows=v.field.map(([id,,quote],i)=>{
  const h=active.find(x=>x.program===id),e=flat?h?.evidence:null
  const speed=e?.speed||[],staff=e?.staff||[]
  const odds=round(gross(quote)-1)
  return {id,odds,band:band(odds),speed,staff,market:round(market[i]),
   typical:speed.length>=2?median(speed):null}
 })
 const usable=rows.filter(x=>x.typical!=null)
 const ok=usable.length>=Math.max(3,Math.ceil(.7*rows.length))
 const center=ok?median(usable.map(x=>x.typical)):0
 const spread=ok?Math.max(6,1.4826*median(usable.map(x=>Math.abs(x.typical-center)))):1
 // Staff win rates shrink toward a field reference. ITM is not independent of wins.
 const staffMeans=[0,1].map(k=>{
  const rates=rows.flatMap(x=>x.staff[k]?[x.staff[k][1]]:[])
  return rates.length>=Math.max(3,Math.ceil(.7*rows.length))?median(rates):null
 })
 const signals=rows.map(x=>{
  const support=staffMeans.map((avg,k)=>{
   const pair=x.staff[k]
   if(avg==null||!pair)return 0
   return bounded((pair[1]-avg)/6*pair[0]/(pair[0]+100),2)
  })
  const rated=ok&&x.typical!=null
  const strength=rated?bounded((x.typical-center)/spread,2):0
  const range=rated?Math.max(...x.speed)-Math.min(...x.speed):0
  const peak=rated?bounded((Math.max(...x.speed)-center)/spread,2):0
  x.signals={speed:round(strength),jockey:round(support[0]),trainer:round(support[1]),range}
  x.quality=rated?'form':support.some(Boolean)?'connections only':'price only'
  x.corroborated=rated&&strength>=.45&&Math.max(...support)>=.4
  return .64*strength+.16*peak-.12*Math.min(range/spread,2)+.15*support[0]+.2*support[1]
 })
 const independent=softmax(signals)
 const mixed=norm(rows.map((x,i)=>{
  // Penalize inflated long prices. Limit influence of incomplete form.
  const weight=x.quality==='form'?.35:x.quality==='connections only'?.08:0
  return market[i]**1.09*Math.exp(weight*bounded(Math.log(independent[i]/market[i]),1.9))
 }))
 rows.forEach((x,i)=>{
  x.formShare=ok&&x.typical!=null?round(independent[i]):null
  x.proxy=round(mixed[i])
  x.breakEven=round(1/(1+x.odds))
  x.index=round(mixed[i]*(1+x.odds))
  // Less than unit payout elasticity limits the influence of extreme quotes.
  x.score=round(mixed[i]*(1+x.odds)**.86)
 })
 const rank=(a,b)=>b.score-a.score||b.proxy-a.proxy||a.id.localeCompare(b.id,'en',{numeric:true})
 const eligible=rows.filter(x=>x.odds>=5).sort(rank)
 const lead=rows.find(x=>x.id===v.picks[0])
 const switchTo=eligible.find(x=>x.id!==lead.id&&x.corroborated&&x.formShare>x.breakEven&&
   x.index>Math.max(1.10,lead.index+.10)&&x.proxy>=.35*lead.proxy)
 const B=switchTo?[switchTo.id,...v.picks.filter(p=>p!==switchTo.id)].slice(0,3):[...v.picks]
 const priority=eligible.filter(x=>x.odds>=6)
 const C=[...priority,...eligible.filter(x=>x.odds<6)].slice(0,3).map(x=>x.id)
 return {version,discipline:discipline||'other',A:[...v.picks],B,C,
   reasonB:switchTo?'corroborated switch':ok?'retain baseline':'insufficient form',
   reasonC:!C.length?'no qualifying runner':priority.length?'6+ preferred':'5+ fallback',
   formCoverage:usable.length,rows}
}
