import { dayStart, knownBefore, matchDay } from './temporalForm'
import { analyze } from './calculations'
import { mean } from './portfolio'
import { randomSource } from './random'
import { singles, type Single } from './types'
import type { HistoricalMatch } from './backtesting'

type P=Record<Single,number>
type Sample={id:string;day:string;p:P;result:Single}
type Fit=(p:P)=>P
type Method='Marché'|'Platt'|'Isotonique'|'Intervalles'
const clip=(n:number)=>Math.max(.001,Math.min(.999,n))
function normalize(values:P):P {
  const p=singles.map(key=>clip(values[key]))
  const sum=p.reduce((a,b)=>a+b,0)
  return {'1':p[0]/sum,X:p[1]/sum,'2':p[2]/sum}
}
function fitPlatt(samples:{p:number;y:number}[],strength:number) {
  const sigmoid=(x:number)=>1/(1+Math.exp(-x))
  const logit=(p:number)=>Math.log(clip(p)/(1-clip(p)))
  let a=1,b=0
  for(let i=0;i<250;i++) {
    let da=0,db=0
    for(const s of samples) {
      const x=logit(s.p),error=sigmoid(a*x+b)-s.y
      da+=error*x;db+=error
    }
    a=Math.max(0,a-.07*(da/samples.length+strength*(a-1)))
    b-=.07*(db/samples.length+strength*b)
  }
  return (p:number)=>sigmoid(a*logit(p)+b)
}
function fitIsotonic(samples:{p:number;y:number}[],strength:number) {
  const blocks:{upper:number;n:number;y:number}[]=[]
  for(const s of [...samples].sort((a,b)=>a.p-b.p)) {
    const last=blocks.at(-1)
    if(last?.upper===s.p) {last.n++;last.y+=s.y}
    else blocks.push({upper:s.p,n:1,y:s.y})
    while(blocks.length>1) {
      const upper=blocks[blocks.length-1], lower=blocks[blocks.length-2]
      if(lower.y/lower.n<=upper.y/upper.n && lower.upper!==upper.upper) break
      blocks.splice(blocks.length-2,2,{upper:upper.upper,n:upper.n+lower.n,y:upper.y+lower.y})
    }
  }
  return (p:number)=>{
    const block=blocks.find(b=>b.upper>=p) ?? blocks.at(-1)!
    const weight=samples.length/(samples.length+strength*10)
    return weight*block.y/block.n+(1-weight)*p
  }
}
function fitBins(samples:{p:number;y:number}[],strength:number) {
  const bins=Array.from({length:10},()=>({n:0,y:0}))
  const bucket=(p:number)=>bins[Math.min(9,Math.floor(p*10))]
  for(const {p,y} of samples) { const b=bucket(p);b.n++;b.y+=y }
  return (p:number)=>{const b=bucket(p);return (b.y+strength*p)/(b.n+strength)}
}
function trainModel(train:Sample[],method:Method,strength:number):Fit {
  if(method==='Marché') return p=>p
  const fitter={Platt:fitPlatt,Isotonique:fitIsotonic,Intervalles:fitBins}[method]
  const fits=singles.map(key=>fitter(train.map(row=>({p:row.p[key],y:Number(row.result===key)})),strength))
  return p=>normalize({'1':fits[0](p['1']),X:fits[1](p.X),'2':fits[2](p['2'])})
}
function evaluate(rows:Sample[],predict:Fit) {
  return rows.map(row=>{
    const p=predict(row.p)
    return {id:row.id,day:row.day,p,result:row.result,
      brier:singles.reduce((s,k)=>s+(p[k]-Number(k===row.result))**2,0),logLoss:-Math.log(Math.max(1e-12,p[row.result]))}
  })
}
function pairedInterval(rows:{day:string;delta:number}[]) {
  const days=[...new Set(rows.map(r=>r.day))]
  if(days.length<8) return undefined
  const groups=days.map(day=>rows.filter(r=>r.day===day).map(r=>r.delta))
  const rng=randomSource(2024)
  const distribution=Array.from({length:3000},()=>mean(groups.flatMap(()=>groups[Math.floor(rng()*groups.length)]))).sort((a,b)=>a-b)
  return [distribution[75],distribution[2925]] as const
}
export function calibrationStudy(records:HistoricalMatch[]) {
  const unique=[...new Map(records.map(r=>[r.match.id,r])).values()]
  const dated=unique.map(row=>({row,day:matchDay(row.match)})).filter(r=>r.day)
  const days=[...new Set(dated.map(r=>r.day))].sort()
  if(days.length<4 || dated.length<20) return {reason:'Il faut au moins 20 résultats admissibles sur quatre journées distinctes.'} as const
  const split=Math.floor(days.length/2)
  const boundary=Math.min(days.length-1,split+Math.max(1,Math.floor(days.length/4)))
  const samples=(input:HistoricalMatch[]):Sample[]=>input.map(({match,result})=>({id:match.id,day:matchDay(match),p:analyze(match).probability,result}))
  const train=samples(knownBefore(dated.filter(r=>r.day<days[split]).map(r=>r.row),dayStart(days[split])))
  const validation=samples(knownBefore(dated.filter(r=>r.day>=days[split] && r.day<days[boundary]).map(r=>r.row),dayStart(days[boundary])))
  if(!train.length || !validation.length) return {reason:'Résultats horodatés insuffisants avant les coupures de validation et de test.'} as const
  const testRecords=dated.filter(r=>r.day>=days[boundary]).map(r=>r.row)
  const specs:{method:Method;values:number[]}[]=[
    {method:'Marché',values:[0]},{method:'Platt',values:[.01,.05,.2]},
    {method:'Isotonique',values:[10,30,100]},{method:'Intervalles',values:[10,30,100]}
  ]
  const fits=specs.map(({method,values})=>{
    const candidates=values.map(strength=>{
      const predict=trainModel(train,method,strength)
      return {method,strength,predict,validation:mean(evaluate(validation,predict).map(r=>r.logLoss))}
    })
    return candidates.reduce((a,b)=>a.validation<=b.validation?a:b)
  })
  const test=samples(testRecords)
  const reference=evaluate(test,fits[0].predict)
  const chosen=fits.slice(1).reduce((a,b)=>a.validation<=b.validation?a:b).method
  const scores=fits.map(fit=>{
    const out=evaluate(test,fit.predict)
    const bins=Array.from({length:10},(_,i)=>({i,n:0,forecast:0,hits:0}))
    for(const row of out) for(const key of singles) {
      const bin=bins[Math.min(9,Math.floor(row.p[key]*10))]
      bin.n++;bin.forecast+=row.p[key];bin.hits+=Number(row.result===key)
    }
    const intervals=fit.method==='Marché' ? undefined : {
      brier:pairedInterval(out.map((r,i)=>({day:r.day,delta:r.brier-reference[i].brier}))),
      logLoss:pairedInterval(out.map((r,i)=>({day:r.day,delta:r.logLoss-reference[i].logLoss})))
    }
    return {method:fit.method,strength:fit.strength,validation:fit.validation,brier:mean(out.map(r=>r.brier)),
      logLoss:mean(out.map(r=>r.logLoss)),intervals,bins:bins.filter(b=>b.n).map(b=>({i:b.i,n:b.n,predicted:b.forecast/b.n,observed:b.hits/b.n}))}
  })
  const preferred=scores.find(s=>s.method===chosen)!
  const enough=train.length>=200 && test.length>=150 && days.length-boundary>=8
  const recommended=enough && preferred.validation<scores[0].validation &&
    (preferred.intervals?.brier?.[1]??Infinity)<0 && (preferred.intervals?.logLoss?.[1]??Infinity)<0
  return {train:train.length,validation:validation.length,test:test.length,testDays:days.length-boundary,
    trainThrough:days[split-1],validationThrough:days[boundary-1],testFrom:days[boundary],scores,chosen,enough,recommended}
}
