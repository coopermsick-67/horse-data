// Public source compatibility diagnostic. No accounts or writes.
const base="https://turfarchive.com"
const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(Date.now()+86400000)
async function read(path) {
 const r=await fetch(base+path,{signal:AbortSignal.timeout(14000),redirect:'error'})
 console.log(path,r.status)
 if(!r.ok)throw Error('Source unavailable')
 return r.text()
}
const html=(await read('/tracks/gulfstream-park/'+date+'/')).replace(/\s+/g,' ')
const i=html.indexOf('class="col-pgm pgm"')
console.log('HEADER',html.slice(i-1750,i).replace(/<svg.*?<\/svg>/g,''))
console.log('LINE',html.slice(i,html.indexOf('</tr>',i)).slice(-590))
console.log('SCR',html.match(/<tr [^>]*scr[^>]*>.{0,290}/i)?.[0])
const j=html.indexOf('<h1')
console.log("HEADING",html.slice(j,j+340))
