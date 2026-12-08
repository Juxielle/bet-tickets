import { kickoffCohorts } from './chronology'
import { ticketStats } from './calculations'
import { optimize } from './optimizer'
import { randomSource } from './random'
import { mean, portfolioMetrics } from './portfolio'
import { covers } from './simulation'
import type { HistoricalMatch } from './backtesting'
import type { Config, Match, Ticket } from './types'

export function observedTickets(tickets:Ticket[],records:HistoricalMatch[]) {
  const outcomes=new Map(records.map(row=>[row.match.id,row.result]))
  const settled=tickets.filter(t=>t.picks.every(p=>outcomes.has(p.match.id)))
  const distribution:Record<number,number>={}
  const markets=new Map<string,{market:string;hits:number;total:number}>()
  const hitCounts:number[]=[]
  let hits=0, total=0, won=0, stake=0, received=0
  for(const ticket of settled) {
    let correct=0
    for(const p of ticket.picks) {
      const hit=Number(covers(p.market,outcomes.get(p.match.id)!))
      const row=markets.get(p.market) ?? {market:p.market,hits:0,total:0}
      row.total++;row.hits+=hit;markets.set(p.market,row)
      total++;hits+=hit;correct+=hit
    }
    hitCounts.push(correct)
    const success=correct===ticket.picks.length
    distribution[correct]=(distribution[correct]??0)+1
    won+=Number(success)
    if(ticket.received!==undefined) {stake+=ticket.stake;received+=ticket.received}
  }
  hitCounts.sort((a,b)=>a-b)
  const middle=Math.floor(hitCounts.length/2)
  const median=hitCounts.length ? (hitCounts[Math.floor((hitCounts.length-1)/2)]+hitCounts[middle])/2 : 0
  return {settled:settled.length,won,distribution,median,average:settled.length ? hits/settled.length : 0,
    accuracy:total ? hits/total : 0,markets:[...markets.values()],returnRate:stake ? received/stake-1 : null}
}
export function benchmarkAlgorithms(matches:Match[],config:Config,algorithms:number[],records:HistoricalMatch[],progress:(p:number)=>void) {
  return [...new Set(algorithms)].map((algorithm,index,list)=>{
    try {
      const {tickets,...result}=optimize(matches,{...config,algorithm})
      const {diversity}=portfolioMetrics(tickets)
      return {algorithm,result:{...result,diversity,meanLogProbability:mean(tickets.map(t=>ticketStats(t).logChance)),historical:observedTickets(tickets,records)}}
    } catch(error) {
      return {algorithm,error:error instanceof Error ? error.message : String(error)}
    } finally {progress((index+1)/list.length)}
  })
}
export function chronologicalLengths(records:HistoricalMatch[],config:Config,progress:(p:number)=>void) {
  const periods=kickoffCohorts(records)
  const lengths=[5,10,15,20,30,40,50]
  if(periods.length<2) throw new Error('Il faut au moins deux journées pour comparer des périodes distinctes.')
  let done=0
  return periods.flatMap(({date,games:all})=>{
    return lengths.flatMap(size=>[1,6].map(algorithm=>{
      try {
        if(all.length<size) throw new Error(`${all.length} matchs au même horaire dans le groupe le plus fourni.`)
        const matchPool=all.map(r=>r.match)
        const settings={...config,count:Math.min(config.count,3),fixed:size,algorithm,beamDepth:50,method:1,computeLevel:0,
          beamWidth:0,evaluationBudget:0,timeBudget:0,overlap:100,overlapCount:0,exposure:0,maxScenarioExposure:0,stake:0,budget:0}
        const result=optimize(matchPool,settings)
        return {date,size,algorithm,elapsed:result.elapsed,result:observedTickets(result.tickets,all)}
      } catch(error) {return {date,size,algorithm,error:error instanceof Error ? error.message : String(error)}}
      finally { progress(++done/(periods.length*lengths.length*2)) }
    }))
  })
}
export type AlgorithmBenchmark=ReturnType<typeof benchmarkAlgorithms>
export type LengthBenchmark=ReturnType<typeof chronologicalLengths>

export function lengthIntervals(rows:LengthBenchmark) {
  const groups=new Map<string,{size:number;algorithm:number;periods:{won:number;settled:number}[]}>()
  for(const row of rows) {
    if(!row.result?.settled) continue
    const key=row.size+'-'+row.algorithm
    const group=groups.get(key) ?? {size:row.size,algorithm:row.algorithm,periods:[]}
    group.periods.push(row.result);groups.set(key,group)
  }
  return [...groups.values()].map(group=>{
    const {periods}=group
    const bootstrap=randomSource(2024)
    const rate=(rows:typeof periods)=>rows.reduce((sum,row)=>sum+row.won,0)/rows.reduce((sum,row)=>sum+row.settled,0)
    const values=periods.length>=5 ? Array.from({length:2000},()=>rate(periods.map(()=>periods[Math.floor(bootstrap()*periods.length)]))).sort((a,b)=>a-b) : []
    return {size:group.size,algorithm:group.algorithm,periods:periods.length,rate:rate(periods),
      interval:values.length && values[50]<values[1950] ? [values[50],values[1950]] : undefined}
  })
}