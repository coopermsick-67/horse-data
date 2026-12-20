import {distribution,softmax,mean,stamp,priorBound,implied,sum} from './math.mjs'
import {fit} from './weights.mjs'

export const wpsVersion='MAC-WPS-2.1'
export const study={
 version:wpsVersion,objective:'Maximize expected number of qualifying finishes for one horse, not cash return.',
 market:'Complete board first. Fitted models provide a separate check. No demonstrated profit or live US calibration.',
 form:{races:fit.form.races,full:fit.full.test,formOnly:fit.form.test,split:'Time of collection, not verified race cutoff. Last block has 67 races.'},
 derby:{years:fit.derbyYears,role:'Experimental Kentucky Derby only. A single holdout cannot validate this model.'},
 saratoga:{races:fit.saratoga.races,loss:fit.saratoga.test,role:'Saratoga juveniles only. Archived prices, timing unverified. Joint loss compares Harville and fit.'}
}
const rnd=x=>+x.toFixed(7)
function ranks(h,prob,model,exp=[1,1]){
 const {marginal}=distribution(prob,exp)
 const rows=h.map((runner,i)=>{
  const [first,second,third]=marginal[i]
  return {program:runner.program,name:runner.name,win:rnd(first),place:rnd(first+second),show:rnd(first+second+third),
   expectedLegs:rnd(3*first+2*second+third)}
 })
 rows.sort((a,b)=>b.expectedLegs-a.expectedLegs||b.win-a.win||a.program.localeCompare(b.program,'en',{numeric:true}))
 return {model,rows,topThree:rows.slice(0,3),tied:rows.filter(x=>x.expectedLegs===rows[0].expectedLegs).map(x=>x.program)}
}
function model(h,matrix,params,id){
 const logits=matrix.map(x=>sum(params.coefficients.map((b,j)=>x[j]*b)))
 return ranks(h,softmax(logits),id)
}
function independent(c,h){
 const history=h.map(r=>[...(r.past||[])].sort((x,y)=>priorBound(y.ran)-priorBound(x.ran)).slice(0,3))
 const derby=/^churchill downs$/i.test(c.track.trim())&&/\bkentucky derby\b/i.test(c.class||'')&&c.metres>=1990&&c.metres<=2030&&/^dirt$/i.test(c.surface||'')
 if(derby){
  if(!/^beyer( speed figures?)?$/i.test(c.speedScale||'')||history.some(a=>!a[0]?.finish||!a.some(x=>x.speed>=30&&x.speed<=130)))return {reason:'Derby research requires verified prep finishes and Beyer figures throughout.'}
  const matrix=history.map(r=>[(Math.min(r[0].finish,10)-5)/3,(mean(r.map(x=>x.speed).filter(v=>v>=30&&v<=130))-90)/10])
  return {derby:model(h,matrix,fit.derby,'DERBY-RESEARCH-1'),reason:'Single holdout Derby. Research only.'}
 }
 if(h.length>16)return {reason:'Outside trained field size.'}
 if(history.some(a=>!a.length||a.some(r=>!r.finish)))return {reason:'Need the latest prior finish for each starter. No imputed form.'}
 const matrix=history.map(a=>{
  const f=a.map(r=>Math.min(10,r.finish))
  return [(f[0]-5)/3,(mean(f)-5)/3]
 })
 const form=model(h,matrix,fit.form,'FORM-1')
 const gates=h.map(x=>x.gate)
 const kg=h.map(x=>x.weight)
 if(kg.every(w=>w>=106&&w<=165))kg.forEach((v,i)=>kg[i]=v/2.20462262185)
 if(!kg.every(w=>w>=48&&w<=75)||!gates.every(z=>Number.isInteger(z)&&z>=1&&z<=h.length)||new Set(gates).size!==h.length)
  return {form,reason:'Full model needs distinct contiguous starting gates and consistent assigned weights.'}
 const avg=mean(kg)
 matrix.forEach((x,i)=>x.push((gates[i]-1)/(h.length-1)-.5,(kg[i]-avg)/3))
 return {form,full:model(h,matrix,fit.full,'FORM-GATE-1')}
}
export function wps(c,report,now){
 const h=c.runners.filter(r=>!r.scratched)
 const formMissing=h.filter(r=>!r.past?.length||[...r.past].sort((a,b)=>priorBound(b.ran)-priorBound(a.ran)).slice(0,3).some(v=>!v.finish)).map(x=>x.program)
 const diagnostics={active:h.length,formMissing,formCompleteCount:h.length-formMissing.length,
  stylesKnown:h.length-report.pace.unknown,earlySpeed:report.pace.frontRunners,
  sameSurfaceEvidence:report.fieldAnalysis.filter(r=>r.features.sameSurface>0).map(r=>r.program),
  dateOnlyRuns:h.flatMap(r=>r.past||[]).filter(v=>v.ran.length===10).length,
  minutesToPost:Math.round((stamp(c.post)-now)/60000),oddsAgeSeconds:c.observed&&c.kind!=='none'?Math.round((now-stamp(c.observed))/1000):null,
  showPool:c.showPool===true?'offered':c.showPool===false?'unavailable':'unknown'}
 const base={diagnostics,version:wpsVersion,mode:report.mode,kind:c.kind,objective:study.objective}
 const skip=reason=>({...base,status:'pass',pick:null,topThree:[],reason})
 if(report.mode==='retrospective replay')return skip('Past post. No new WPS pick.')
 if(c.discipline!=='flat_thoroughbred'||h.length<4)return skip('Requires at least four active flat thoroughbreds. Confirm available pools.')
 if(c.showPool===false)return skip('No show pool. Do not present a WPS selection.')
 const missing=report.reasons.filter(r=>r!=='No timed win prices.')
 if(missing.length)return skip(missing.join(' '))
 if(c.kind==='live'&&now-stamp(c.observed)>120000)return skip('Refresh the stale win board.')
 const checks=independent(c,h)
 let main
 const caution=['Probabilities refer to finish positions. Verify available pools and late scratches. No payout or profit estimate.']
 if(formMissing.length)caution.push('Missing prior finishes for '+formMissing.length+' of '+h.length+'. Do not describe this as a complete form comparison.')
 if(c.showPool==null)caution.push('Show pool unconfirmed. Report finish probabilities only.')
 if(!diagnostics.stylesKnown)caution.push('Pace scenario unverified.')
 if(diagnostics.minutesToPost>30)caution.push('Early snapshot. Recheck the field, surface and odds near post.')
 if(c.kind!=='none'){
  const p=implied(h.map(x=>x.odds))
  main=ranks(h,p,'MAC-MKT-1.0')
  if(c.kind==='morning_line')caution.push('Advance morning line. Recheck live prices.')
  if(c.kind==='live'&&/^saratoga(?: race course)?$/i.test(c.track.trim())&&h.every(x=>x.age===2)&&h.length<=11){
   const [b1,b2,b3]=fit.saratoga.exponents
   checks.juvenile=ranks(h,softmax(p.map(x=>Math.log(x)*b1)),'SAR-JUV-1',[b2,b3])
  }
 }else{
  if(!checks.form)return {...skip(checks.reason||'No complete price board or eligible form history.'),checks}
  main=checks.form
  caution.push('Experimental form-only ranking. No timed price board. No verified live calibration.')
 }
 const alternate=checks.form
 if(main.tied.length>1&&alternate){
  const among=alternate.rows.filter(x=>main.tied.includes(x.program))
  if(among.length>1&&among[0].expectedLegs>among[1].expectedLegs){
   main.rows.sort((a,b)=>b.expectedLegs-a.expectedLegs||alternate.rows.findIndex(x=>x.program===a.program)-alternate.rows.findIndex(x=>x.program===b.program))
   main.topThree=main.rows.slice(0,3)
   main.tieBreak='Recent form separated tied leaders.'
  }
 }
 if(main.tied.length>1&&!main.tieBreak)caution.push('Tied leaders. Program order breaks the display tie only.')
 const pick=main.rows[0]
 const edge=main.rows.filter(x=>x.expectedLegs===main.rows[2].expectedLegs)
 if(edge.length>1&&main.rows[3]?.expectedLegs===main.rows[2].expectedLegs){
  diagnostics.tiedAtCutoff=edge.map(x=>x.program)
  caution.push('Tie across the top-three cutoff. Show every tied program.')
 }
 diagnostics.winGap=rnd(pick.win-main.rows[1].win)
 diagnostics.legsGap=rnd(pick.expectedLegs-main.rows[1].expectedLegs)
 if(main.tied.length>1&&!main.tieBreak)return {...base,...main,status:'tie',pick:null,checks,caution,reason:'No unique WPS leader.'}
 const disagreements=Object.values(checks).filter(x=>x?.rows&&!x.tied.includes(pick.program)).map(x=>({model:x.model,leader:x.rows[0].program}))
 if(disagreements.length)caution.push('Model disagreement. Check pace, trip and class before interpreting the ranking.')
 return {...base,...main,status:c.kind==='none'?'experimental':c.kind==='live'?'market':'advance',pick,checks,disagreements,caution}
}

// Exact joint coverage for the requested group under the primary price model.
// A horse cannot occupy two positions. Include all permutations once.
export function coverage(report,programs){
 if(!programs?.length)return
 if(!report.orders||report.wps?.status==='pass')return {unavailable:true}
 const selected=new Set(programs),rows=report.fieldAnalysis
 if(selected.size!==programs.length||programs.length>8||!programs.every(n=>rows.some(h=>h.program===n)))throw Error('Select unique active programs, at most eight.')
 const p=implied(rows.map(h=>h.odds))
 const mass=[0,0,0,0]
 const visit=(left,total,depth,hits,prob)=>{
  if(depth===3){mass[hits]+=prob;return}
  for(const i of left)visit(left.filter(j=>j!==i),total-p[i],depth+1,hits+Number(selected.has(rows[i].program)),prob*p[i]/total)
 }
 visit(rows.map((_,i)=>i),sum(p),0,0,1)
 return {programs,model:report.model,kind:report.kind,none:rnd(mass[0]),any:rnd(sum(mass.slice(1))),exactlyOne:rnd(mass[1]),atLeastTwo:rnd(mass[2]+mass[3]),three:rnd(mass[3]),meaning:'Count of selected starters in the first three. Finish events only, not settlement or profit.'}
}
