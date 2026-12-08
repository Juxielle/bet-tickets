import { analyze } from './calculations'
import type { HistoricalMatch } from './backtesting'
import { kickoffCohorts } from './chronology'
import { optimizeCoverage } from './coverageOptimization'
import { exactHitMetrics, portfolioExactHitProbability, refineExactHits } from './exactHits'
import { optimize } from './optimizer'
import { covers, simulate } from './simulation'
import { defaults, type Ticket } from './types'

export const exactStrategies=['A · Meilleur individuel','B · Indépendants','C · Hybride diversifié',
  'D · V8 Exact-Hit','E · Multi-Market V7','F · Monte Carlo V7.1'] as const

export function benchmarkExactHits(records:HistoricalMatch[],progress:(value:number)=>void=()=>{}) {
  const days=kickoffCohorts(records,Infinity).filter(r=>r.games.length>=10)
  const split=Math.ceil(days.length/2)
  const inputs=days.flatMap(({date,games},i)=>[10,20,30].filter(size=>games.length>=size)
    .map(size=>({date,size,period:i<split?'Validation':'Test',games:games.slice(0,size)})))
  const folds=inputs.map(({date,size,period,games},i)=>{
    const matches=games.map(r=>r.match)
    const config={...defaults,count:3,fixed:size,computeLevel:0,overlap:100,exposure:0,outsiders:true,
      multiMarket:true,pivotAware:true,adaptiveMode:3}
    const solve=(settings=config)=>optimize(matches,settings,undefined,undefined,false).tickets
    const individual=[0,1,2].map(offset=>solve({...config,count:1,marketObjective:1,seed:config.seed+offset})[0])
    const best=individual.reduce((a,b)=>a.picks.reduce((p,x)=>p*x.probability,1)>=b.picks.reduce((p,x)=>p*x.probability,1)?a:b)
    const baseline=solve()
    const exact=refineExactHits(baseline,config)
    const mc=optimizeCoverage(baseline,config)
    const portfolios=[individual.map(()=>best),individual,solve({...config,multiMarket:false,pivotAware:false,adaptiveMode:0}),exact.tickets,baseline,mc.tickets]
    const simulations=simulate(portfolios,{iterations:20000,seed:config.seed ^ 70219,denseThresholds:true})
    const outcomes=new Map(games.map(r=>[r.match.id,r.result]))
    const assessments=portfolios.map((tickets,index)=>{
      const metrics=exactHitMetrics(tickets,config,simulations[index])
      const observed=tickets.map((t,j)=>{
        const misses=t.picks.filter(p=>!covers(p.market,outcomes.get(p.match.id)!)).map(p=>p.match.id)
        return {ticket:j+1,hits:t.picks.length-misses.length,misses}
      })
      const best=Math.max(...observed.map(r=>r.hits))
      const bottlenecks=metrics.markets.map(({match})=>({match,misses:observed.filter(t=>t.hits>=size-4 && t.hits<size && t.misses.includes(match.id)).length}))
        .filter(r=>r.misses).sort((a,b)=>b.misses-a.misses)
      return {strategy:exactStrategies[index],metrics,observed,best,bottlenecks,
        swaps:index===3?exact.swaps.length:index===5?mc.swaps.length:0}
    })
    progress((i+1)/inputs.length)
    return {date,size,period,assessments,swaps:exact.swaps,converged:exact.converged}
  })
  const summary=['Validation','Test'].flatMap(period=>[10,20,30].flatMap(size=>exactStrategies.flatMap((strategy,i)=>{
    const rows=folds.filter(f=>f.size===size && f.period===period).map(f=>f.assessments[i])
    if(!rows.length) return []
    const average=(metric:(row:typeof rows[number])=>number)=>rows.reduce((sum,row)=>sum+metric(row),0)/rows.length
    const best=rows.map(row=>row.best).sort((a,b)=>a-b)
    const n=best.length
    return [{period,size,strategy,series:n,tickets:rows.reduce((sum,r)=>sum+r.observed.length,0),
      perfectTickets:rows.flatMap(r=>r.observed).filter(t=>t.hits===size).length,
      thresholds:rows[0].metrics.thresholds.map(({hits},index)=>({hits,modeled:average(r=>r.metrics.thresholds[index].probability),
        observed:average(r=>Number(r.best>=hits))})),
      expectedMax:average(r=>r.metrics.expectedMax),meanMax:average(r=>r.best),
      medianMax:(best[Math.floor((n-1)/2)]+best[Math.floor(n/2)])/2,
      duplicates:average(r=>r.metrics.duplicates),coverage:average(r=>r.metrics.coverage),
      doubles:average(r=>r.metrics.doubles/r.observed.length),swaps:rows.reduce((sum,r)=>sum+r.swaps,0)}]
  })))
  return {folds,summary}
}

export function historicalPerfect20(tickets:Ticket[],records:Record<string,HistoricalMatch>,config=defaults) {
  return tickets.flatMap((t,i)=>{
    if(t.picks.length!==20 || !t.picks.every(p=>records[p.match.id] && covers(p.market,records[p.match.id].result))) return []
    return [{ticket:i+1,method:t.method,doubles:t.picks.filter(p=>p.market.length>1).length,
      matches:t.picks.map(p=>{
        const {match}=p
        const result=records[match.id].result
        const analysis=analyze(match,config)
        const probability={actualProbability:analysis.probability[result],uncertainty:analysis.uncertainty,
          covered:tickets.filter(other=>other.picks.some(q=>q.match.id===match.id && covers(q.market,result))).length}
        return {match,market:p.market,result,selectedProbability:p.probability,...probability}
      }),perfect:portfolioExactHitProbability([t],config)}]
  })
}
