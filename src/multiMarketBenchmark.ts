import { covered } from './adaptive'
import { kickoffCohorts } from './chronology'
import type { HistoricalMatch } from './backtesting'
import { marketBit } from './multiMarket'
import { optimize } from './optimizer'
import { defaults, doubles, markets, singles, type Config, type Market, type Match, type Ticket } from './types'

const simple=singles.reduce((mask,key)=>mask|marketBit(key),0)
const double=doubles.reduce((mask,key)=>mask|marketBit(key),0)
const settings=[
  {label:'Moteur courant avant V6',multiMarket:false,pivotAware:false,adaptiveMode:0},
  {label:'V4 · Équilibre',multiMarket:false,pivotAware:true,adaptiveMode:3},
  {label:'V5',unavailable:true},
  {label:'V6 · Multi-Market',multiMarket:true,pivotAware:true,adaptiveMode:3},
  {label:'A · 1X2',multiMarket:true,pivotAware:true,adaptiveMode:3,marketMask:simple,ablation:true},
  {label:'B · Doubles chances',multiMarket:true,pivotAware:true,adaptiveMode:3,marketMask:double,ablation:true},
  {label:'C · Hybride',multiMarket:true,pivotAware:true,adaptiveMode:3,marketMask:0,ablation:true},
] as const
export const marketBenchmarkNames=settings.map(s=>s.label)
export type MarketBenchmarkName=typeof settings[number]['label']
const sufficient=(m:Match)=>doubles.some(key=>m.odds[key]!==undefined)
const stats=()=>({n:0,correct:0,expected:0,brier:0,logLoss:0})
type Stats=ReturnType<typeof stats>
const ticketStats=()=>({n:0,hits:0,full:0,misses:0,coverableMisses:0})
const marketCounts=()=>Object.fromEntries(markets.map(key=>[key,0])) as Record<Market,number>
interface Observation {markets:Record<Market,number>;full:number;counts:number[];groups:Record<string,Stats>;marketFamilies:Record<string,ReturnType<typeof ticketStats>>;tickets:number}
function measure(tickets:Ticket[],games:HistoricalMatch[]) {
  const outcomes=new Map(games.map(x=>[x.match.id,x.result]))
  const v:Observation={markets:marketCounts(),full:0,counts:[],groups:{'Tous':stats(),'1X2':stats(),'Double chance':stats()},marketFamilies:{'1X2':ticketStats(),'Double chance':ticketStats(),Hybride:ticketStats()},tickets:tickets.length}
  for(const ticket of tickets) {
    let hits=0,doubles=0,coverableMisses=0
    for(const p of ticket.picks) {
      const result=outcomes.get(p.match.id)!
      const correct=Number(covered(p.market,result))
      v.markets[p.market]++
      const isDouble=p.market.length>1
      doubles+=Number(isDouble);hits+=correct
      if(!correct && markets.some(key=>key.length>1 && p.match.odds[key]!==undefined && covered(key,result))) coverableMisses++
      for(const group of [v.groups.Tous,v.groups[isDouble?'Double chance':'1X2']]) {
        group.n++;group.correct+=correct;group.expected+=p.probability
        group.brier+=(correct-p.probability)**2
        group.logLoss-=Math.log(Math.max(1e-12,correct?p.probability:1-p.probability))
      }
    }
    const family=doubles===0?'1X2':doubles===ticket.picks.length?'Double chance':'Hybride'
    const composition=v.marketFamilies[family]
    composition.n++;composition.hits+=hits;composition.full+=Number(hits===ticket.picks.length)
    composition.misses+=ticket.picks.length-hits;composition.coverableMisses+=coverableMisses
    v.full+=Number(hits===ticket.picks.length)
    v.counts.push(hits)
  }
  return v
}
function aggregate(rows:Observation[],size:number) {
  if(!rows.length) return undefined
  const totalTickets=rows.reduce((s,r)=>s+r.tickets,0)
  const full=rows.reduce((s,r)=>s+r.full,0)
  const hits=rows.flatMap(r=>r.counts).sort((a,b)=>a-b)
  const average=hits.reduce((s,v)=>s+v,0)/hits.length
  const counts=marketCounts()
  for(const row of rows) for(const market of markets) counts[market]+=row.markets[market]
  const groups=['Tous','1X2','Double chance'].map(label=>{
    const sum=rows.reduce((acc,r)=>{
      const group=r.groups[label]
      return {n:acc.n+group.n,correct:acc.correct+group.correct,expected:acc.expected+group.expected,
        brier:acc.brier+group.brier,logLoss:acc.logLoss+group.logLoss}
    },stats())
    return {label,n:sum.n,accuracy:sum.n?sum.correct/sum.n:undefined,forecast:sum.n?sum.expected/sum.n:undefined,
      brier:sum.n?sum.brier/sum.n:undefined,logLoss:sum.n?sum.logLoss/sum.n:undefined,
      expectedHits:label==='Tous'?sum.expected/totalTickets:undefined}
  })
  const composition=['1X2','Double chance','Hybride'].map(label=>{
    const totals=rows.reduce((s,r)=>{
      const t=r.marketFamilies[label]
      return {n:s.n+t.n,hits:s.hits+t.hits,full:s.full+t.full,misses:s.misses+t.misses,coverableMisses:s.coverableMisses+t.coverableMisses}
    },ticketStats())
    return {label,...totals,accuracy:totals.n ? totals.hits/(size*totals.n) : undefined}
  })
  return {totalTickets,full,mean:average,median:(hits[Math.floor((hits.length-1)/2)]+hits[Math.floor(hits.length/2)])/2,
    min:hits[0],max:hits.at(-1)!,variance:hits.reduce((s,n)=>s+(n-average)**2,0)/hits.length,counts,groups,composition,
    thresholds:Array.from({length:size-Math.ceil(size*.8)+1},(_,i)=>Math.ceil(size*.8)+i).map(n=>({n,count:hits.filter(h=>h>=n).length}))}
}
export function benchmarkMarkets(records:HistoricalMatch[],input:Config,progress:(p:number)=>void=()=>{}) {
  const cohorts=kickoffCohorts(records,Number.MAX_SAFE_INTEGER)
  const quotedCohorts=new Map(kickoffCohorts(records.filter(r=>sufficient(r.match)),Number.MAX_SAFE_INTEGER).map(row=>[row.date,row.games]))
  if(!cohorts.length) throw new Error('Aucune journée admissible.')
  let computed=0
  const sizes=[10,20,30,40,50]
  const tunable=['marketObjective','marketProbabilityWeight','marketPriceWeight','marketCoverageWeight','marketRiskWeight',
    'marketConfidenceWeight','marketGapWeight','marketProtection','marketSharedRisk','protectionCost','marketStableBonus'] as const
  const tuning=Object.fromEntries(tunable.map(k=>[k,input[k]]))
  const base={...defaults,...tuning,count:3,overlap:100,exposure:0,coverage:2,outsiders:true,
    computeLevel:0,simulations:100,seed:42}
  const folds=cohorts.flatMap(({date,games})=>sizes.map(size=>{
    const common=quotedCohorts.get(date) ?? []
    const comparisons=settings.map(variant=>{
      try {
        if('unavailable' in variant) return {label:variant.label,error:'Version V5 absente du projet.'}
        const ablation='ablation' in variant
        const rows=ablation ? common : games
        if(rows.length<size) return {label:variant.label,error:ablation ?
          rows.length+' matchs simultanés avec une double chance cotée.' : rows.length+' matchs simultanés.'}
        const config={...base,...variant,fixed:size,favorites:ablation?0:base.favorites}
        const optimized=optimize(rows.map(r=>r.match),config,undefined,undefined,false)
        return {label:variant.label,result:measure(optimized.tickets,rows)}
      } catch(e) {return {label:variant.label,error:e instanceof Error ? e.message:String(e)}}
      finally {progress(++computed/(cohorts.length*sizes.length*settings.length))}
    })
    return {date,size,quoted:common.length,comparisons}
  }))
  const summary=sizes.flatMap(size=>settings.map((variant,i)=>{
    const group=folds.filter(f=>f.size===size).filter(f=>('ablation' in variant) ?
      f.comparisons.slice(4).every(row=>row.result) : f.comparisons[0].result&&f.comparisons[i].result)
    const compare=group.flatMap(f=>f.comparisons[i].result ?? [])
    const reference=group.flatMap(f=>f.comparisons['ablation' in variant?4:0].result ?? [])
    return {size,label:variant.label,days:compare.length,result:aggregate(compare,size),reference:aggregate(reference,size)}
  }))
  return {folds,summary,doubleQuoted:records.filter(row=>sufficient(row.match)).length,marketUniverse:markets}
}
export type MarketBenchmark=ReturnType<typeof benchmarkMarkets>
