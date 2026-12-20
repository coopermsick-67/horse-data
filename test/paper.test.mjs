import test from 'node:test'
import assert from 'node:assert/strict'
import {readPrices,paper,ticket} from '../paper.mjs'
import {apply,journal} from '../journal.mjs'
import {refresh} from '../feed.mjs'
const row=(w,p,s)=>'<td class="col-pay pay-w">'+w+'</td><td class="col-pay pay-p">'+p+'</td><td class="col-pay pay-s">'+s+'</td>'
const rows=[row('$8.00','$4.00','$3.00'),row('–','$3.40','$2.80'),row('–','–','$2.20')]
const tile='<div class="ex-tile"><div class="ex-top"><span class="ex-name">Trifecta <span class="ex-base">50¢</span></span><span class="ex-amt">$123.45</span></div><div class="ex-nums">1-2-3</div></div>'
const info={finish:['1','2','3'],trackId:'gulfstream-park'}
const prices=()=>readPrices(tile,rows,info)
const fake=(order='123')=>({id:'demo',state:'Scored',versions:[{at:'2026-12-19T10:00Z',picks:[...order]}],results:[{finish:info.finish,prices:prices()}]})
test('WPS identity is preserved alongside separate strategies',()=>{
 const t=ticket(fake())
 assert.equal(t.stake,600);assert.equal(t.gross,1500);assert.equal(t.net,900)
 assert.equal(t.legs.tri,undefined)
 assert.equal(ticket(fake('132')).gross,1500)
 assert.equal(ticket(fake('132')).net,900)
})
test('place and show count cumulatively, fourth loses all three legs',()=>{
 assert.equal(ticket(fake('213')).net,20)
 assert.equal(ticket(fake('312')).net,-380)
 assert.equal(ticket(fake('423')).net,-600)
})
test('missing payoffs, disputed order, pools and cancellation cannot become automatic losses',()=>{
 const r=fake();r.results[0].prices.tri=null
 assert.equal(ticket(r).pending,0);assert.equal(ticket(r).stake,600)
 r.results[0].prices.show={off:true}
 assert.equal(ticket(r).off,200)
 r.results[0].prices.tri={refund:true}
 assert.equal(ticket(r).refund,0)
 r.state='Review';assert.equal(ticket(r).pending,600)
 r.state='Cancelled';assert.equal(ticket(r).refund,600);assert.equal(ticket(r).roi,null)
 r.state='Pass';assert.equal(ticket(r),null)
})
test('trifecta dividend needs an identifiable base and matching order',()=>{
 for(const wrong of ['No base','0¢'])assert.equal(readPrices(tile.replace('50¢',wrong),rows,info).tri,null)
 assert.equal(readPrices(tile.replace('1-2-3','2-1-3'),rows,info).tri,null)
 assert.equal(readPrices(tile.replace('50¢','$1').replace('$123.45','$1,000.20'),rows,info).tri.paid[0],100020)
 assert.equal(readPrices(tile,rows,{...info,trackId:'unknown'}).win,null)
})
test('one race per ID, aggregate ROI and pending isolated',()=>{
 const win=fake('132'),loss={...fake('412'),id:'other'}
 const p=paper([win,win,loss])
 assert.equal(p.races,2);assert.equal(p.wps.net,300);assert.equal(p.wps.roi,25)
 assert.equal(p.wps.gross,1500);assert.equal(p.trifecta,undefined)
 assert.equal(paper([{...fake(),state:'Pending'}]).wps.verdict,'Pending')
})
test('price corrections update the same ticket and preserve prior records',()=>{
 const r=fake();Object.assign(r,{id:JSON.stringify(['feed','2026-12-19','test',1]),date:'2026-12-19',track:'Demo',trackId:'test',source:'feed',number:1,post:'2026-12-19T15:00Z',firstPost:'2026-12-19T15:00Z'})
 r.versions[0].field=info.finish.map(n=>[n,'Demo '+n]);r.results=[]
 const final={...r,status:'final',finish:info.finish,prices:prices()}
 const a=apply(r,final,Date.parse('2026-12-19T15:10Z'))
 final.prices.win.paid[0]=5000
 const b=apply(a,final,Date.parse('2026-12-19T15:20Z'))
 assert.equal(b.results.length,2);assert.equal(ticket(b).legs.win.back,5000)
})
test('midnight index falls back to explicit dated link',async()=>{
 const db=journal(':memory:'),urls=[]
 const out=await refresh(db,{clock:()=>Date.parse('2026-12-20T05:05Z'),pause:async()=>{},read:async u=>{
  urls.push(u);return u.endsWith('entries/')?'old':'<a href="/tracks/example/2026-12-20/">'
 }})
 assert.equal(out.tracks,1);assert.ok(urls[1].endsWith('/entries/2026-12-20/'))
 db.close()
})
test('five strategies use the right units and box pays once in any order',()=>{
 for(const x of ['123','132','213','231','312','321'])assert.equal(paper([fake(x)]).box.gross,24690)
 const a=paper([fake('132')])
 assert.deepEqual([a.win.gross,a.wp.gross,a.wps.gross,a.box.gross,a.combined.gross],[2400,1800,1500,24690,26190])
 assert.equal(a.combined.stake,1200)
 const r=fake('413');r.results[0].scratches=['4']
 assert.equal(paper([r]).combined.refund,1200)
 r.versions[0].picks=['1','4','3']
 const b=paper([r])
 assert.equal(b.box.refund,600);assert.equal(b.combined.net,900);assert.equal(b.matched.win.count,0)
 r.results[0].scratches=[];r.results[0].prices.tri=null
 const c=paper([r])
 assert.equal(c.combined.pending,600);assert.equal(c.combined.partial,1);assert.equal(c.wps.net,900)
})
