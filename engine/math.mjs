export function check(ok,msg){if(!ok)throw Error(msg)}
export function stamp(x){
  check(typeof x==='string' && /^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,6})?)?(Z|[+-]\d\d:\d\d)$/.test(x),'Use an ISO date and time with Z or UTC offset.')
  const n=Date.parse(x)
  check(Number.isFinite(n)&&new Date(x.slice(0,10)+'T00:00Z').toISOString().slice(0,10)===x.slice(0,10),'Invalid calendar date.')
  return n
}
export const sum=a=>a.reduce((s,x)=>s+x,0)
export const mean=a=>a.length?sum(a)/a.length:null
export const norm=a=>{const s=sum(a);check(s>0&&isFinite(s)&&a.every(x=>x>0),'Invalid weights.');return a.map(x=>x/s)}
export const softmax=a=>{let m=Math.max(...a);return norm(a.map(x=>Math.exp(Math.max(-60,x-m))))}
export function gross(quote){
  let v=String(quote).trim().toUpperCase()
  if(['EVS','EVEN','EVENS'].includes(v))return 2
  let m=v.match(/^(\d+(?:\.\d+)?)(?:[/-](\d+(?:\.\d+)?))?$/)
  let d=/^D:\d+(\.\d+)?$/.test(v)?+v.slice(2):m?1+Number(m[1])/Number(m[2]??1):NaN
  check(d>1&&d<=10001,'Invalid win odds. Use 5/2, 5-2, EVEN, 3 for 3/1 or D:3.5 for gross decimal.')
  return d
}
export const implied=q=>norm(q.map(v=>1/gross(v)))
export function distribution(win,exponents=[1,1],limit=6){
  const n=win.length,k=Math.min(3,n),w=[norm(win),...exponents.map(b=>norm(win.map(v=>v**b)))]
  const marginal=win.map(()=>[0,0,0]),orders=[],pairs=[]
  let total=0
  function visit(picked,p){
    let t=picked.length
    if(t===k){total+=p;orders.push({indices:picked,p});return}
    const a=w[t];let den=0
    for(let j=0;j<n;j++)if(!picked.includes(j))den+=a[j]
    for(let j=0;j<n;j++)if(!picked.includes(j)){
      let q=p*a[j]/den,seq=[...picked,j]
      marginal[j][t]+=q
      if(t===1)pairs.push({indices:seq,p:q})
      visit(seq,q)
    }
  }
  check(n>=1&&n<=32,'Expected 1–32 eligible runners.')
  visit([],1)
  for(let t=0;t<k;t++)check(Math.abs(sum(marginal.map(a=>a[t]))-1)<1e-8,'Position mass error.')
  check(Math.abs(total-1)<1e-8&&marginal.every(row=>row.every(x=>x>=0&&x<=1+1e-9)&&sum(row)<=1+1e-9),'Order mass error.')
  const top=a=>a.sort((x,y)=>y.p-x.p).slice(0,limit)
  return {marginal,orders:top(orders),pairs:top(pairs),total}
}
export function orderChance(win,indices,exponents=[1,1]){
  check(indices.length>0&&indices.length<=3&&new Set(indices).size===indices.length&&indices.every(i=>win[i]>0),'Order must use different eligible runners.')
  return indices.reduce((p,i,t)=>{
    let w=win.map(x=>x**([1,...exponents][t]))
    return p*w[i]/sum(w.filter((_,j)=>!indices.slice(0,t).includes(j)))
  },1)
}
export function prng(seed){
  let s=seed>>>0
  return ()=>{s=(s+0x6D2B79F5)>>>0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296}
}

// A calendar date is never a made-up post time. Use an upper bound for
// ordering and cutoff validation through the end of that day in UTC-12.
export function priorBound(v){
 if(typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v))return stamp(v+'T00:00Z')+36*3600000-1
 return stamp(v)
}
