import { hitStats, portfolioRisk, scenarioMatrix } from './adaptive'
import type { HistoricalMatch } from './backtesting'
import { kickoffCohorts } from './chronology'
import { observedTickets } from './longBenchmark'
import { optimize } from './optimizer'
import { pivotPortfolio } from './pivots'
import { mean } from './portfolio'
import { randomSource } from './random'
import { denseHitThresholds } from './simulation'
import { defaults, type Config, type Ticket } from './types'

export const pivotVariants=[
  {label:'V2 · Hybride',method:16,pivotAware:false,adaptiveMode:0},
  {label:'Pivot historique',method:5,pivotAware:false,adaptiveMode:0},
  {label:'V4 · Précision',method:16,pivotAware:true,adaptiveMode:1},
  {label:'V4 · Couverture',method:16,pivotAware:true,adaptiveMode:2},
  {label:'V4 · Équilibre',method:16,pivotAware:true,adaptiveMode:3},
  {label:'V4 · Max Hit',method:16,pivotAware:true,adaptiveMode:4},
] as const
export const v4Thresholds=denseHitThresholds

function measure(tickets:Ticket[],games:HistoricalMatch[],config:Config,any:number) {
  const history=observedTickets(tickets,games)
  const matrix=new Map(scenarioMatrix(games.map(g=>g.match),config).map(r=>[r.match.id,r]))
  const risk=portfolioRisk(tickets,matrix,config,false)
  const pivots=pivotPortfolio(tickets,matrix,config).filter(r=>r.profile.kind==='Pivot')
  const stats=tickets.map(t=>hitStats(t.picks))
  const counts=Object.entries(history.distribution).flatMap(([hit,n])=>Array<number>(n).fill(Number(hit)))
  return {counts,accuracy:history.accuracy,expected:mean(stats.map(r=>r.expected)),variance:mean(stats.map(r=>r.variance)),
    failure:risk.failureConcentration,pivots:pivots.length?mean(pivots.map(p=>p.coverage)):undefined,
    adherence:pivots.length?mean(pivots.map(p=>p.adherence)):undefined,any}
}
function aggregate(size:number,rows:ReturnType<typeof measure>[]) {
  if(!rows.length) return undefined
  const hits=rows.flatMap(r=>r.counts).sort((a,b)=>a-b)
  let equity=0, peak=0, drawdown=0
  for(const row of rows) {
    equity+=row.accuracy-row.expected/size
    peak=Math.max(peak,equity)
    drawdown=Math.max(drawdown,peak-equity)
  }
  const covered=rows.flatMap(r=>r.pivots===undefined?[]:[r.pivots])
  const matched=rows.flatMap(r=>r.adherence===undefined?[]:[r.adherence])
  return {tickets:hits.length,accuracy:mean(hits)/size,average:mean(hits),expected:mean(rows.map(r=>r.expected)),
    median:(hits[Math.floor((hits.length-1)/2)]+hits[Math.floor(hits.length/2)])/2,
    min:hits[0],max:hits.at(-1)!,variance:mean(rows.map(r=>r.variance)),drawdown,failure:mean(rows.map(r=>r.failure)),
    pivotCoverage:covered.length?mean(covered):undefined,pivotAdherence:matched.length?mean(matched):undefined,portfolioCoverage:mean(rows.map(r=>r.any)),
    thresholds:v4Thresholds(size).map(threshold=>({threshold,count:hits.filter(n=>n>=threshold).length}))}
}
function interval(deltas:number[]) {
  if(deltas.length<8) return undefined
  const rng=randomSource(42)
  const values=Array.from({length:2000},()=>mean(deltas.map(()=>deltas[Math.floor(rng()*deltas.length)]))).sort((a,b)=>a-b)
  return values[50]<values[1950] ? [values[50],values[1950]] : undefined
}
function experimentConfig(input:Config) {
  const pivotKeys=['pivotWeight','pivotStableBonus','pivotTrapPenalty','pivotPlausibility','pivotStableProbability','pivotStableGap','pivotTrapProbability',
    'pivotTrapGap','pivotWeightProbability','pivotWeightGap','pivotWeightUncertainty','pivotWeightRisk','pivotWeightExposure','pivotWeightDiversity','pivotWeightCover','pivotWeightImpact','pivotCoverage'] as const
  return {...defaults,...Object.fromEntries(pivotKeys.map(key=>[key,input[key]])),count:3,overlap:100,exposure:0,
    simulations:1000,seed:42,computeLevel:0}
}
export function benchmarkPivots(records:HistoricalMatch[],input:Config,progress:(p:number)=>void=()=>{}) {
  const cohorts=kickoffCohorts(records,Number.MAX_SAFE_INTEGER)
  if(!cohorts.length) throw new Error('Aucune journée datée.')
  const sizes=[10,20,30,40,50]
  const common=experimentConfig(input)
  let done=0
  const folds=cohorts.flatMap(({date,games})=>sizes.map(size=>{
    const matches=games.map(g=>g.match)
    const variants=pivotVariants.map(variant=>{
      try {
        if(matches.length<size) return {label:variant.label,error:'Seulement '+matches.length+' coups d’envoi simultanés.'}
        const config={...common,...variant,fixed:size}
        const optimized=optimize(matches,config)
        return {label:variant.label,result:measure(optimized.tickets,games,config,optimized.simulation?.any??0)}
      } catch(error) {
        return {label:variant.label,error:error instanceof Error ? error.message : String(error)}
      } finally { progress(++done/(cohorts.length*sizes.length*pivotVariants.length)) }
    })
    return {date,size,variants}
  }))
  const summary=sizes.flatMap(size=>pivotVariants.map((variant,i)=>{
    const pairs=folds.filter(f=>f.size===size).flatMap(f=>{
      const base=f.variants[0].result, candidate=f.variants[i].result
      return base&&candidate?[{base,candidate}]:[]
    })
    return {size,label:variant.label,days:pairs.length,base:aggregate(size,pairs.map(p=>p.base)),result:aggregate(size,pairs.map(p=>p.candidate)),
      interval:i ? interval(pairs.map(p=>(p.candidate.accuracy-p.base.accuracy)*size)) : undefined}
  }))
  return {folds,summary}
}
export type PivotBenchmark=ReturnType<typeof benchmarkPivots>
