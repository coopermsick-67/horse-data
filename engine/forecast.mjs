import {wps} from './wps.mjs'
import {check,stamp,priorBound,mean,sum,gross,implied,distribution,orderChance,prng} from './math.mjs'
export const version='MAC-MKT-1.0'
const clean=x=>typeof x==='string'&&x.trim().length>0&&x.length<=240
const key=x=>x.trim().toLowerCase().replace(/\s+/g,' ')
const uniq=a=>new Set(a).size===a.length
const iso=n=>new Date(n).toISOString()
const r6=x=>x==null?null:+x.toFixed(8)
export function shape(x,keys){
 check(x&&typeof x==='object'&&!Array.isArray(x),'Expected an object.')
 for(const k of Object.keys(x))check(keys.split(' ').includes(k),'Unexpected field '+k+'. Keep outcomes separate.')
}
export function identify(c){
 check(clean(c.track)&&clean(c.jurisdiction)&&Number.isInteger(c.number)&&c.number>0&&c.number<100&&/^\d{4}-\d\d-\d\d$/.test(c.date),'Supply the track, jurisdiction, local YYYY-MM-DD and race number.')
 stamp(c.date+'T12:00Z')
 return [c.jurisdiction,c.track,c.date,'r'+c.number].map(x=>encodeURIComponent(key(x))).join('~')
}
function features(h,c,cutoff,refs){
 const past=h.past??[]
 check(Array.isArray(past)&&past.length<=10&&uniq(past.map(x=>x.ran?.slice(0,10)))&&uniq(past.map(x=>priorBound(x.ran))),'Use up to ten distinct past runs per horse.')
 for(let run of past){
  shape(run,'ran source finish field speed early late margin surface metres class trip')
  let s=refs.get(run.source)
  check(s&&priorBound(run.ran)<cutoff&&priorBound(run.ran)<stamp(s.collected)&&(!s.published||priorBound(run.ran)<stamp(s.published)),'Past run must precede its cited source and the cutoff.')
  for(let k of ['finish','field','speed','early','late','margin','metres'])if(run[k]!=null)check(Number.isFinite(run[k]),'Invalid '+k)
  if(run.finish!=null)check(Number.isInteger(run.finish)&&run.finish>0&&run.finish<=(run.field??100),'Invalid previous finish.')
  if(run.field!=null)check(Number.isInteger(run.field)&&run.field>0,'Invalid previous field size.')
 }
 const sorted=[...past].sort((a,b)=>priorBound(b.ran)-priorBound(a.ran)),fig=sorted.slice(0,5).map(x=>x.speed).filter(Number.isFinite),avg=mean(fig)
 const vals=k=>sorted.slice(0,3).map(x=>x[k]).filter(Number.isFinite)
 return {runsObserved:past.length,daysSinceSeen:past.length&&sorted[0].ran.length>10?Math.floor((stamp(c.post)-stamp(sorted[0].ran))/86400000):null,
 recentSpeed:avg,peak:fig.length?Math.max(...fig):null,trend:fig.length>=2?fig[0]-fig.at(-1):null,
 volatility:fig.length>1?Math.sqrt(sum(fig.map(x=>(x-avg)**2))/(fig.length-1)):null,
 meanFinish:mean(vals('finish')),early:mean(vals('early')),late:mean(vals('late')),
 sameSurface:past.filter(x=>c.surface&&x.surface&&key(x.surface)===key(c.surface)).length,
 nearDistance:past.filter(x=>x.metres&&c.metres&&Math.abs(x.metres/c.metres-1)<=.1).length,
 missing:['jockey','trainer','style','gate','weight','past'].filter(k=>k==='past'?!past.length:h[k]==null)}
}
export function forecast(c,now=Date.now()){
 shape(c,'showPool track jurisdiction number date post cutoff discipline surface metres class conditions complete scratchesChecked kind observed sources oddsSource runners speedScale demo')
 const id=identify(c),post=stamp(c.post),cut=stamp(c.cutoff)
 check(cut<=now&&cut<post,'Cutoff must precede post and cannot be in the future.')
 check(Math.abs(stamp(c.date+'T12:00Z')-post)<=26*3600000,'Post conflicts with local race date.')
 check(['flat_thoroughbred','harness','quarter_horse','jumps','other'].includes(c.discipline),'Confirm racing discipline.')
 check(['live','morning_line','none'].includes(c.kind),'Specify live, morning_line or none.')
 for(let k of ['complete','scratchesChecked','demo','showPool'])if(c[k]!=null)check(typeof c[k]==='boolean','Expected true/false for '+k)
 if(c.metres!=null)check(c.metres>0&&Number.isFinite(c.metres),'Invalid distance in metres.')
 check(Array.isArray(c.sources)&&c.sources.length&&c.sources.length<=40,'Cite the racecard and other inputs.')
 const refs=new Map()
 for(let s of c.sources){
  shape(s,'id ref collected published status covers')
  check([s.id,s.ref,s.covers].every(clean)&&!refs.has(s.id)&&['official','licensed','user','unverified'].includes(s.status),'Invalid, duplicate or uncited source.')
  let t=stamp(s.collected)
  check(t<=cut&&(!s.published||stamp(s.published)<=t),'Source is newer than cutoff or published after collection.')
  refs.set(s.id,s)
 }
 check(Array.isArray(c.runners)&&c.runners.length<=48&&c.runners.length,'Missing entries.')
 const h=c.runners.filter(x=>!x.scratched)
 check(h.length>0&&h.length<=32,'No active runners or too many. Check for cancellation.')
 const featuresMap=new Map()
 for(let x of c.runners){
  shape(x,'program name horseId source odds scratched interest gate jockey jockeyId trainer trainerId weight age style past note')
  check(typeof x.program==='string'&&/^[1-9]\d?[A-Z]?$/.test(x.program)&&clean(x.name)&&refs.has(x.source),'Use a unique program number as text, a horse name and a cited entry source.')
  for(let k of ['horseId','interest','jockey','trainer','trainerId','jockeyId','note'])if(x[k]!=null)check(clean(x[k]),'Invalid '+k)
  for(let k of ['age','gate','weight'])if(x[k]!=null)check(Number.isFinite(x[k])&&x[k]>0,'Invalid '+k)
  if(x.scratched!=null)check(typeof x.scratched==='boolean','Use true or false for scratched.')
  if(x.style)check(['E','EP','P','S','unknown'].includes(x.style),'Unknown running style.')
  featuresMap.set(x.program,features(x,c,cut,refs))
 }
 for(let k of ['program','name','horseId'])check(uniq(c.runners.map(x=>x[k]).filter(Boolean).map(key)),'Duplicate runner '+k)
 const warnings=[],reasons=[],n=h.length
 const mode=c.demo?'fictional demonstration':now>=post?'retrospective replay':'pre-race'
 if(!c.complete)reasons.push('Full field unconfirmed.')
 if(!c.scratchesChecked)reasons.push('Scratches unconfirmed.')
 if(c.kind==='none')reasons.push('No timed win prices.')
 if(c.kind==='morning_line')warnings.push('Morning line only. These are advance estimates.')
 if(c.sources.some(s=>s.status==='unverified'))reasons.push('Unverified source. Resolve before computing.')
 if(c.sources.some(s=>s.status==='user'))warnings.push('User-supplied evidence. Verification depends on the supplied record.')
 if(c.kind!=='none'){
  let src=refs.get(c.oddsSource)
  check(src&&stamp(c.observed)<=stamp(src.collected)&&(!src.published||stamp(src.published)<=stamp(c.observed)),'Win board needs an observation time, no later than collection, and a cited source.')
  if(c.kind==='live'&&(mode==='pre-race'?now:cut)-stamp(c.observed)>120000)warnings.push('Odds more than two minutes old. Refresh before relying on them.')
  if(h.some(x=>x.odds==null||x.odds===''))reasons.push('Win odds missing for an active runner. Do not normalize a partial board.')
  for(let x of h)if(x.odds!=null&&x.odds!=='')gross(x.odds)
 }
 if(!uniq(h.map(x=>key(x.interest??x.program.replace(/[A-Z]$/,'')))))reasons.push('Coupled betting interests cannot be split into horse probabilities.')
 if(n<3)warnings.push('Only '+n+' active. Unavailable positions are null.')
 if(n===1)reasons.push('Walkover. No competitive forecast.')
 if(!c.class||!c.surface||!c.metres)warnings.push('Some race conditions missing.')
 const pace=h.filter(x=>x.style==='E').map(x=>x.program)
 const unknown=h.filter(x=>!x.style||x.style==='unknown').length
 const speed=h.map(x=>featuresMap.get(x.program).recentSpeed).filter(Number.isFinite)
 if(speed.length&&!c.speedScale)warnings.push('Speed scale missing. Do not compare across providers.')
 if(speed.length<n)warnings.push('Partial or absent speed history. No imputation in the market baseline.')
 const report={raceId:id,track:c.track,date:c.date,number:c.number,post:c.post,discipline:c.discipline,jurisdiction:c.jurisdiction,surface:c.surface,metres:c.metres,class:c.class,conditions:c.conditions,mode,cutoff:c.cutoff,generated:iso(now),observed:c.observed,kind:c.kind,field:n,scratches:c.runners.filter(x=>x.scratched).map(x=>x.program),model:reasons.length?'research-only':version,
 status:reasons.length?'incomplete':'market baseline',warnings,reasons,sources:c.sources,
 pace:{frontRunners:pace,unknown,scenario:pace.length>1?'Potential contest for the lead':pace.length===1?'One identified early leader':'No confirmed leader'},
 fieldAnalysis:h.map(x=>{let f=featuresMap.get(x.program);return {program:x.program,name:x.name,odds:x.odds,style:x.style,jockey:x.jockey,trainer:x.trainer,note:x.note,features:{...f,speedVsObservedField:c.speedScale&&f.recentSpeed!=null&&speed.length>1?f.recentSpeed-mean(speed):null}}}),
 decision:'No independent edge established. Pass on value claims.',validation:'The market benchmark uses no fitted parameters. Order estimates assume proportional redistribution, distinct finishers and no dead heat. Form and pace are separate research context.',uncertainty:null}
 report.wps=wps(c,report,now)
 if(reasons.length)return report
 const w=implied(h.map(x=>x.odds)),d=distribution(w)
 const format=x=>({order:x.indices.map(i=>h[i].program),p:r6(x.p)})
 Object.assign(report,{orders:d.orders.map(format),pairs:d.pairs.map(format),overround:sum(h.map(x=>1/gross(x.odds)))-1,equalWin:1/n,orderSize:Math.min(n,3),tiedBest:d.orders.length>1&&Math.abs(d.orders[0].p-d.orders[1].p)<1e-13})
 report.fieldAnalysis.forEach((x,i)=>{
  let [first,second,third]=d.marginal[i]
  Object.assign(x,{first:r6(first),second:r6(second),third:n>2?r6(third):null,top2:r6(Math.min(1,first+second)),top3:r6(Math.min(1,first+second+third)),expectedRank:r6(1+sum(w.map((v,j)=>i===j?0:v/(v+w[i])))),breakEvenWin:r6(1/gross(x.odds))})
 })
 report.fieldAnalysis.sort((a,b)=>b.first-a.first)
 return report
}
export function combinations(report,orders){
 check(report.orders&&orders?.length>0&&orders.length<=60,'Use a complete race and up to 60 combinations.')
 let a=report.fieldAnalysis,w=implied(a.map(x=>x.odds))
 return orders.map(o=>{let p=orderChance(w,o.map(k=>a.findIndex(x=>x.program===k)));return {order:o,probability:p,grossBreakEvenPerUnit:1/p}})
}
export function simulate(report,seed=42,tolerance=.01){
 check(report.orders&&Number.isInteger(seed)&&tolerance>=.003&&tolerance<=.05,'Use a complete board, integer seed and tolerance 0.003–0.05.')
 const a=report.fieldAnalysis,n=a.length,k=Math.min(3,n),w=implied(a.map(x=>x.odds)),rng=prng(seed)
 let counts=a.map(()=>[0,0,0]),trials=0,half=1,hit=0,exact=report.orders[0].order
 const worst=Math.ceil(1.96**2*.25/tolerance**2)
 while(trials<120000&&half>tolerance){
  for(let t=0;t<1000;t++){
   let ix=[],left=1
   for(let i=0;i<k;i++){
    let u=rng()*left,j,last
    for(j=0;j<n;j++)if(!ix.includes(j)){last=j;u-=w[j];if(u<=0)break}
    ix.push(last);left-=w[last];counts[last][i]++
   }
   trials++;if(ix.every((j,i)=>a[j].program===exact[i]))hit++
  }
  half=1.96*.5/Math.sqrt(trials)
 }
 return {type:'Synthetic proportional draws. Sampling error only. Pace effects have not been fitted.',seed,trials,worstRequired:worst,tolerance,approximateMax95HalfWidth:half,converged:half<=tolerance,order:exact,orderFrequency:hit/trials,analytic:report.orders[0].p,field:a.map((x,i)=>({program:x.program,positions:counts[i].slice(0,k).map(x=>x/trials)}))}
}
