import test from 'node:test'
import assert from 'node:assert/strict'
import {gross,implied,distribution,sum,stamp,orderChance} from '../engine/math.mjs'
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9)
test('odds formats and normalization',()=>{
 for(let q of ['5/2','5-2','D:3.5',2.5])near(gross(q),3.5)
 for(let q of ['1/0',null,-2,'SCR','',0,'D:1','M/L']) assert.throws(()=>gross(q))
 near(implied(['EVEN','3/1','3-1'])[0],.5)
})
test('manual Harville calculation & pair marginal',()=>{
 const win=[.4,.3,.2,.1],r=distribution(win)
 near(r.orders[0].p,.4*.3/.6*.2/.3)
 near(r.pairs[0].p,.2)
 near(orderChance(win,[2,1]),.2*.3/.8)
 assert.throws(()=>orderChance(win,[0,0]))
})
test('all positions, joint mass, scratches and small fields',()=>{
 for(let n=1;n<=32;n++)for(let b of [[1,1],[.8,.65]]){
 let w=implied(Array.from({length:n},(_,i)=>i*i+.1)),r=distribution(w,b,Infinity)
 near(sum(r.marginal.flat()),Math.min(n,3))
 assert.ok(r.orders.every(x=>new Set(x.indices).size===Math.min(n,3)))
 near(sum(r.orders.map(x=>x.p)),1)
 }
 near(distribution([1,1,1,1,1]).orders[0].p,1/60)
})
test('timezone required and invalid dates rejected',()=>{
 for(let t of ['2026-02-30T05:00Z','2025-01-02T19:20','bad'])assert.throws(()=>stamp(t))
 near(stamp('2026-12-19T10:00-05:00'),stamp('2026-12-19T15:00Z'))
})
