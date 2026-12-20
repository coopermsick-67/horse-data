import {createServer} from 'node:http'
import {readFileSync,existsSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {journal,summary,day,iso} from './journal.mjs'
import {ticket,paper} from './paper.mjs'
import {refresh} from './feed.mjs'
import {fileURLToPath} from 'node:url'
const home=process.env.MAC_JOURNAL_HOME||join(process.env.LOCALAPPDATA||homedir(),'MACEquine','data')
mkdirSync(home,{recursive:true})
const options=join(home,'settings.json')
const config=existsSync(options)?JSON.parse(readFileSync(options,'utf8')):{}
const db=journal(join(home,'history.sqlite'))
const port=47831,host='127.0.0.1'
const every=10*60000
let running=false,next=null
async function update(){
 if(running)return
 running=true
 try{
  const r=await refresh(db,{config})
  console.log(r.finished,r.seen,'race updates',r.issues.length,'warnings')
  if(!r.seen&&process.argv.includes('--once'))process.exitCode=1
 }catch(e){db.log({started:iso(Date.now()),finished:iso(Date.now()),issues:['Update failed. Check storage and settings.']})}
 finally{running=false;next=iso(Date.now()+every)}
}
if(process.argv.includes('--once')){await update();db.close()}
else{
 const assets=new Map(['index.html','app.js','style.css'].map((n,i)=>[i?'/'+n:'/',[readFileSync(fileURLToPath(new URL('web/'+n,import.meta.url))),['text/html','text/javascript','text/css'][i]]]))
 const server=createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
  const send=(code,data,type='application/json')=>{res.writeHead(code,{'Content-Type':type+'; charset=utf-8'});res.end(Buffer.isBuffer(data)?data:JSON.stringify(data))}
  if(req.headers.host!==host+':'+port||req.method!=='GET')return send(403,{})
  try{
   const url=new URL(req.url,'http://'+host)
   if(url.pathname==='/health')return send(200,{service:'MACEquine',running})
   if(url.pathname==='/journal'){
    const today=day(Date.now()),date=url.searchParams.get('day')||today
    if(!/^\d{4}-\d\d-\d\d$/.test(date))return send(400,{})
    const rows=db.rows(date)
    return send(200,{date,today,running,next,dates:db.dates(),report:db.last(),paper:paper(rows),stats:summary(rows),totals:db.totals(),
     races:rows.map(({versions,...r})=>({...r,ticket:ticket({...r,versions}),versions:versions.map(({field,...v})=>v)}))})
   }
   const file=assets.get(url.pathname)
   if(file)return send(200,...file)
   return send(404,{})
  }catch{return send(500,{error:'Read failed'})}
 })
 server.on('error',e=>{console.error(e.code);db.close();process.exit(1)})
 server.listen(port,host,async()=>{
  console.log('Journal listening at http://127.0.0.1:47831/')
  if(process.env.MAC_OFFLINE==='1')return
  async function loop(){await update();setTimeout(loop,every)}
  await loop()
 })
}
