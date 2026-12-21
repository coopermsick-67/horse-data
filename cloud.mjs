import {checkpoint,diagnostics,stress} from './research.mjs'
import {records,compareBooks,comparisonLines} from './comparison.mjs'
// The ledger branch holds data only. Never execute code from that branch.
import {existsSync,mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {journal,day,summary,iso} from './journal.mjs'
import {paper,paperLines,withChart,netCells,labels,money} from './paper.mjs'
import {refresh} from './feed.mjs'
const folder=process.argv[2]
if(!folder)throw Error('Specify a dedicated journal directory')
const db=journal(':memory:')
mkdirSync(join(folder,'days'),{recursive:true})
const now=Date.now(),today=day(now),ymd=d=>day(Date.parse(today+'T12:00Z')+86400000*d)
const path=(date,ext)=>join(folder,'days',date+'.'+ext)
const days=readdirSync(join(folder,'days')).filter(n=>/^\d{4}-\d\d-\d\d\.json$/.test(n)).map(x=>x.slice(0,10))
for(const date of days.filter(d=>d>=ymd(-7)))db.restore(JSON.parse(readFileSync(path(date,'json'),'utf8')).races)
function audited(date,races){
 const file=path(date,'charts.json')
 if(!existsSync(file))return races
 const {records}=JSON.parse(readFileSync(file,'utf8'))
 return races.map(r=>withChart(r,records[r.id]))
}
const report=await refresh(db)
console.log('Current run',JSON.stringify(report))
const time=t=>new Date(t).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})
const safe=x=>String(x??'').replace(/[^\p{L}\p{N} .,'()#’/–-]/gu,' ').slice(0,145)
function page(date,races,s){
 const graded=audited(date,races)
 const output=['# '+date+' · Race journal','[All dates](../README.md) · Times Eastern · Published race cards, no account availability check.','Forecast feed checked '+day(report.finished)+' '+time(report.finished)+' ET · '+s.forecast+' forecast · '+s.scored+' scored · '+s.win+' wins · '+s.show+' top-three finishes · '+s.exact+' exact orders.',
 ...paperLines(graded),
 ...(date>="2026-12-21"?comparisonLines(records(graded)):[]),
 'Paper supplements and source charts do not change the model grade. * indicates a partially refunded ticket. '+[...new Set(graded.map(r=>r.chart).filter(Boolean))].map(u=>'[Chart '+u.split('/').pop().split('1')[0]+']('+u+')').join(' · '),'','## Entries and finishes','',
 'Top three use the saved pre-race board. WPS is a finish ranking. An asterisk flags a tie. Held picks appear for audit only.','','|Post ET|Track|Race|Top three|WPS|Actual|Grade|Saved ET|Win net|WP net|WPS net|Box net|Combined net|','|---|---|---|---|---|---|---|---|---|---|---|---|---|']
 for(const [i,r] of races.entries()){
  const v=r.versions.at(-1),s=r.score
  const picks=v?v.picks.map((p,i)=>'#'+p+' '+safe(v.names[i])).join(' · ')+(v.tie?' *':''):'—'
  const g=graded[i]
  const grade=s?(s.win?'Win':s.place?'Second':s.show?'Third':'Miss')+' · '+s.hits+'/3'+(s.exact?' exact':''):r.state+' '+safe(r.reason||r.note)
  output.push('|'+[time(r.post),safe(r.track),r.number,picks,v?.wps?'#'+v.wps:'—',g.results.at(-1)?.finish.join('–')||'—',grade,v?(day(v.at)===date?'':day(v.at).slice(5)+' ')+time(v.at):'—',...netCells(g)].join('|')+'|')
 }
 return output.join('\n')+'\n'
}
for(const d of db.dates()){
 if(d<'2026-12-20')continue; const races=db.rows(d),stats=summary(races)
 const observed=d>='2026-12-21'?records(audited(d,races)):undefined
 const trial=observed?compareBooks(observed):undefined
 const research=observed?Object.fromEntries([...new Set(observed.map(r=>r.discipline))].map(k=>[k,diagnostics(observed.filter(r=>r.discipline===k))])):undefined
 if(d<ymd(-1)&&!races.some(r=>r.checked>=report.started))continue
 writeFileSync(path(d,'json'),JSON.stringify({date:d,stats,trial,research,paper:paper(audited(d,races)),races},null,1)+'\n')
 writeFileSync(path(d,'md'),page(d,races,stats))
}
const all=[...new Set([...days,...db.dates()])].sort().reverse()
const rates=(n,d)=>d?n+'/'+d+' ('+(n/d*100).toFixed(1)+'%)':'—'
const line=(title,s)=>'|'+[title,s.total,s.forecast,s.scored,...['win','place','show','covered','pair','box','exact'].map(k=>rates(s[k],s.scored))].join('|')+'|'
const cumulative=[],totals={},lines=[],paperTable=[],byTrack=new Map()
for(const d of all){
 const {stats:s,races,paper:legacy}=JSON.parse(readFileSync(path(d,'json'),'utf8'))
 if(d>='2026-12-20'&&d<=today){
  const graded=audited(d,races),book=paper(graded)
  cumulative.push(...graded)
  for(const [k,name] of Object.entries(labels)){
  const t=book[k]
  paperTable.push('|['+d+'](days/'+d+'.md)|'+[name,t.count,money(t.pending),money(t.stake),money(t.gross),money(t.net),t.roi==null?'—':t.roi.toFixed(2)+'%',t.verdict].join('|')+'|')
 }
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
const trial=records(cumulative.filter(r=>r.date>='2026-12-21'))
const weekly=trial.filter(r=>r.date<='2026-12-27')
const nav=[today,ymd(1),ymd(-1)].filter(d=>all.includes(d)).map(d=>'['+d+'](days/'+d+'.md)').join(' · ')
writeFileSync(join(folder,'README.md'),['# MAC Equine · Daily journal',nav,'Forecast feed checked '+report.finished+' UTC · '+report.loaded+'/'+report.tracks+' track cards · '+report.seen+' races read.',report.coverage,'[Windows setup and grading rules](https://github.com/coopermsick-67/horse-data/tree/main#readme)',...report.issues.map(safe),
 ...(trial.length?comparisonLines(trial,false):[]),
 ...(weekly.length&&trial.length!==weekly.length?['','## Dec 21–27 cohort',...comparisonLines(weekly,false)]:[]),
 '','## Original model · paper results by day','','|Day|Strategy|Closed|Open stake|Settled stake|Gross|Net|ROI|Status|','|---|---|---|---|---|---|---|---|---|',...paperTable,'','## Original model · cumulative since December 20, 2026','',...paperLines(cumulative),'','## Accuracy','',
 'The first pick counts for win, top two and top three. Covered means any selection won. Pair and exact require the predicted order. Box counts the same three in any order. Only scored races enter rates.','',
 '|Race date|Races|Forecast|Scored|Win|Top 2|Top 3|Covered|Pair|Box|Exact|','|---|---|---|---|---|---|---|---|---|---|---|',...(all.length?[line('All dates',totals)]:[]),...lines,'','## All dates by track','','|Track|Races|Forecast|Scored|Win|Top 2|Top 3|Covered|Pair|Box|Exact|','|---|---|---|---|---|---|---|---|---|---|---|',...[...byTrack.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([track,s])=>line(safe(track),s)),''].join('\n'))
const check=checkpoint(report.finished,trial.filter(r=>r.date==='2026-12-21'),db.rows('2026-12-20'),report)
if(check){
 const log=path('2026-12-21-overnight','md')
 const lab=stress(db.rows('2026-12-21'))
 const entry=check+Object.values(lab).join('|')+'|'
 const header=['# Overnight checks · Dec 21, 2026','',
  'Each row is an actual journal refresh before 8 AM Eastern. Saved refers to complete A/C snapshots. Reproduced counts pre-race research controls that match a fresh calculation. Differences compare C and price-only leaders. Holds are raw review or pending statuses, separate from paper supplements.',
  '',
 'Stress tests replay the latest board from the stored evidence. Each column counts C leaders changed by dropping connection stats, ignoring zeros, omitting the first listed figure, or dropping connections with fewer than 100 starts. Order tests reverse the field and check the entire ranking. Sensitive counts distinct affected races. No live pick is changed.',
 '','|Time ET|Cards read|Saved|Reproduced|Duplicate IDs|Invalid lists|Different leaders|Dec 20 holds|Feed issues|Tested|Replay failures|No staff|No zeros|Drop first figure|Thin stats removed|Order changes|Sensitive|','|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',''].join('\n')
 const old=existsSync(log)?readFileSync(log,'utf8'):header
 if(!old.includes(entry))writeFileSync(log,old+entry+'\n')
}
db.close()
if(!report.seen)process.exitCode=2

