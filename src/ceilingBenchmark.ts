import { coverageVariant, optimizeCoverage } from './coverageOptimization'
import { kickoffCohorts } from './chronology'
import { auditCeiling } from './ceilingAudit'
import { ceilingObjectives, refineCeiling } from './ceilingRefinement'
import { optimize } from './optimizer'
import { covers } from './simulation'
import { defaults, type Ticket } from './types'
import type { HistoricalMatch } from './backtesting'

const variants = [
  {label:'Multi-Market', multiMarket:true,pivotAware:true,adaptiveMode:3,marketObjective:4},
  {label:'1X2', multiMarket:true,pivotAware:true,adaptiveMode:3,marketObjective:4,double:false},
  {label:'Hybrid',method:16}, {label:'Pivot',pivotAware:true,method:5},
  {label:'Max Hit',adaptiveMode:4}, {label:'Robust',multiMarket:true,marketObjective:2},
  {label:'Portfolio Optimizer',method:15},
]
export const baselineCeiling = variants[0].label

export function pairedDoubles(simple: Ticket[], expanded: Ticket[], records: HistoricalMatch[]) {
  const actual = new Map(records.map(r => [r.match.id,r.result]))
  const counts = {used:0,hits:0,avoided:0,replacedCorrect:0,worsened:0,improvedTickets:0}
  expanded.forEach((ticket,i) => {
    const reference = new Map(simple[i].picks.map(p => [p.match.id,p]))
    let delta = 0
    for (const p of ticket.picks) {
      const outcome = actual.get(p.match.id)!
      const hit = covers(p.market,outcome)
      const before = covers(reference.get(p.match.id)!.market,outcome)
      delta += Number(hit)-Number(before)
      if (p.market.length===1) continue
      counts.used++
      counts.hits+=Number(hit)
      counts.avoided+=Number(hit && !before)
      counts.replacedCorrect+=Number(before)
      counts.worsened+=Number(before && !hit)
    }
    counts.improvedTickets+=Number(delta>0)
  })
  return counts
}

export function benchmarkCeiling(records: HistoricalMatch[], progress:(p:number)=>void=()=>{}) {
  const cohorts = kickoffCohorts(records,Infinity).filter(row => row.games.length>=10)
  const split = Math.ceil(cohorts.length/2)
  const sizes = [10,20,30,40,50]
  const inputs = cohorts.flatMap(({date,games},index) => sizes.filter(size => games.length>=size)
    .map(size => ({date,size,games:games.slice(0,size),period:index<split?'Validation':'Test'})))
  const folds = inputs.map(({date,size,games,period},index) => {
    const matches = games.map(r => r.match)
    const config = {...defaults,count:3,overlap:100,exposure:0,outsiders:true,computeLevel:0,simulations:100,fixed:size}
    const arms = variants.map(variant => {
      const settings = {...config,...variant}
      try {
        const result = optimize(matches,settings,undefined,undefined,false,{enabled:variant.label===baselineCeiling})
        return {label:variant.label,tickets:result.tickets,settings,trace:result.marketDebug}
      } catch (error) {return {label:variant.label,error:String(error)}}
    })
    const [baseline,simple] = arms
    const refinements = baseline.tickets ? ceilingObjectives.filter(name => name!=='MAX HIT 10' || size===10).map(label =>
      ({label,settings:baseline.settings,tickets:refineCeiling(baseline.tickets,matches,baseline.settings,label)})) : []
    const comparisons = [...arms,...refinements].map(arm => arm.tickets ?
      {label:arm.label,report:auditCeiling(arm.tickets,games,arm.settings,'trace' in arm ? arm.trace : undefined)} :
      {label:arm.label,error:'error' in arm ? arm.error : undefined})
    const allocation = baseline.tickets ? optimizeCoverage(baseline.tickets,baseline.settings) : undefined
    const outcomes = new Map(games.map(row => [row.match.id,row.result]))
    const coverage = allocation && {...allocation,swaps:allocation.swaps.map(s => {
      const outcome = outcomes.get(s.matchId)!
      return {...s,observedHitDelta:Number(covers(s.to,outcome))-Number(covers(s.from,outcome))}
    })}
    if (coverage) comparisons.push({label:coverageVariant,report:auditCeiling(coverage.tickets,games,baseline.settings!)})
    progress((index+1)/inputs.length)
    return {date,size,period,comparisons,coverage,doubles:baseline.tickets && simple.tickets ? pairedDoubles(simple.tickets,baseline.tickets,games) : undefined}
  })
  const labels = [...variants.map(v => v.label),...ceilingObjectives,coverageVariant]
  const summary = ['Validation','Test'].flatMap(period => sizes.flatMap(size => labels.map(label => {
    const group = folds.filter(f => f.size===size && f.period===period && f.comparisons[0].report && f.comparisons.find(c => c.label===label)?.report)
    const rows = group.flatMap(f => f.comparisons.find(c => c.label===label)!.report!.matrix)
    const hits = rows.map(r => r.hits).sort((a,b) => a-b)
    const n = hits.length
    const mean = n ? hits.reduce((sum,h) => sum+h,0)/n : null
    return {period,size,label,dates:group.map(f => f.date),n,mean,
      accuracy:mean===null ? null : mean/size,
      expected:n ? rows.reduce((sum,r) => sum+r.expected,0)/n : null,
      median:n ? (hits[Math.floor((n-1)/2)]+hits[Math.floor(n/2)])/2 : null,max:hits.at(-1) ?? null,
      thresholds:[.8,.9,1].map(rate => n ? hits.filter(h => h>=Math.ceil(size*rate)).length/n : null),
      bestMean:n ? group.reduce((sum,f) => sum+Math.max(...f.comparisons.find(c => c.label===label)!.report!.matrix.map(t => t.hits)),0)/group.length : null}
  })))
  const validation = summary.filter(r => r.period==='Validation' && r.size===10 && r.label!=='1X2' && r.label!==coverageVariant && r.dates.length===split && r.n)
  const chosen = validation.sort((a,b) => b.bestMean!-a.bestMean! || b.mean!-a.mean!)[0]?.label
  return {folds,summary,chosen}
}

export type CeilingBenchmark = ReturnType<typeof benchmarkCeiling>
