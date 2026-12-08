import { analyze } from './calculations'
import { portfolioExactHitProbability } from './exactHits'
import { makePick, permitted, validateTicket } from './generator'
import { marketPortfolio } from './multiMarket'
import { covers } from './simulation'
import { markets, singles, type Config, type Market, type Match, type Pick, type Single, type Ticket } from './types'

export const meanGap=(values:number[])=>values.length?values.reduce((sum,x)=>sum+x,0)/values.length:0
export const weightNames=['perfect','top2','dc','gap','critical','expected','concentration','similarity'] as const
export type GapWeights=Record<typeof weightNames[number],number>
export const gapWeights:GapWeights={perfect:1,top2:.10,dc:.06,gap:.12,critical:.10,expected:.025,concentration:.06,similarity:.035}
export const gapModes=['Precision','Top2','DC','Hybrid'] as const
export const gapFeatures=['top2','dc','gap','concentration','selection','pivot','similarity'] as const
export type GapFeature=typeof gapFeatures[number]

export function gapMarkets(match:Match,config:Config) {
  const analysis=analyze(match,config)
  const available=markets.flatMap(m=>{
    const pick=makePick(match,m,analysis)
    return pick && permitted(pick,config)?[pick]:[]
  })
  return {analysis,available}
}

export function gapCoverage(tickets:Ticket[],config:Config) {
  const groups=new Map<string,Pick[]>()
  for(const {picks} of tickets) for(const p of picks) {
    const list=groups.get(p.match.id)
    if(list) list.push(p)
    else groups.set(p.match.id,[p])
  }
  const rows=[...groups.values()].map(picks=>{
    const match=picks[0].match
    const {analysis,available}=gapMarkets(match,config)
    const probability=analysis.probability
    const ranked=[...singles].sort((a,b)=>probability[b]-probability[a])
    const counts=Object.fromEntries(markets.map(m=>[m,picks.filter(p=>p.market===m).length])) as Record<Market,number>
    const cover=(outcome:Single)=>picks.filter(p=>covers(p.market,outcome)).length
    const hitCounts=ranked.map(cover)
    const dcMass=singles.reduce((s,o)=>s+(picks.some(p=>p.market.length>1 && covers(p.market,o))?probability[o]:0),0)
    const missing=ranked.filter((o,i)=>i<2 && !hitCounts[i] && available.some(p=>covers(p.market,o)))
      .reduce((s,o)=>s+probability[o],0)
    const criticality=picks.length/Math.max(1,tickets.length)*(.35*analysis.uncertainty+.35*meanGap(picks.map(p=>1-probability[p.market]))+.30*missing)
    return {match,ranked,probability,counts,hitCounts,exposure:picks.length,dcMass,missing,criticality,
      available:available.map(p=>p.market)}
  })
  return {rows,top1:meanGap(rows.map(r=>Number(r.hitCounts[0]>0))),top2:meanGap(rows.map(r=>Number(r.hitCounts[1]>0))),
    top3:meanGap(rows.map(r=>Number(r.hitCounts[2]>0))),dc:meanGap(rows.map(r=>r.dcMass)),
    gap:meanGap(rows.map(r=>r.missing)),critical:meanGap(rows.map(r=>r.criticality*r.missing)),
    pivot:meanGap(rows.filter(r=>r.probability[r.ranked[0]]>=.55).map(r=>r.hitCounts[0]/r.exposure))}
}

export function gapMetrics(tickets:Ticket[],config:Config) {
  const {rows,...coverage}=gapCoverage(tickets,config)
  const market=marketPortfolio(tickets,new Map())
  const pairSimilarity=tickets.flatMap((t,i)=>{
    const own=new Map(t.picks.map(p=>[p.match.id,p.market]))
    return tickets.slice(i+1).map(other=>{
      const identical=other.picks.filter(p=>own.get(p.match.id)===p.market).length
      return identical/(t.picks.length+other.picks.length-identical)
    })
  })
  return {...coverage,concentration:market.failureConcentration,expected:market.expected,
    similarity:meanGap(pairSimilarity),perfect:portfolioExactHitProbability(tickets,config,tickets.length>6),rows}
}

