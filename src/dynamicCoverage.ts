import { analyze } from './calculations'
import { gapCoverage } from './perfectGap'
import { marketPortfolio } from './multiMarket'
import { similarity } from './portfolio'
import { randomSource } from './random'
import { covers, simulate, wilson, type OutcomeModel } from './simulation'
import type { Config, Market, Single, Ticket } from './types'

const mean=(ns:number[])=>ns.length?ns.reduce((s,n)=>s+n,0)/ns.length:0
export const outcomeMass=(market:Market,outcome:Single|undefined)=>outcome!==undefined && covers(market,outcome)

function sharedDraws(seed:number):OutcomeModel {
  return matches=>{
    const profiles=matches.map(match=>{
      let hash=seed
      for(let i=0;i<match.id.length;i++) hash=Math.imul(hash^match.id.charCodeAt(i),16777619)
      return {random:randomSource(hash),p:analyze(match).probability}
    })
    return ()=>profiles.map(({random,p})=>{
      const draw=random()
      return draw<p['1']?'1':draw<p['1']+p.X?'X':'2'
    })
  }
}

export function portfolioForecast(tickets:Ticket[],config:Config,iterations:number) {
  const result=simulate([tickets],{iterations,seed:config.seed},undefined,sharedDraws(config.seed))[0]
  const market=marketPortfolio(tickets,new Map())
  const coverageDetails=gapCoverage(tickets,config)
  const size=tickets[0].picks.length
  const pair=mean(tickets.flatMap((t,i)=>tickets.slice(i+1).map(other=>similarity(t.picks,other.picks).selectionJaccard)))
  const probability=(threshold:number)=>result.maximumDistribution.slice(threshold).reduce((s,p)=>s+p,0)
  const high=probability(Math.ceil(.9*size)), near=probability(Math.ceil(.8*size))
  const individual=mean(result.tickets)
  const effective=result.any===0 || individual===0?0:individual===1?1:result.any<1?
    Math.min(tickets.length,Math.log1p(-result.any)/Math.log1p(-individual)):tickets.length
  return {perfect:result.any,high,near,individual,best:result.maximumDistribution.reduce((s,p,i)=>s+p*i,0),
    expected:market.expected,concentration:market.failureConcentration,coverage:market.marketCoverage,
    critical:coverageDetails.critical,top2:coverageDetails.top2,dc:coverageDetails.dc,similarity:pair,diversity:tickets.length>1?1-pair:0,effective,
    intervals:[result.anyInterval,wilson(Math.round(high*iterations),iterations),wilson(Math.round(near*iterations),iterations)],iterations}
}
export type PortfolioForecast=ReturnType<typeof portfolioForecast>
