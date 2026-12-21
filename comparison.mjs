import {calibration,validControls,labLines} from './research.mjs'
import {ticket,labels,aggregate,money,total} from './paper.mjs'
import {version} from './longshots.mjs'
const arms=['A','C'],keys=Object.keys(labels)
const safe=s=>String(s??'').replace(/[^\p{L}\p{N} .,'()#’/–-]/gu,' ').slice(0,110)
const time=s=>new Date(s).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})
const equivalent=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i])
function variant(r,v,picks){
 if(!picks.length)return null
 let race=r
 if(r.chart){
  // A supplemental chart may only attest to A's starters, not all runners.
  const x=r.results.at(-1)
  const known=new Set([...x.picks,...x.finish,...(x.scratches||[]),...(r.confirmedField||[]),...(x.confirmedStarters||[])])
  if(!known.has(picks[0]))race={...r,state:'Pending'}
  else if(picks.some(id=>!known.has(id))&&!picks.some(id=>x.scratches?.includes(id))){
   race={...r,results:[{...x,prices:{...x.prices,tri:null}}]}
  }
 }
 return ticket({...race,versions:[{...v,picks,wps:picks[0]}]},true)
}
function raceStarted(r,v,id){
 const x=r.results.at(-1)
 return v.field.some(h=>h[0]===id)&&(!r.chart||[...x.picks,...x.finish,...(r.confirmedField||[]),...(x.confirmedStarters||[])].includes(id))
}
export function records(races){
 const rows=[]
 for(const r of races){
  const v=r.versions.at(-1),abc=v?.abc
  if(![version,'ABC-1.0'].includes(abc?.version)||!equivalent(abc.A,v.picks)||!v.at||
    !(Date.parse(v.at)<Date.parse(v.post))||r.state==='Missed'||r.state==='Pass')continue
  const field=new Map(v.field.map(([id,name,price])=>[id,'#'+id+' '+safe(name)+' ('+safe(price)+')']))
  const row={id:r.id,date:r.date,post:r.post,track:r.track,number:r.number,kind:v.kind,at:v.at,
    discipline:abc.discipline,reasonC:abc.reasonC}
  for(const arm of arms){
   const ids=abc[arm],t=variant(r,v,ids)
   const parts=t?.parts||{}
   const leader=abc.rows.find(x=>x.id===ids[0])
   const d={ids,band:leader?.band,names:ids.map(x=>field.get(x)),quality:leader?.quality,parts}
   if(t&&r.state==='Scored'&&!r.blocked&&!r.correction&&r.results.length){
    const x=r.results.at(-1)
    if(!x.scratches?.includes(ids[0])&&raceStarted(r,v,ids[0])){
     const pos=x.finish.indexOf(ids[0])
     d.win=pos===0;d.place=pos===0||pos===1;d.show=pos>=0
    }
   }
   row[arm]=d
  }
  if(validControls(v)){
   row.topTie=v.research.topTie
   for(const id of ['price','tie','reverse']){
    const ids=v.research[id]
    row[id]={ids,parts:variant(r,v,ids)?.parts||{}}
   }
  }
  if(r.state==='Scored'&&r.score&&row.A.win!=null&&!r.chart)row.originalCalibration=calibration(v)
  rows.push(row)
 }
 return rows.sort((a,b)=>Date.parse(a.post)-Date.parse(b.post)||a.id.localeCompare(b.id))
}
const full=(row,a,k)=>row[a].parts[k]?.every(l=>['hit','miss'].includes(l.status))
export function compareBooks(rows){
 const books={}
 for(const group of ['all','AC']){
  const members=arms,pool=rows
  const match=(r,test)=>group==='all'||members.every(test)
  const scored=pool.filter(r=>match(r,a=>r[a].win!=null))
  const table={}
  for(const a of members){
   const scoped=scored.filter(r=>r[a].win!=null)
   const stats={n:scoped.length}
   for(const metric of ['win','place','show'])stats[metric]=scoped.filter(r=>r[a][metric]).length
   table[a]={stats}
   for(const k of keys){
    const items=pool.filter(r=>match(r,m=>full(r,m,k))).map(r=>r[a].parts[k]).filter(Boolean)
    const closed=items.filter(p=>p.every(l=>l.status!=='pending'))
    const b=aggregate(closed)
    b.pending=aggregate(items).pending
    b.eligible=items.length
    b.open=items.length-closed.length
    const largest=closed.map(total).reduce((best,t)=>t.gross>best.gross?t:best,{gross:0,net:0})
    b.withoutLargest=b.net-largest.net
    table[a][k]=b
   }
  }
  books[group]=table
 }
 return books
}
function summaryLines(rows,groups){
 const books=compareBooks(rows)
 const lines=['|Sample|Model|Wins / graded|Top 2|Top 3|','|---|---|---|---|---|']
 for(const g of groups)for(const [a,{stats:s}] of Object.entries(books[g]))
  lines.push('|'+[g,a,s.n?s.win+'/'+s.n+' ('+(100*s.win/s.n).toFixed(1)+'%)':'—',s.place,s.show].join('|')+'|')
 lines.push('','|Sample|Strategy|Model|Closed|Hits|Profitable|Risk|Gross|Net|ROI|Drawdown|Net ex largest payout ticket|Refunds|Open|','|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
 for(const g of groups)for(const k of keys)for(const [a,b] of Object.entries(books[g])){
  const s=b[k]
  lines.push('|'+[g,labels[k],a,s.count,s.hits,s.profitable,money(s.stake),money(s.gross),money(s.net),s.roi==null?'—':s.roi.toFixed(2)+'%',money(s.drawdown),money(s.withoutLargest),money(s.refund),s.open].join('|')+'|')
 }
 return lines
}
export function comparisonLines(rows,detail=true){
 const lines=['','## A and C paper trial · '+version,'',
  'A original · C longshots only. Prices are pre-race quotes. Form signals are experimental. No qualifying horse means no action. Short C lists skip both box strategies.',
  '',rows.length+' snapshots · '+rows.filter(r=>!r.C.ids.length).length+' C passes · '+rows.filter(r=>r.C.ids.length===3).length+' C boxes available.',
  '','All uses each model’s closed tickets. AC includes only full tickets on identical races for each strategy. Accuracy requires a confirmed start. Open tickets are omitted from net. Partial refunds count only in all.','','']
 if(detail){
  lines.push('|Post ET|Race|Board|A original|C longshots|Evidence for C leader|','|---|---|---|---|---|---|')
  for(const r of rows)lines.push('|'+[time(r.post),safe(r.track)+' R'+r.number,safe(r.kind)+' '+(r.at?new Date(r.at).toLocaleDateString('en-US',{timeZone:'America/New_York',month:'numeric',day:'numeric'})+' ':'')+time(r.at),...arms.map(a=>r[a].names.join(' / ')||'Pass'),r.C.quality||'—'].join('|')+'|')
  lines.push('')
 }
 for(const discipline of [...new Set(rows.map(r=>r.discipline))]){
  const sub=rows.filter(r=>r.discipline===discipline)
  lines.push('','### '+safe(discipline),'',...summaryLines(sub,['all','AC']),...labLines(sub),'',
   '#### First pick by pre-race price · win only','',
   '|Model|Odds to 1|Selected|Wins / graded|Risk|Gross|Net|ROI|','|---|---|---|---|---|---|---|---|')
  for(const a of arms)for(const band of ['under 5','5–<6','6–<10','10–<20','20–<30','30–<50','50+']){
   const entries=sub.map(r=>r[a]).filter(x=>x.band===band)
   if(!entries.length)continue
   const s=aggregate(entries.map(x=>x.parts.win).filter(p=>p?.every(l=>['hit','miss'].includes(l.status))))
   const graded=entries.filter(x=>x.win!=null)
   lines.push('|'+[a,band,entries.length,graded.filter(x=>x.win).length+'/'+graded.length,money(s.stake),money(s.gross),money(s.net),s.roi==null?'—':s.roi.toFixed(2)+'%'].join('|')+'|')
  }
 }
 return lines
}
