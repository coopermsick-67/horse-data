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
const keys=['win','place','show','tri']
function leg(r,v,k){
 const n=k==='tri'?100:200
 const outcome=(status,back=0)=>({status,stake:n,back})
 const result=r.results.at(-1),q=result?.prices?.[k]
 if(k==='show'&&v.pool==='unavailable')return outcome('off')
 if(r.state==='Cancelled')return outcome('refund',n)
 if(r.state==='Review'||r.blocked)return outcome('pending')
 if(r.state!=='Scored'||!result)return outcome('pending')
 if(q?.off===true)return outcome('off')
 if(q?.refund===true)return outcome('refund',n)
 const tri=k==='tri',pos=result.finish.indexOf(v.picks[0]),rank=columns.indexOf(k)
 const hit=tri?v.picks.every((p,i)=>p===result.finish[i]):pos>=0&&pos<=rank
 if(!q||!Number.isSafeInteger(q.base)||q.base<=0||!Array.isArray(q.paid)||q.paid.length!==(tri?1:rank+1)||!q.paid.every(x=>Number.isSafeInteger(x)&&x>0))return outcome('pending')
 if(tri&&q.order?.join('-')!==result.finish.join('-'))return outcome('pending')
 if(!hit)return outcome('miss')
 const gross=q.paid[tri?0:pos]*n/q.base
 return Number.isSafeInteger(gross)?outcome('hit',gross):outcome('pending')
}
function total(legs){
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
export function ticket(r){
 const v=r.versions.at(-1)
 if(!v||v.picks?.length!==3||new Set(v.picks).size!==3||r.state==='Missed'||r.state==='Pass')return null
 const legs=Object.fromEntries(keys.map(k=>[k,leg(r,v,k)]))
 return {at:v.at,first:v.picks[0],order:v.picks,designated:v.wps===v.picks[0],legs,...total(Object.values(legs))}
}
export function paper(races){
 const tickets=[...new Map(races.map(r=>[r.id,r])).values()].map(ticket).filter(Boolean)
 const sum=keys=>total(tickets.flatMap(t=>keys.map(k=>t.legs[k])))
 return {races:tickets.length,baseline:tickets.filter(t=>!t.designated).length,unresolved:tickets.filter(t=>t.pending>0).length,
  wps:sum(columns),trifecta:sum(['tri']),combined:sum(keys)}
}
export function paperLines(races){
 const p=paper(races),x=p.combined
 const detail=(label,t)=>'|'+[label,t.hit,money(t.stake),money(t.gross),money(t.refund),money(t.net),t.roi==null?'—':t.roi.toFixed(2)+'%',money(t.pending),money(t.off)].join('|')+'|'
 return ['## Paper results · '+x.verdict,'',p.races+' ranked races · '+p.baseline+' without a separate WPS leader · '+(races.length-p.races)+' skipped · '+p.unresolved+' unresolved.',
 'First pick at $2 each to win, place and show. One $1 straight trifecta on the saved order. Each race counts once. WPS hits count paid legs.','',
 '|Paper test|Hits|Settled stake|Gross back|Refunds|Settled net|ROI|Pending stake|Unavailable|','|---|---|---|---|---|---|---|---|---|',
 detail('Win / place / show',p.wps),detail('Straight trifecta',p.trifecta),detail('Combined',x),'',
 'Figures use published payouts and the standard $2 US WPS convention where applicable. Trifectas scale from the listed base. Single-source paper results are provisional. Refunds and open items are outside settled ROI.','',
 '### By track','','|Track|Hits|Settled stake|Gross back|Refunds|Settled net|ROI|Pending stake|Unavailable|','|---|---|---|---|---|---|---|---|---|',
 ...[...new Set(races.map(r=>r.track))].sort().map(track=>detail(track.replace(/[|<>\r\n]/g,' '),paper(races.filter(r=>r.track===track)).combined)),'']
}
