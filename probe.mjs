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
