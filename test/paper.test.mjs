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
test('first pays all three plus exact ordered trifecta, normalized from 50 cents',()=>{
 const t=ticket(fake())
 assert.equal(t.stake,700);assert.equal(t.gross,26190);assert.equal(t.net,25490)
 assert.equal(t.legs.tri.back,24690)
 assert.equal(ticket(fake('132')).gross,1500)
 assert.equal(ticket(fake('132')).legs.tri.status,'miss')
})
test('place and show count cumulatively, fourth loses all four legs',()=>{
 assert.equal(ticket(fake('213')).net,-80)
 assert.equal(ticket(fake('312')).net,-480)
 assert.equal(ticket(fake('423')).net,-700)
})
test('missing payoffs, disputed order, pools and cancellation cannot become automatic losses',()=>{
 const r=fake();r.results[0].prices.tri=null
 assert.equal(ticket(r).pending,100);assert.equal(ticket(r).stake,600)
 r.results[0].prices.show={off:true}
 assert.equal(ticket(r).off,200)
 r.results[0].prices.tri={refund:true}
 assert.equal(ticket(r).refund,100)
 r.state='Review';assert.equal(ticket(r).pending,700)
 r.state='Cancelled';assert.equal(ticket(r).refund,700);assert.equal(ticket(r).roi,null)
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
 assert.equal(p.races,2);assert.equal(p.combined.net,100);assert.equal(p.combined.roi,100/14)
 assert.equal(p.wps.gross,1500);assert.equal(p.trifecta.gross,0)
 assert.equal(paper([{...fake(),state:'Pending'}]).combined.verdict,'Pending')
})
test('price corrections update the same ticket and preserve prior records',()=>{
 const r=fake();Object.assign(r,{id:JSON.stringify(['feed','2026-12-19','test',1]),date:'2026-12-19',track:'Demo',trackId:'test',source:'feed',number:1,post:'2026-12-19T15:00Z',firstPost:'2026-12-19T15:00Z'})
 r.versions[0].field=info.finish.map(n=>[n,'Demo '+n]);r.results=[]
 const final={...r,status:'final',finish:info.finish,prices:prices()}
 const a=apply(r,final,Date.parse('2026-12-19T15:10Z'))
 final.prices.tri.paid[0]=5000
 const b=apply(a,final,Date.parse('2026-12-19T15:20Z'))
 assert.equal(b.results.length,2);assert.equal(ticket(b).legs.tri.back,10000)
})
test('midnight index falls back to explicit dated link',async()=>{
 const db=journal(':memory:'),urls=[]
 const out=await refresh(db,{clock:()=>Date.parse('2026-12-20T05:05Z'),pause:async()=>{},read:async u=>{
  urls.push(u);return u.endsWith('entries/')?'old':'<a href="/tracks/example/2026-12-20/">'
 }})
 assert.equal(out.tracks,1);assert.ok(urls[1].endsWith('/entries/2026-12-20/'))
 db.close()
})
