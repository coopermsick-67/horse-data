// All amounts in integer cents. Payouts are gross, including the winning stake.
import {visible} from './engine/sources.mjs'
export const money=n=>n==null?'—':(n<0?'−':'')+'$'+(Math.abs(n)/100).toFixed(2)
const dollars=s=>{
 const m=/^\$\s*([\d,]+)(?:\.(\d{1,2}))?$/.exec(s.trim())
 if(!m||!/^([0-9]+|[0-9]{1,3}(,[0-9]{3})+)$/.test(m[1]))return null
 const n=Number(m[1].replaceAll(',',''))*100+Number((m[2]||'').padEnd(2,'0'))
 return Number.isSafeInteger(n)&&n>0?n:null
}
const base=s=>/^\d+\s*¢$/.test(s)?parseInt(s,10):dollars(s)
const field=(html,k)=>visible(html.match(new RegExp('<(?:span|div|td)\\b[^>]*class="[^"]*\\b'+k+'\\b[^"]*"[^>]*>([\\s\\S]*?)<\\/(?:span|div|td)>','i'))?.[1]?.replaceAll('&cent;','¢')||'')
const columns=['win','place','show']
const standardUS=new Set('belmont-park gulfstream-park fair-grounds oaklawn-park mahoning-valley laurel-park turfway-park remington-park los-alamitos charles-town turf-paradise tampa-bay-downs delta-downs evangeline-downs aqueduct churchill-downs keeneland santa-anita-park saratoga del-mar parx-racing pen-nat penn-national pimlico monmouth-park horseshoe-indianapolis'.split(' '))
export function readPrices(part,rows,r){
 const cells=rows.map(x=>['w','p','s'].map(k=>field(x,'pay-'+k)))
 const out={win:null,place:null,show:null,tri:null}
 const heading=visible(part.split(/<tbody/i)[0])
 const unit=heading.match(/(\$[\d.]+)\s+(?:WPS|Win\s+Place)/i)?.[1]
 const basis=unit?dollars(unit):standardUS.has(r.trackId)?200:null
 for(const [i,k] of columns.entries()){
  const values=cells.slice(0,i+1).map(row=>row[i])
  if(values.every(x=>/^[-–—]$/.test(x))&&new RegExp('no '+k+' (?:pool|wagering|betting)','i').test(visible(part)))out[k]={off:true}
  else if(basis&&values.every(s=>dollars(s)!=null)){
   out[k]={base:basis,paid:values.map(dollars),basis:unit?'published':'US standard $2 convention'}
  }
 }
 const tiles=[...part.matchAll(/<div\b[^>]*class=["']ex-tile["'][^>]*>([\s\S]*?)<div\b[^>]*class=["']ex-nums["'][^>]*>([^<]*)<\/div>/gi)].filter(m=>/^Trifecta\b/i.test(visible(m[1])))
 if(tiles.length===1){
  const [,tile,order]=tiles[0],pay=field(tile,'ex-amt'),amount=dollars(pay),unit=base(field(tile,'ex-base').replace('&cent;','¢'))
  if(/^refund(?:ed)?$/i.test(pay))out.tri={refund:true}
  else if(amount&&unit&&order.trim().replace(/\s/g,'')===r.finish.join('-'))out.tri={base:unit,paid:[amount],order:r.finish}
 }else if(!tiles.length&&/\bno trifecta (?:pool|wagering|betting)\b/i.test(visible(part)))out.tri={off:true}
 return out
}
export const labels={win:'Win $6',wp:'Win/place $3 each',wps:'WPS $2 each',box:'Box 6 × $1',combined:'WPS + box $12'}
const keys=Object.keys(labels)
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const valid=a=>Array.isArray(a)&&a.length===3&&new Set(a).size===3&&a.every(x=>/^\d+[A-Z]?$/.test(x))
export function withChart(r,c){
 if(!c||!valid(c.finish)||!same(c.picks,r.versions.at(-1)?.picks)||r.state==='Cancelled')return r
 const prior=r.results.at(-1)
 const conflict=prior&&(!same(c.finish,prior.finish)||Object.keys(c.prices).some(k=>{
  const p=prior.prices?.[k],q=c.prices[k]
  return p&&(p.off||p.refund||p.paid?.some((v,i)=>v*q.base!==q.paid[i]*p.base))
 }))
 if(conflict||r.correction||r.blocked||r.state==='Review'&&!['Field changed after forecast','Starter count changed'].includes(r.reason))
  return {...r,state:'Review',reason:'Check paper evidence'}
 return {...r,state:'Scored',results:[c],chart:c.source,confirmedField:r.state==='Scored'?r.versions.at(-1).field?.map(h=>h[0]):[]}
}
function leg(r,v,k,n){
 const done=(status,back=0)=>({status,stake:n,back})
 const x=r.results.at(-1),q=x?.prices?.[k],box=k==='tri'
 if(k==='show'&&v.pool==='unavailable')return done('off')
 if(r.state==='Cancelled')return done('refund')
 const fieldReview=r.state==='Review'&&['Field changed after forecast','Starter count changed'].includes(r.reason)
 if(r.blocked||r.correction||!valid(x?.finish)||!(r.state==='Scored'||fieldReview))return done('pending')
 if(q?.off)return done('off')
 const scratched=(box?v.picks:[v.picks[0]]).some(p=>x.scratches?.includes(p))
 if(x.finish.some(p=>x.scratches?.includes(p)))return done('pending')
 if(q?.refund||scratched)return done('refund')
 if(fieldReview)return done('pending')
 const rank=box?0:columns.indexOf(k),pos=box?0:x.finish.indexOf(v.picks[0])
 if(!q||!Number.isSafeInteger(q.base)||q.base<=0||!Array.isArray(q.paid)||q.paid.length!==rank+1||!q.paid.every(x=>Number.isSafeInteger(x)&&x>0)||box&&!same(q.order,x.finish))return done('pending')
 if(box?!v.picks.every(p=>x.finish.includes(p)):pos<0||pos>rank)return done('miss')
 const gross=q.paid[pos]*(box?100:n)/q.base
 return Number.isSafeInteger(gross)?done('hit',gross):done('pending')
}
export function total(legs){
 const x={stake:0,gross:0,refund:0,pending:0,off:0,hit:0,settled:0}
 for(const l of legs){
  if(l.status==='off')x.off+=l.stake
  else if(l.status==='pending')x.pending+=l.stake
  else if(l.status==='refund')x.refund+=l.stake
  else{x.stake+=l.stake;x.gross+=l.back;x.settled++;if(l.status==='hit')x.hit++}
 }
 x.net=x.gross-x.stake
 x.roi=x.stake?100*x.net/x.stake:null
 x.verdict=x.pending?'Pending':!x.stake?'No action':x.net>0?'Profit':x.net<0?'Loss':'Break-even'
 return x
}
export function ticket(r,short=false){
 const v=r.versions.at(-1)
 const singles=short===true&&[1,2].includes(v?.picks?.length)&&v.picks.every(p=>/^\d+[A-Z]?$/.test(p))
 if(!(singles||valid(v?.picks))||['Missed','Pass'].includes(r.state))return null
 const play=(n,count)=>columns.slice(0,count).map(k=>leg(r,v,k,n))
 const wps=play(200,3),box=[leg(r,v,'tri',600)]
 const parts={win:play(600,1),wp:play(300,2),wps,box,combined:[...wps,...box]}
 if(singles){delete parts.box;delete parts.combined}
 return {at:v.at,first:v.picks[0],order:v.picks,designated:v.wps===v.picks[0],legs:Object.fromEntries(columns.map((k,i)=>[k,wps[i]])),...total(wps),parts}
}
export function aggregate(parts){
 const a=total(parts.flat())
 let balance=0,peak=0,drawdown=0,streak=0,longest=0,profitable=0,hits=0,count=0,partial=0,full=0
 for(const legs of parts){
  const t=total(legs)
  if(!t.stake)continue
  if(t.pending){partial++;continue}
  count++;if(!t.off&&!t.refund)full++
  if(t.gross>0)hits++
  if(t.net>0)profitable++
  balance+=t.net;peak=Math.max(peak,balance);drawdown=Math.max(drawdown,peak-balance)
  streak=t.net<0?streak+1:0;longest=Math.max(longest,streak)
 }
 return {...a,count,full,partial,hits,profitable,drawdown,longest,nextReview:[500,1000,2500].find(n=>n>full)??null}
}
export function paper(races){
 const unique=[...new Map(races.map(r=>[r.id,r])).values()].sort((a,b)=>Date.parse(a.post)-Date.parse(b.post)||a.id.localeCompare(b.id))
 const ts=unique.map(ticket).filter(Boolean)
 const matched=ts.filter(t=>{const x=total(t.parts.combined);return x.stake===1200&&!x.pending})
 const sum=list=>Object.fromEntries(keys.map(k=>[k,aggregate(list.map(t=>t.parts[k]))]))
 return {races:ts.length,baseline:ts.filter(t=>!t.designated).length,unresolved:ts.filter(t=>total(t.parts.combined).pending).length,skipped:unique.length-ts.length,...sum(ts),matched:sum(matched)}
}
export function netCells(r){
 const t=ticket(r)
 return keys.map(k=>{if(!t)return '—';const x=total(t.parts[k]);return x.pending?'Pending':x.stake?money(x.net)+(x.refund?'*':''):x.refund?'Refund':'—'})
}
export function paperLines(races){
 const p=paper(races)
 const table=['|Strategy|Settled races|Paid|Profitable|Stake|Gross|Refund|Net|ROI|Pending|Off|Max drawdown|Longest loss streak|','|---|---|---|---|---|---|---|---|---|---|---|---|---|']
 const rows=(b,label='')=>keys.map(k=>{const x=b[k];return '|'+[label+labels[k],x.count,x.hits,x.profitable,money(x.stake),money(x.gross),money(x.refund),money(x.net),x.roi==null?'—':x.roi.toFixed(2)+'%',money(x.pending),money(x.off),money(x.drawdown),x.longest].join('|')+'|'})
 return ['## Five paper strategies · '+(p.unresolved?'Provisional':'Settled'),'',
 p.races+' rankings · '+p.baseline+' without a separate WPS leader · '+p.skipped+' skipped · '+p.unresolved+' unresolved.',
 'Separate scenarios using the same first pick and top three. Do not add rows. Box pays once in any order. Gross includes winning stakes. ROI excludes refunds, pending and unavailable amounts. Partial tickets contribute settled legs only to money totals. Counts and streaks use closed active tickets in post order. Single-source figures remain provisional.','',...table,...rows(p),'','### Matched full tickets · '+p.matched.combined.count,'',...table,...rows(p.matched),'','### By track','',...table,...[...new Set(races.map(r=>r.track))].sort().flatMap(track=>rows(paper(races.filter(r=>r.track===track)),track.replace(/[|<>\r\n]/g,' ')+' · ')),'']
}
