import test from 'node:test'
import assert from 'node:assert/strict'
import {evidence,compare,band} from '../longshots.mjs'
import {records,compareBooks,comparisonLines} from '../comparison.mjs'
import {apply} from '../journal.mjs'
import {withChart} from '../paper.mjs'
const flat='flat_thoroughbred'
function field(odds=[2,3,4,6,8,12,15,50]){
 return odds.map((o,i)=>({program:String(i+1),name:'Runner '+(i+1),odds:String(o),
 evidence:{speed:i===7?[92,90]:[60,60],staff:[[500,i===7?32:10,55],[600,12,50]]}}))
}
const model=(entries,discipline=flat)=>compare({field:entries.map(h=>[h.program,h.name,h.odds]),picks:['1','2','3']},entries,discipline)
function card(runners=field()){
 return {source:'demo',track:'Test',trackId:'test',date:'2026-12-21',number:1,post:'2026-12-21T19:00Z',discipline:flat,surface:'dirt',kind:'morning_line',status:'open',scratchesChecked:true,complete:true,runners}
}
const start=r=>apply(null,r,Date.parse('2026-12-21T13:00Z'))
function finish(r,extra={}){
 const finish=['8','7','6']
 const prices={win:{base:200,paid:[9000]},place:{base:200,paid:[1600,500]},show:{base:200,paid:[600,400,300]},tri:{base:50,paid:[40000],order:finish}}
 return apply(start(r),{...r,status:'final',finish,prices,...extra},Date.parse('2026-12-21T19:30Z'))
}
test('form parser accepts labeled figures and distinct staff samples only',()=>{
 const html='<td>Beyer 72 65 63</td><td>Jockey 1,034 · 16% · 47% ITM</td><td>Trainer 50 · 9% · 30% ITM</td>'
 assert.deepEqual(evidence(html),{speed:[72,65,63],staff:[[1034,16,47],[50,9,30]]})
 assert.deepEqual(evidence('<td>3 12 22</td>'),{speed:[],staff:[]})
})
test('strict floor, 6 preference, bands, no padding or quota',()=>{
 assert.deepEqual(model(field([2,3,4.99])).C,[])
 assert.deepEqual(model(field([2,3,4,5])).C,['4'])
 assert.deepEqual(model(field([2,3,4,5,6])).C,['5','4'])
 assert.deepEqual([4,5,6,10,20,30,50,99].map(band),['under 5','5–<6','6–<10','10–<20','20–<30','30–<50','50+','50+'])
})
test('C can choose a high price while A keeps its original order',()=>{
 const x=model(field())
 assert.equal("B" in x,false);assert.equal(x.C[0],'8')
 const f=field();f[7].odds='10/1'
 assert.equal(model(f).C[0],'8')
 f[7].evidence.staff=[]
 assert.deepEqual(model(f).A,x.A)
 assert.equal(model(f,'other').rows[7].quality,'price only')
 for(const h of f)delete h.evidence
 assert.deepEqual(model(f).A,x.A);assert.equal(model(f).C[0],'4')
})
test('same frozen A, opt-in date, no post-race changes',()=>{
 const a=card(),p=start(a)
 const older=apply(null,{...a,date:'2026-12-20',post:'2026-12-20T19:00Z'},Date.parse('2026-12-20T13:00Z'))
 assert.equal(older.versions[0].abc,undefined)
 assert.deepEqual(p.versions[0].abc.A,older.versions[0].picks)
 assert.deepEqual(finish(a).versions,p.versions)
 assert.equal(records([finish(a)])[0].C.win,true)
 assert.equal(apply(null,a,Date.parse(a.post)).versions.length,0)
})
test('all five paper strategies settle, largest-ticket sensitivity removes its stake too',()=>{
 const rows=records([finish(card())]),b=compareBooks(rows)
 assert.deepEqual(['win','wp','wps','box','combined'].map(k=>b.AC.C[k].gross),[27000,15900,11200,80000,91200])
 assert.equal(b.AC.A.win.net,-600)
 assert.equal(b.AC.C.combined.withoutLargest,0)
 assert.deepEqual(Object.keys(b),['all','AC'])
 assert.ok(comparisonLines(rows).some(s=>s.includes('WPS + box')))
})
test('short C keeps straight pools only, unmatched races stay out of paired ROI',()=>{
 const b=compareBooks(records([finish(card(field([2,3,4,5])),{finish:['1','2','3']})]))
 assert.equal(b.all.C.win.count,1);assert.equal(b.all.C.box.eligible,0)
 assert.equal(b.AC.A.combined.count,0);assert.equal(b.AC.A.win.count,1)
})
test('pending, cancelled, scratch and chart handling preserve unmatched exposures',()=>{
 const a=card(),r=finish(a),p=start(a)
 const book=r=>compareBooks(records([r]))
 assert.equal(book(p).all.C.win.pending,600)
 assert.equal(book({...p,state:'Cancelled'}).all.C.combined.refund,1200)
 const s=finish(a,{finish:['1','2','3'],scratches:['8']})
 assert.equal(book(s).all.C.win.refund,600);assert.equal(book(s).AC.A.win.count,0)
 const chart={...r.results[0],picks:p.versions[0].picks,source:'test',finish:['1','2','3']}
 assert.equal(book(withChart(p,chart)).all.C.win.pending,600)
 assert.equal(book(withChart(p,{...chart,confirmedStarters:['8']})).all.C.win.net,-600)
 assert.equal(book(withChart(p,{...chart,confirmedStarters:['8']})).all.C.box.pending,600)
})

