const $=id=>document.getElementById(id)
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const time=t=>t?new Date(t).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}):'—'
const pct=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—'
const picks=v=>v?v.picks.map((n,i)=>'<span class="runner"><b>'+esc(n)+'</b>'+esc(v.names[i])+'</span>').join(''):'—'
const saved=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/New_York'})+' '+time(t)
let data,followToday=true
function display(){
 if(!data)return
 const t=$('track').value,view=$('filter').value
 const races=data.races.filter(r=>!t||r.track===t)
 const scored=races.filter(r=>r.score),n=scored.length
 const report=data.report
 const count=k=>scored.filter(r=>r.score[k]).length
 $('numbers').innerHTML=[['Races',races.length],['Forecasts',races.filter(r=>r.versions.length).length],['Scored',n],...['win','place','show','covered','exact'].map((k,i)=>[['Win','Top 2','Top 3','Winner on list','Exact order'][i],pct(count(k),n),n?count(k)+' / '+n:''])].map(([a,b,c])=>'<div>'+a+'<strong>'+b+'</strong><small>'+(c||'')+'</small></div>').join('')
 $('coverage').textContent=(report?.coverage||'Waiting for feed')+' • '+(report?.loaded||0)+' / '+(report?.tracks||0)+' cards in latest update. Win, top 2 and top 3 grade the first pick.'
 $('health').textContent=(data.running?'Updating…  ':'')+'Last check '+(report?.finished?saved(report.finished):'—')+'   ·   Next '+time(data.next)
 const issues=[...(report?.issues||[])]
 if(report&&Date.now()-Date.parse(report.finished)>20*60000)issues.unshift('Last check is stale.')
 $('warning').textContent=issues.join('   /   ')
 const usd=c=>c==null?'—':(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
 const p=data.paper
 $('paper').innerHTML='<h2>Five paper strategies · '+(p.unresolved?'Provisional':'Settled')+'</h2><small>All tracks for this date · '+p.races+' forecasts · '+p.unresolved+' unresolved · '+p.baseline+' without a separate WPS leader</small><div style="overflow:auto"><table><thead><tr><th>Ticket</th><th>Settled</th><th>Gross</th><th>Refund</th><th>Net</th><th>ROI</th><th>Pending</th></tr></thead><tbody>'+[['Win $6',p.win],['Win/place $3 each',p.wp],['WPS $2 each',p.wps],['Box 6 × $1',p.box],['WPS + box $12',p.combined]].map(([k,x])=>'<tr><td>'+k+'</td><td>'+usd(x.stake)+'</td><td>'+usd(x.gross)+'</td><td>'+usd(x.refund)+'</td><td>'+usd(x.net)+'</td><td>'+(x.roi==null?'—':x.roi.toFixed(1)+'%')+'</td><td>'+usd(x.pending)+'</td></tr>').join('')+'</tbody></table></div><p class="sub">Separate paper scenarios. Box covers all six orders once. Do not add rows. Published prices use the standard US WPS base where applicable.</p>'
 const now=Date.now(),open=[...document.querySelectorAll('details[open]')].map(x=>x.dataset.id)
 const state=r=>r.state==='Forecast'&&Date.parse(r.post)<=now?'Pending':r.state
 const show=r=>view==='All races'||(view==='Upcoming'?state(r)==='Forecast':view==='Exceptions'?!['Forecast','Pending','Scored'].includes(state(r)):view===state(r))
 const ordered=races.filter(show).sort((a,b)=>Number(state(b)==='Forecast')-Number(state(a)==='Forecast')||Date.parse(a.post)-Date.parse(b.post))
 $('list').innerHTML=ordered.map(r=>{
  const v=r.versions.at(-1),s=r.score,finish=r.results.at(-1)?.finish,mtp=Math.ceil((Date.parse(r.post)-now)/60000)
  const badge=s?(s.win?'Win':s.place?'2nd':s.show?'3rd':'Miss'):state(r)
  const info=v?[v.kind.replace('_',' '),v.model,'Saved '+saved(v.at),v.tie?'Tied ranking':'',v.wps?'WPS #'+v.wps+' · show pool '+v.pool:'No unique WPS pick'].filter(Boolean).join(' · '):'No forecast'
  const link=r.source==='Turf Archive'?'<a href="'+esc(r.url)+'" target="_blank" rel="noreferrer">Source card ↗</a>':''
  const stale=state(r)==='Forecast'&&now-Date.parse(r.checked)>20*60000
  return '<details data-id="'+esc(r.id)+'" '+(open.includes(r.id)?'open':'')+'><summary><div><strong>'+esc(r.track)+' · R'+r.number+'</strong><small>'+time(r.post)+' ET '+(mtp>0&&state(r)==='Forecast'?' · '+mtp+' min':'')+' · '+esc(r.surface)+'</small></div><div><div class="picks">'+picks(v)+'</div><small>'+esc(v?.wps?'WPS #'+v.wps:'')+(v?.tie?' · tie':'')+(stale?' · stale':'')+(r.blocked?' · prior picks on hold':'')+'</small></div><div class="finish">'+(finish?esc(finish.join(' – ')):'—')+'<small>'+(s?s.hits+'/3 matched'+(s.exact?' · exact':''):'Finish')+'</small></div><span class="tag '+(s?s.win?'win':'done':'')+'">'+esc(badge)+'</span></summary><article>'+esc(info)+(r.ticket?'<p>Paper legs · '+Object.entries(r.ticket.legs).map(([k,l])=>esc(k)+' '+esc(l.status)+(l.back?' '+usd(l.back):'')).join(' · ')+'</p>':'')+'<p>'+esc(r.reason||r.note)+' '+link+'</p>'+r.versions.map((x,i)=>'<p>v'+(i+1)+' · '+saved(x.at)+' ET · '+esc(x.picks.join(' – '))+' · '+esc(x.surface)+' · '+esc(x.prob.map(a=>a[0]==null?'':pct(a[0],1)).join(' / '))+' win estimates</p>').join('')+'</article></details>'
 }).join('')||'<article>No races in this view. Check the date, filters and feed status above.</article>'
 $('archive').innerHTML='<table><thead><tr><th>Track</th><th>Scored</th><th>Win</th><th>Top 3</th><th>Exact</th></tr></thead><tbody>'+data.totals.map(x=>'<tr><td>'+esc(x.track)+'</td><td>'+x.scored+' / '+x.total+'</td><td>'+pct(x.wins,x.scored)+'</td><td>'+pct(x.shows,x.scored)+'</td><td>'+pct(x.exact,x.scored)+'</td></tr>').join('')+'</tbody></table>'
}
let request=0
async function load(){
 const id=++request
 try{
  const response=await fetch('/journal'+(followToday?'':'?day='+$('day').value))
  if(!response.ok)throw Error()
  const value=await response.json()
  if(id!==request)return
  data=value
  $('day').value=data.date
  const prior=$('track').value,tracks=[...new Set(data.races.map(x=>x.track))].sort()
  $('track').replaceChildren(new Option('All tracks',''),...tracks.map(t=>new Option(t,t)))
  $('track').value=tracks.includes(prior)?prior:''
  display()
 }catch{$('health').textContent='Runner unreachable. Displayed data may be stale.'}
}
$('day').onchange=()=>{followToday=!$('day').value||$('day').value===data?.today;load()}
$('track').onchange=$('filter').onchange=display
load();setInterval(load,30000)
