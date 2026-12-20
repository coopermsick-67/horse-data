// Optional provider compatibility diagnostic. No accounts, private data or prediction writes.
const base="https://turfarchive.com"
const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date())
async function read(path) {
 const r=await fetch(base+path,{signal:AbortSignal.timeout(14000),redirect:'error'})
 console.log(path,r.status)
 if(!r.ok)throw Error('Source unavailable')
 return r.text()
}
const index=await read('/entries/')
const paths=[...new Set([...index.matchAll(/href=["'](?:https:\/\/turfarchive\.com)?(\/tracks\/[\w-]+\/\d{4}-\d\d-\d\d\/)/gi)].map(m=>m[1]))]
console.log('ET date',date,'First track',paths[0],'Available cards',paths.length)
for (const path of [paths.find(x=>x.includes(date)),paths.filter(x=>x.includes(date)).at(-1)].filter(Boolean)) {
 const html=await read(path)
 const rows=Array.from(html.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi),m=>m[0])
 console.log('tables',rows.length,'header',html.match(/.{0,60}\bR1\b.{0,125}/)?.[0])
 for (const row of [rows.find(t=>t.includes('1st')),rows.find(t=>/lb/.test(t)&&/\/1\b/.test(t))]) {
   if (row) console.log('Row layout',row.replace(/\s+/g,' ').replace(/href="[^"]*"/g,'').slice(0,1100))
 }
}
