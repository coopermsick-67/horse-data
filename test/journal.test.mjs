import test from 'node:test'
import assert from 'node:assert/strict'
import {journal,summary,apply,day} from '../journal.mjs'
import {refresh,parseCard,postTime,discover} from '../feed.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const start=Date.parse('2026-12-19T16:00Z'),after=start+3*3600000
const race={date:'2026-12-19',track:'Test Park',source:'Fixture',trackId:'test-park',number:1,status:'open',
 post:'2026-12-19T17:20Z',discipline:'flat_thoroughbred',kind:'morning_line',complete:true,scratchesChecked:true,
 runners:['1/1','2/1','3/1','5/1','8/1'].map((odds,i)=>({program:String(i+1),name:'Horse '+(i+1),odds}))}
const final={...race,status:'final',finish:['1','2','3'],starters:5}
const forecast=()=>apply(null,race,start)
test('accurate exact order, deduplication, WPS and independent coverage',()=>{
 const a=apply(forecast(),race,start+1000)
 assert.equal(a.versions.length,1)
 assert.equal(a.versions[0].wps,'1')
 const b=apply(apply(a,final,after),final,after+1000)
 assert.equal(b.results.length,1)
 assert.equal(b.score.exact,true)
 assert.equal(summary([b]).scored,1)
 const miss=apply(a,{...final,finish:['2','3','4']},after)
 assert.equal(miss.score.win,false);assert.equal(miss.score.covered,true);assert.equal(miss.score.hits,2)
})
test('no backfill, delayed race reopening or contamination by corrections',()=>{
 const past=apply(null,final,after)
 assert.equal(past.state,'Missed')
 assert.equal(apply(past,{...race,post:'2026-12-19T21:00Z'},after).versions.length,0)
 const revised=apply(apply(forecast(),final,after),{...final,finish:['3','1','2']},after+1000)
 assert.equal(revised.state,'Review');assert.equal(revised.score,null)
 assert.equal(apply(forecast(),{...final,off:'2026-12-19T15:59Z'},after).state,'Review')
})
test('ties, late scratches, scratched leaders and changed fields',()=>{
 const change=structuredClone(race);change.runners[0].scratched=true
 const a=apply(forecast(),change,start+1)
 assert.equal(a.versions.length,2);assert.equal(a.versions[0].wps,'1');assert.equal(a.versions[1].wps,'2')
 assert.equal(apply(a,{...final,finish:['2','3','4'],starters:4,scratches:['1']},after).score.exact,true)
 assert.equal(apply(forecast(),{...final,scratches:['5']},after).state,'Review')
 const tie=structuredClone(race);tie.runners[1].odds='1/1'
 assert.equal(apply(null,tie,start).versions[0].wps,null)
})
test('missing, stale, short or cancelled boards do not score',()=>{
 for(const patch of [{complete:false},{kind:'live',observed:'2026-12-19T15:30Z'},{runners:race.runners.slice(0,2)}]){
  const a=apply(forecast(),{...race,...patch},start+1)
  assert.equal(a.state,'Pass');assert.equal(apply(a,final,after).score,null)
 }
 assert.equal(apply(forecast(),{...race,status:'cancelled'},after).state,'Cancelled')
})
test('Eastern date rolls, invalid clock and DST',()=>{
 assert.equal(day('2026-12-20T04:55Z'),'2026-12-19')
 assert.equal(postTime('2026-07-05',12,'20','p'),'2026-07-05T16:20:00.000Z')
 assert.equal(postTime('2026-12-19',12,'20','p'),'2026-12-19T17:20:00.000Z')
 assert.throws(()=>postTime('2026-03-08',2,'10','a'))
})
test('persistence and no cross-track collisions',()=>{
 const dir=mkdtempSync(join(tmpdir(),'mac-test-')),file=join(dir,'db')
 try{
 let db=journal(file);db.save(race,start);db.save({...race,trackId:'other',track:'Other'},start);db.close()
 db=journal(file);db.save(final,after);assert.equal(db.rows(race.date).length,2);assert.equal(db.totals()[0].wins,1)
 db.close()
 }finally{rmSync(dir,{recursive:true,force:true})}
})
const index='<a href="/tracks/test-park/2026-12-19/">One</a>'
function card(done){
 const rows=race.runners.slice(0,done?3:5).map(({name,program,odds},i)=>'<tr>'+(done?'<td class="col-fin">'+['1st','2nd','3rd'][i]+'</td>':'')+'<td class="col-pgm pgm"><span>'+program+'</span></td><th><div class="h-name">'+name+'</div></th><td class="col-ml num">'+odds+'</td></tr>').join('')
 return '<h1>Test Park Entries</h1> December 19, 2026 · Daily Racing Form <dt>Scratched</dt><dd>No scratches reported</dd><section id="race-1" data-s="dirt" data-t="test-park" data-n="5" data-st="upcoming"><summary><span class="rc-time">12:20p</span> '+(done?'Final':'')+'</summary>5 starters <table>'+rows+'</table></section>'
}
test('end-to-end discovery through outcome, network outage and replay',async()=>{
 const db=journal(':memory:')
 for(const t of [start,after,after+10]){
  const out=await refresh(db,{read:async u=>u.includes('/entries/')?index:card(t>=after),clock:()=>t,pause:async()=>{}})
  assert.equal(out.seen,1)
 }
 assert.equal(db.rows(race.date)[0].score.exact,true)
 const out=await refresh(db,{read:async()=>{throw Error('timeout')},clock:()=>after+20,pause:async()=>{}})
 assert.ok(out.issues.length);assert.equal(summary(db.rows(race.date)).scored,1)
 db.close()
})
test('reject mismatched dates and flag stewards',()=>{
 assert.throws(()=>discover(index,'2026-12-18'))
 assert.throws(()=>parseCard(card(true),'test-park','2026-12-18'))
 assert.equal(parseCard(card(true).replace('Final','Final Inquiry'),'test-park',race.date).races[0].status,'review')
})
test('authorized feed support for other meetings',async()=>{
 const db=journal(':memory:')
 await refresh(db,{config:{url:'https://example.org/data'},clock:()=>start,read:async()=>JSON.stringify({races:[race]})})
 assert.equal(db.rows(race.date)[0].versions.length,1)
 db.close()
})
test('explicit reserves are excluded only when active count reconciles',()=>{
 const ae=card(false).replace('Horse 5','Horse 5 <span>ae</span>')
 assert.equal(parseCard(ae,'test-park',race.date).races[0].complete,false)
 const rec=parseCard(ae.replace('data-n="5"','data-n="4"'),'test-park',race.date).races[0]
 assert.equal(rec.complete,true);assert.equal(rec.runners.length,4);assert.deepEqual(rec.reserves,['5'])
})
