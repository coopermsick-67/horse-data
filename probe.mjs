import {journal,day} from './journal.mjs'
import {refresh} from './feed.mjs'
const db=journal(':memory:')
const report=await refresh(db)
console.log('REPORT',JSON.stringify(report))
for(const date of db.dates()){
 const races=db.rows(date)
 const counts={}
 for(const r of races){const k=r.state+' '+r.reason;counts[k]=(counts[k]||0)+1}
 console.log('STATES',date,JSON.stringify(counts))
}
db.close()
if(!report.seen)throw Error('No cards')
// Check a completed card as well, since early morning boards have no winners.
const yesterday=day(Date.parse(report.date+'T12:00Z')-86400000)
const url='https://turfarchive.com/tracks/remington-park/'+yesterday+'/'
const res=await fetch(url,{signal:AbortSignal.timeout(8000)})
if(res.ok){
 const text=(await res.text()).replace(/\s+/g,' ')
 console.log('Dividend sample',text.match(/.{0,120}Trifecta.{0,240}/i)?.[0])
 console.log('WPS sample',text.match(/.{0,55}pay-w.{0,255}/)?.[0])
}