export function marginalCoverage(pick:Pick,rest:Pick[],probability:ReturnType<typeof analyze>['probability']) {
  return singles.reduce((s,o)=>s+(covers(pick.market,o) && !rest.some(p=>covers(p.market,o))?probability[o]:0),0)
}

// PRE_MATCH_GENERATION accepts fixtures, prices and tickets only.
export function optimizeGap(initial:Ticket[],config:Config,weights:GapWeights,options:{criticalFirst?:boolean;pivot?:number;top1?:number;measure?:(portfolio:Ticket[])=>ReturnType<typeof gapMetrics>}={}) {
  const matchOptions=new Map([...new Map(initial.flatMap(t=>t.picks.map(p=>[p.match.id,p.match] as const))).entries()]
    .map(([id,match])=>[id,gapMarkets(match,config)]))
  const otherWeight=weights.top2+weights.dc+weights.gap+weights.critical+weights.expected+weights.concentration+weights.similarity
  const objective=(metrics:ReturnType<typeof gapMetrics>)=>
    weights.perfect*metrics.perfect+weights.top2*metrics.top2+weights.dc*metrics.dc-weights.gap*metrics.gap
    -weights.critical*metrics.critical+weights.expected*metrics.expected/Math.max(1,config.fixed)
    -weights.concentration*metrics.concentration-weights.similarity*metrics.similarity+(options.pivot ?? 0)*metrics.pivot+(options.top1 ?? 0)*metrics.top1
  const measure=options.measure ?? (portfolio=>gapMetrics(portfolio,config))
  let tickets=initial
  let metrics=measure(tickets)
  for(let pass=0;pass<2;pass++) {
    const rows=new Map(metrics.rows.map(r=>[r.match.id,r]))
    const support=new Map<string,Pick[]>()
    for(const t of tickets) for(const p of t.picks) {
      const list=support.get(p.match.id) ?? []
      list.push(p)
      support.set(p.match.id,list)
    }
    const trials=tickets.flatMap((t,i)=>t.picks.flatMap((current,j)=>{
      if(current.locked) return []
      const {analysis,available}=matchOptions.get(current.match.id)!
      const row=rows.get(current.match.id)!
      const rest=support.get(current.match.id)!.filter(p=>p!==current)
      const oldGain=marginalCoverage(current,rest,analysis.probability)
      return available.flatMap(p=>{
        if(p.market===current.market) return []
        const gain=marginalCoverage(p,rest,analysis.probability)-oldGain
        if(p.market.length>1 && current.market.length===1 && gain<=1e-9) return []
        const top2=Number(covers(p.market,row.ranked[1]))-Number(covers(current.market,row.ranked[1]))
        const oddsDelta=p.probability-current.probability
        const priority=oddsDelta+2*(weights.gap+weights.dc)*gain+
          weights.top2*top2+weights.critical*row.criticality+(options.criticalFirst?row.criticality*(1+row.missing):0)
        return [{i,j,p,priority}]
      })
    })).sort((a,b)=>b.priority-a.priority || a.i-b.i || a.j-b.j)
    let best=tickets
    let bestMetrics=metrics
    let value=objective(metrics)
    let valid=0
    for(const {i,j,p} of trials) {
      const ticket=tickets[i]
      const picks=ticket.picks.map((q,k)=>j===k?p:q)
      const others=tickets.filter((_,k)=>i!==k)
      if(validateTicket(picks,{...config,method:ticket.method,stake:ticket.stake},others)) continue
      const tested=tickets.map((t,k)=>k===i?{...t,picks}:t)
      const test=measure(tested)
      const score=objective(test)
      if(score>value+1e-12) {best=tested;bestMetrics=test;value=score}
      if(++valid>=(otherWeight?12:10)) break
    }
    if(best===tickets) break
    tickets=best
    metrics=bestMetrics
  }
  return tickets
}
