import { refineAutopsy, simpleAutopsyBaseline, v9Conservative, v9Controlled } from './autopsyRefinement'
import type { HistoricalMatch } from './backtesting'
import { autopsy20 } from './autopsy20'
import { beamPortfolio, budgetFor } from './beam'
import { kickoffCohorts } from './chronology'
import { exactValidationConfig, searchValidationPortfolio, clusteredInterval } from './exactHitValidation'
import { portfolioExactHitProbability } from './exactHits'
import { analyze } from './calculations'
import { covers, simulate } from './simulation'
import type { Config, Ticket } from './types'

const thresholds=[20,19,18,17]
const names=['V7','V8','Baseline',v9Conservative,v9Controlled]
const average=(values:number[])=>values.reduce((sum,n)=>sum+n,0)/values.length

function assess(tickets:Ticket[],records:HistoricalMatch[],config:Config,sim:ReturnType<typeof simulate>[number]) {
  const indexed=Object.fromEntries(records.map(row=>[row.match.id,row]))
  const audit=autopsy20(tickets,indexed,config)
  const dc={helped:[0,0,0],hurt:[0,0,0],used:0}
  for(const t of tickets) {
    let hits=0,singles=0
    for(const p of t.picks) {
      const real=indexed[p.match.id].result
      const hit=Number(covers(p.market,real))
      hits+=hit
      if(p.market.length>1) {dc.used++;singles+=Number(analyze(p.match,config).favorite===real)}
      else singles+=hit
    }
    for(const [i,n] of thresholds.slice(0,3).entries()) {
      dc.helped[i]+=Number(hits>=n && singles<n)
      dc.hurt[i]+=Number(hits<n && singles>=n)
    }
  }
  const mass=sim.maximumDistribution
  const perfect=portfolioExactHitProbability(tickets,config)
  return {audit,dc,model:thresholds.map((n,i)=>i?Math.max(perfect,mass.slice(n).reduce((s,p)=>s+p,0)):perfect),
    expectedMax:mass.reduce((s,p,i)=>s+p*i,0)}
}

export function benchmarkAutopsy(records:HistoricalMatch[],progress:(value:number)=>void=()=>{},diagnosticOnly=false) {
  const days=kickoffCohorts(records,Infinity).filter(d=>d.games.length>=20)
  const split=Math.ceil(days.length/2)
  const inputs=days.flatMap(({date,games},index)=>{
    const period=index<split?'Validation':'Test'
    return [
      ...Array.from({length:games.length-19},(_,offset)=>({date,period,count:6,offset,games:games.slice(offset,offset+20)})),
      {date,period,count:20,offset:0,games:games.slice(0,20)},
    ]
  })
  const folds=inputs.map(({date,period,count,offset,games},index)=>{
    try {
      const matches=games.map(r=>r.match)
      const config=exactValidationConfig(count,false)
      const initial=beamPortfolio(matches,config,budgetFor(config,20),true)[0]
      const v7=searchValidationPortfolio(initial,config,'V7',new Map()).tickets
      const v8=searchValidationPortfolio(initial,config,'V8',new Map()).tickets
      const variants:{name:string;tickets:Ticket[];swaps?:number;evaluations?:number}[]=[{name:'V7',tickets:v7},{name:'V8',tickets:v8}]
      if(!diagnosticOnly) variants.push({name:'Baseline',tickets:simpleAutopsyBaseline(matches,config)},
        {name:v9Conservative,...refineAutopsy(initial,matches,config,false)},
        {name:v9Controlled,...refineAutopsy(initial,matches,config,true)})
      const sims=simulate(variants.map(v=>v.tickets),{iterations:8000,seed:config.seed^52981})
      const comparisons=variants.map(({name,tickets,swaps,evaluations},i)=>({name,swaps,evaluations,...assess(tickets,games,config,sims[i])}))
      return {date,period,count,offset,comparisons}
    } catch(error) {
      return {date,period,count,offset,error:String(error)}
    } finally {progress((index+1)/inputs.length)}
  })

  const summary=['Validation','Test'].flatMap(period=>[6,20].flatMap(count=>names.flatMap((name,i)=>{
    const selected=folds.filter(f=>f.period===period && f.count===count && f.comparisons?.[i])
    if(!selected.length) return []
    const rows=selected.map(f=>f.comparisons![i])
    const tickets=rows.flatMap(r=>r.audit.rows)
    const scores=tickets.map(r=>r.hits).sort((a,b)=>a-b)
    const n=scores.length
    const median=(scores[Math.floor((n-1)/2)]+scores[Math.floor(n/2)])/2
    const thresholdsSummary=thresholds.map((hits,j)=>{
      const dates=new Map<string,number[]>()
      for(const f of selected) {
        const day=dates.get(f.date) ?? []
        day.push(Number(f.comparisons![i].audit.bestHits>=hits)-Number(f.comparisons![0].audit.bestHits>=hits))
        dates.set(f.date,day)
      }
      return {hits,observed:average(rows.map(r=>Number(r.audit.bestHits>=hits))),model:average(rows.map(r=>r.model[j])),
        paired:clusteredInterval([...dates.values()].map(values=>({estimate:average(values),weight:values.length})),[-1,1])!}
    })
    const near=tickets.filter(t=>t.hits===18)
    return [{period,count,name,windows:rows.length,tickets:n,
      max:Math.max(...scores),mean:average(scores),median,meanMax:average(rows.map(r=>r.audit.bestHits)),
      meanDistance:20-average(scores),medianDistance:20-median,expectedMax:average(rows.map(r=>r.expectedMax)),
      similarity:average(rows.map(r=>r.audit.structure!.similarity)),maxSimilarity:Math.max(...rows.map(r=>r.audit.structure!.maxSimilarity)),
      diversity:average(rows.map(r=>r.audit.structure!.diversity)),effective:average(rows.map(r=>r.audit.structure!.effective)),
      histogram:Array.from({length:21},(_,d)=>scores.filter(n=>20-n===d).length),thresholds:thresholdsSummary,
      swaps:rows.reduce((s,r)=>s+(r.swaps ?? 0),0),near18:near.length,near19:tickets.filter(t=>t.hits===19).length,perfect:tickets.filter(t=>t.hits===20).length,
      accessible19:near.filter(t=>t.oneSwap).length,accessible20:near.filter(t=>t.best?.changes.length===2).length,
      accessible19to20:tickets.filter(t=>t.hits===19 && t.oneSwap).length,
      low:near.filter(t=>t.errors.some(e=>e.tags.includes('A'))).length,
      dc:[0,1,2].map(j=>({helped:rows.reduce((s,r)=>s+r.dc.helped[j],0),hurt:rows.reduce((s,r)=>s+r.dc.hurt[j],0)}))}]
  })))
  return {folds,summary,diagnosticOnly}
}

export type AutopsyBenchmark=ReturnType<typeof benchmarkAutopsy>