test('read old snapshots without publishing retired rankings or changing history',()=>{
 const race=finish(card()),v=race.versions[0]
 v.abc.version='ABC-1.0'
 v.abc.B=['8','1','2']
 const before=structuredClone(race),rows=records([race]),book=compareBooks(rows)
 assert.equal(rows.length,1)
 assert.deepEqual(Object.keys(book.all),['A','C'])
 assert.equal(book.AC.C.win.count,1)
 assert.equal('B' in rows[0],false)
 assert.doesNotMatch(comparisonLines(rows).join(' '),/hybrid|switches|ABC|B selective/)
 assert.deepEqual(race,before)
})
import {controls,validControls,diagnostics,checkpoint} from '../research.mjs'
test('freeze equal-price checks without changing the live lists',()=>{
 const r=start(card(field([2,3,4,6,6,8,10,6]))),v=r.versions[0]
 assert.equal(validControls(v),true)
 assert.equal(v.research.price[0],'4')
 assert.equal(v.research.reverse[0],'8')
 assert.equal(v.research.tie[0],'8')
 assert.equal(v.research.topTie,true)
 const old=structuredClone(v)
 assert.deepEqual(controls({...v,finish:['1','2','3']}),old.research)
 assert.deepEqual(v,old)
 v.research.price[0]='1'
 assert.equal(validControls(v),false)
 assert.equal(diagnostics(records([r])).frozen,0)
})
test('already locked versions are never silently re-created after results',()=>{
 const r=finish(card())
 delete r.versions[0].research
 assert.equal(diagnostics(records([r])).frozen,0)
 assert.equal(records([r])[0].C.win,true)
})
test('matched checks reject pending, refund and duplicate risk',()=>{
 const a=card(),s=finish(a),p=start(a),x=finish(a,{scratches:['4']})
 const d=diagnostics(records([s]))
 assert.equal(d.comp.win.C.n,1)
 assert.equal(d.comp.win.C.net,26400)
 assert.equal(d.comp.win.C.exLargest,0)
 assert.equal(d.comp.win.price.net,-600)
 assert.equal(d.calibration.n,1)
 assert.equal(diagnostics(records([p])).comp.win.C.n,0)
 assert.equal(diagnostics(records([x])).comp.win.C.n,0)
 const rows=records([p]),feed={loaded:1,tracks:1,issues:[]}
 assert.match(checkpoint('2026-12-21T06:13Z',[...rows,...rows],[],feed),/^\|01:13:00\|1\/1\|2\|2\|1\|/)
 assert.equal(checkpoint('2026-12-21T13:00Z',rows,[],feed),null)
})
test('short longshot list cannot create a research box',()=>{
 const d=diagnostics(records([finish(card(field([2,3,4,5])),{finish:['1','2','3']})]))
 assert.equal(d.comp.win.price.n,1)
 assert.equal(d.comp.box.price.n,0)
 assert.equal(d.comp.box.C.roi,null)
})
import {stress} from '../research.mjs'
test('stress replays from saved evidence without modifying the original board',()=>{
 const r=start(card()),previous=structuredClone(r)
 const out=stress([r])
 assert.equal(out.tested,1)
 assert.equal(out.reversed,0)
 assert.equal(out.unreproduced,0)
 assert.deepEqual(r,previous)
 r.versions[0].abc.C=['5']
 assert.equal(stress([r]).unreproduced,1)
})
