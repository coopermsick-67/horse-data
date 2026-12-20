// The ledger branch holds data only. Never execute code from that branch.
import {mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {journal,day,summary,iso} from './journal.mjs'
import {paper,paperLines,ticket,money} from './paper.mjs'
import {refresh} from './feed.mjs'
const folder=process.argv[2]
if(!folder)throw Error('Specify a dedicated journal directory')
const db=journal(':memory:')
mkdirSync(join(folder,'days'),{recursive:true})
const now=Date.now(),today=day(now),ymd=d=>day(Date.parse(today+'T12:00Z')+86400000*d)
const path=(date,ext)=>join(folder,'days',date+'.'+ext)
const days=readdirSync(join(folder,'days')).filter(n=>/^\d{4}-\d\d-\d\d\.json$/.test(n)).map(x=>x.slice(0,10))
for(const date of days.filter(d=>d>=ymd(-7)))db.restore(JSON.parse(readFileSync(path(date,'json'),'utf8')).races)
const report=await refresh(db)
console.log('Current run',JSON.stringify(report))
const time=t=>new Date(t).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})
const safe=x=>String(x??'').replace(/[^\p{L}\p{N} .,'()#’/–-]/gu,' ').slice(0,145)
function page(date,races,s){
 const output=['# '+date+' · Race journal','[All dates](../README.md) · Times Eastern · Published race cards, no account availability check.','Last refreshed '+day(report.finished)+' '+time(report.finished)+' ET · '+s.forecast+' forecast · '+s.scored+' scored · '+s.win+' wins · '+s.show+' top-three finishes · '+s.exact+' exact orders.',
 ...paperLines(races),'## Entries and finishes','',
 'Top three use the saved pre-race board. WPS is a finish ranking. An asterisk flags a tie. Held picks appear for audit only.','','|Post ET|Track|Race|Top three|WPS|Actual|Grade|Saved ET|Paper net|','|---|---|---|---|---|---|---|---|---|']
 for(const r of races){
  const v=r.versions.at(-1),s=r.score
  const picks=v?v.picks.map((p,i)=>'#'+p+' '+safe(v.names[i])).join(' · ')+(v.tie?' *':''):'—'
  const bet=ticket(r),net=!bet?'—':bet.pending?'Pending':bet.stake?money(bet.net):bet.verdict
  const grade=s?(s.win?'Win':s.place?'Second':s.show?'Third':'Miss')+' · '+s.hits+'/3'+(s.exact?' exact':''):r.state+' '+safe(r.reason||r.note)
  output.push('|'+[time(r.post),safe(r.track),r.number,picks,v?.wps?'#'+v.wps:'—',r.results.at(-1)?.finish.join('–')||'—',grade,v?(day(v.at)===date?'':day(v.at).slice(5)+' ')+time(v.at):'—',net].join('|')+'|')
 }
 return output.join('\n')+'\n'
}
for(const d of db.dates()){
 const races=db.rows(d),stats=summary(races)
 if(d<ymd(-1)&&!races.some(r=>r.checked>=report.started))continue
 writeFileSync(path(d,'json'),JSON.stringify({date:d,stats,paper:paper(races),races},null,1)+'\n')
 writeFileSync(path(d,'md'),page(d,races,stats))
}
const all=[...new Set([...days,...db.dates()])].sort().reverse()
const rates=(n,d)=>d?n+'/'+d+' ('+(n/d*100).toFixed(1)+'%)':'—'
const line=(title,s)=>'|'+[title,s.total,s.forecast,s.scored,...['win','place','show','covered','pair','box','exact'].map(k=>rates(s[k],s.scored))].join('|')+'|'
const totals={},lines=[],paperTable=[],byTrack=new Map()
for(const d of all){
 const {stats:s,races,paper:book}=JSON.parse(readFileSync(path(d,'json'),'utf8'))
 if(book){
  const t=book.combined
  paperTable.push('|['+d+'](days/'+d+'.md)|'+[book.races,book.unresolved,money(t.stake),money(t.gross),money(t.net),t.roi==null?'—':t.roi.toFixed(2)+'%',t.verdict].join('|')+'|')
 }
 for(const r of races){
  const k=r.track
  if(!byTrack.has(k))byTrack.set(k,{})
  const group=byTrack.get(k)
  for(const [k,v] of Object.entries(summary([r])))group[k]=(group[k]||0)+v
 }
 for(const [k,v] of Object.entries(s))totals[k]=(totals[k]||0)+v
 lines.push(line('['+d+'](days/'+d+'.md)',s))
 if(d>=today)console.log(d,JSON.stringify(s))
}
const nav=[today,ymd(1),ymd(-1)].filter(d=>all.includes(d)).map(d=>'['+d+'](days/'+d+'.md)').join(' · ')
writeFileSync(join(folder,'README.md'),['# MAC Equine · Daily journal',nav,'Last check '+report.finished+' UTC · '+report.loaded+'/'+report.tracks+' track cards · '+report.seen+' races read.',report.coverage,'[Windows setup and grading rules](https://github.com/coopermsick-67/horse-data/tree/main#readme)',...report.issues.map(safe),
 '','## Paper results by day','','|Day|Picks|Unresolved|Settled stake|Gross|Net|ROI|Status|','|---|---|---|---|---|---|---|---|',...paperTable,'','## Accuracy','',
 'The first pick counts for win, top two and top three. Covered means any selection won. Pair and exact require the predicted order. Box counts the same three in any order. Only scored races enter rates.','',
 '|Race date|Races|Forecast|Scored|Win|Top 2|Top 3|Covered|Pair|Box|Exact|','|---|---|---|---|---|---|---|---|---|---|---|',...(all.length?[line('All dates',totals)]:[]),...lines,'','## All dates by track','','|Track|Races|Forecast|Scored|Win|Top 2|Top 3|Covered|Pair|Box|Exact|','|---|---|---|---|---|---|---|---|---|---|---|',...[...byTrack.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([track,s])=>line(safe(track),s)),''].join('\n'))
db.close()
if(!report.seen)process.exitCode=2
